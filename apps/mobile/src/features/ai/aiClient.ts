import type { GenerationRequest } from '@connect/contracts';
import styleInstruction from '../../../../../mcp/xiaohongshu/prompts/style-analysis.md?raw';

export class AiRelayError extends Error {
  constructor(public readonly code: string, message: string) { super(message); }
}

type ClientOptions = { relayBaseUrl: string; fetcher?: (url: string, init: RequestInit) => Promise<Response> };

export function createAiClient({ relayBaseUrl, fetcher = (url, init) => fetch(url, init) }: ClientOptions) {
  const request = async (path: string, body: unknown, externalSignal?: AbortSignal): Promise<{ text: string; sourceUrl?: string; partial?: boolean }> => {
    if (!relayBaseUrl) throw new AiRelayError('CONFIG_MISSING', 'AI 服务地址还未配置。');
    const controller = new AbortController();
    const abort = () => controller.abort();
    externalSignal?.addEventListener('abort', abort, { once: true });
    if (externalSignal?.aborted) controller.abort();
    const reference = path === '/v1/ai/extract-reference';
    const timeout = setTimeout(() => controller.abort(), reference ? 75_000 : 45_000);
    try {
    let response: Response;
    try {
      response = await fetcher(`${relayBaseUrl.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch { throw new AiRelayError('NETWORK_UNAVAILABLE', '网络暂时不可用，请检查连接后重试。'); }
    if (!response.ok) {
      const result = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
      const code = result?.error?.code ?? 'AI_UNAVAILABLE';
      const message = code === 'CONFIG_MISSING' ? 'AI 后台尚未配置完成，请联系应用提供者。' : code === 'RATE_LIMITED' ? 'AI 使用次数暂时达到上限。' : code === 'AI_UNAVAILABLE' ? 'AI 服务暂时不可用，已保留本地内容。' : code === 'REFERENCE_LOGIN_REQUIRED' ? '这篇笔记需要登录或验证，可手动粘贴原文。' : code === 'REFERENCE_UNAVAILABLE' ? '读取服务暂时无法取得正文，可稍后重试或粘贴原文。' : '请求未能完成，请稍后重试。';
      throw new AiRelayError(code, message);
    }
    const result = await response.json().catch(() => null) as { text?: unknown; sourceUrl?: unknown; partial?: unknown } | null;
    if (!result || typeof result.text !== 'string' || !result.text.trim() || result.text.length > (reference ? 20_202 : 12_000)) throw new AiRelayError('INVALID_RESPONSE', 'AI 返回内容暂时无法读取，请重试。');
    return { text: result.text, sourceUrl: typeof result.sourceUrl === 'string' ? result.sourceUrl : undefined, partial: result.partial === true };
    } finally { clearTimeout(timeout); externalSignal?.removeEventListener('abort', abort); }
  };
  const send = async (path: string, body: unknown) => (await request(path, body)).text;

  return {
    generate: (request: GenerationRequest) => send('/v1/ai/generate', request),
    extractStyle: async (samples: string[], instruction = styleInstruction.trim()) => {
      if (!samples.length || samples.length > 5 || samples.some((sample) => !sample.trim())) throw new AiRelayError('INVALID_REQUEST', '请提供 1 到 5 篇非空文案样本。');
      const request = { samples: samples.map((sample) => sample.trim()), instruction };
      if (request.samples.some((sample) => sample.length > 8000) || instruction.length > 1000 || new TextEncoder().encode(JSON.stringify(request)).length > 48000) throw new AiRelayError('STYLE_INPUT_TOO_LARGE', '样本过长，每篇最多 8000 字符，请缩短或减少样本后重试。');
      const description = await send('/v1/ai/style', request);
      if (description.length > 2000) throw new AiRelayError('INVALID_STYLE_RESPONSE', '风格描述超过 2000 字符，请缩短样本后重新提炼。');
      return description;
    },
    extractReference: (url: string) => send('/v1/ai/extract-reference', { url }),
    extractReferenceDetails: async (url: string, signal?: AbortSignal) => {
      const result = await request('/v1/ai/extract-reference', { url }, signal);
      return { url: result.sourceUrl ?? url, content: result.text, partial: result.partial === true };
    },
  };
}

export const aiClient = createAiClient({ relayBaseUrl: import.meta.env.VITE_AI_RELAY_URL ?? '' });
