import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { generationRequestSchema, referenceRequestSchema, styleRequestSchema } from '@connect/contracts';
import type { Context } from 'hono';
import { consumeQuota } from './limits';
import { extractPublicText, isSafeReferenceUrl } from './referenceFetch';
import { extractXhsReference, isXhsReference } from './xhsReference';
import { buildGenerationMessages, buildStyleMessages } from './providers/configured-provider';
import { ProviderUnavailableError, requestCompletion } from './providers/provider';
import type { RelayEnv } from './types';

export const app = new Hono<{ Bindings: RelayEnv }>();

app.use('/v1/*', cors({
  origin: (origin, context) => (context.env?.APP_ORIGINS ?? '').split(',').map((value: string) => value.trim()).includes(origin) ? origin : null,
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
  maxAge: 600,
}));

function isConfigured(env: RelayEnv | undefined): boolean {
  return Boolean(env?.AI_PROVIDER_KEY?.trim() && env?.AI_PROVIDER_URL?.trim() && env?.AI_MODEL?.trim());
}

app.get('/v1/health', (context) => {
  if (!isConfigured(context.env)) return context.json({ error: { code: 'CONFIG_MISSING', message: 'AI 后台尚未配置完成。' } }, 503);
  return context.json({ status: 'ok' });
});

app.onError((_error, context) => context.json({ error: { code: 'INTERNAL_ERROR', message: '服务暂时不可用，请稍后重试。' } }, 500));

type RelayContext = Context<{ Bindings: RelayEnv }>;

async function checkConfigurationAndLimit(context: RelayContext): Promise<Response | null> {
  if (!isConfigured(context.env)) return context.json({ error: { code: 'CONFIG_MISSING', message: 'AI 后台尚未配置完成，请联系应用提供者。' } }, 503);
  try {
    if (!await consumeQuota(context.env)) {
      return context.json({ error: { code: 'RATE_LIMITED', message: '今天或这一分钟的 AI 使用次数已达到上限。' } }, 429);
    }
  } catch {
    return context.json({ error: { code: 'LIMITS_UNAVAILABLE', message: '暂时无法确认使用额度，请稍后重试。' } }, 503);
  }
  return null;
}

async function readJson(context: RelayContext): Promise<unknown | null> {
  const declaredLength = Number(context.req.header('Content-Length') ?? 0);
  if (declaredLength > 48_000) return null;
  try {
    const text = await context.req.text();
    if (text.length > 48_000) return null;
    return JSON.parse(text) as unknown;
  } catch { return null; }
}

async function respondWithProvider(context: RelayContext, messages: Parameters<typeof requestCompletion>[1]) {
  try {
    const text = await requestCompletion(context.env, messages);
    return context.json({ text });
  } catch (error) {
    if (error instanceof ProviderUnavailableError) return context.json({ error: { code: 'AI_UNAVAILABLE', message: 'AI 服务暂时不可用，已保留本地内容。' } }, 502);
    return context.json({ error: { code: 'AI_UNAVAILABLE', message: 'AI 服务暂时不可用，已保留本地内容。' } }, 502);
  }
}

app.post('/v1/ai/generate', async (context) => {
  const accessError = await checkConfigurationAndLimit(context);
  if (accessError) return accessError;
  const parsed = generationRequestSchema.safeParse(await readJson(context));
  if (!parsed.success) return context.json({ error: { code: 'INVALID_REQUEST', message: '请检查素材和生成选项后重试。' } }, 400);
  return respondWithProvider(context, buildGenerationMessages(parsed.data));
});

app.post('/v1/ai/style', async (context) => {
  const accessError = await checkConfigurationAndLimit(context);
  if (accessError) return accessError;
  const parsed = styleRequestSchema.safeParse(await readJson(context));
  if (!parsed.success) return context.json({ error: { code: 'INVALID_REQUEST', message: '请提供 1 到 5 篇参考文案。' } }, 400);
  return respondWithProvider(context, buildStyleMessages(parsed.data.samples, parsed.data.instruction));
});

app.post('/v1/ai/extract-reference', async (context) => {
  const accessError = await checkConfigurationAndLimit(context);
  if (accessError) return accessError;
  const parsed = referenceRequestSchema.safeParse(await readJson(context));
  if (!parsed.success) return context.json({ error: { code: 'INVALID_REQUEST', message: '请提供有效的公开网页链接。' } }, 400);
  if (!isSafeReferenceUrl(parsed.data.url)) return context.json({ error: { code: 'UNSAFE_REFERENCE_URL', message: '这个链接不支持读取，请粘贴文案内容。' } }, 400);
  try {
    if (isXhsReference(parsed.data.url)) return context.json(await extractXhsReference(parsed.data.url, context.env, context.req.raw.signal));
    return context.json({ text: await extractPublicText(parsed.data.url) });
  } catch (error) {
    const code = error instanceof Error && error.message === 'REFERENCE_LOGIN_REQUIRED' ? 'REFERENCE_LOGIN_REQUIRED' : 'REFERENCE_UNAVAILABLE';
    if (isXhsReference(parsed.data.url)) return context.json({ error: { code, message: code === 'REFERENCE_LOGIN_REQUIRED' ? '这篇笔记需要登录或验证，可手动粘贴原文。' : '读取服务暂时无法取得正文，请稍后重试或粘贴原文。' } }, 422);
    return context.json({ error: { code: 'REFERENCE_UNAVAILABLE', message: '无法读取这个链接，请粘贴文案内容。' } }, 422);
  }
});

export { QuotaCounter } from './limits';
export default app;
