import pageScript from './xhs-page-script.txt';
import type { RelayEnv } from './types';

const notePath = /^\/(?:explore|discovery\/item|search_result)\/([a-f\d]{24})\/?$/i;
const mainHosts = ['www.xiaohongshu.com', 'xiaohongshu.com'];
export function parseXhsReference(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || value.length > 2000) throw new Error('UNSUPPORTED_REFERENCE');
  const noteId = mainHosts.includes(url.hostname) ? notePath.exec(url.pathname)?.[1]?.toLowerCase() : null;
  if (!noteId && !(url.hostname === 'xhslink.com' && url.pathname.length > 1)) throw new Error('UNSUPPORTED_REFERENCE');
  return { url: value, noteId: noteId ?? null };
}
export function isXhsReference(value: string) {
  try { return [...mainHosts, 'xhslink.com'].includes(new URL(value).hostname); } catch { return false; }
}
const clip = (text: string, limit: number) => { const part = text.slice(0, limit); return /[\uD800-\uDBFF]$/.test(part) ? part.slice(0, -1) : part; };

async function resolveShare(value: string, signal: AbortSignal) {
  let parsed = parseXhsReference(value);
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    if (parsed.noteId) return parsed;
    if (seen.has(parsed.url)) throw new Error('REFERENCE_UNAVAILABLE');
    seen.add(parsed.url);
    if (signal.aborted) throw new Error('REFERENCE_CANCELLED');
    const response = await fetch(parsed.url, { redirect: 'manual', signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
    const location = response.headers.get('Location');
    await response.body?.cancel();
    if (response.status < 300 || response.status > 399 || !location) throw new Error('REFERENCE_UNAVAILABLE');
    parsed = parseXhsReference(new URL(location, parsed.url).href);
  }
  throw new Error('REFERENCE_UNAVAILABLE');
}

async function readInBrowser(value: string, env: Pick<RelayEnv, 'BROWSER'>, signal: AbortSignal) {
  const target = await resolveShare(value, signal);
  if (!env.BROWSER) throw new Error('REFERENCE_SERVICE_UNAVAILABLE');
  const { launch } = await import('@cloudflare/playwright');
  const browser = await launch(env.BROWSER);
  let closing: Promise<void> | undefined;
  const close = () => closing ??= browser.close().catch(() => {});
  const cancel = () => { void close(); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    if (signal.aborted) throw new Error('REFERENCE_CANCELLED');
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    let navigationError = '';
    await page.route('**/*', async (route) => {
      const request = route.request();
      try {
        const requested = new URL(request.url());
        if (['image', 'media', 'font'].includes(request.resourceType())) { await route.abort(); return; }
        if (requested.protocol !== 'https:' || requested.username || requested.password || requested.port) { await route.abort(); return; }
        if (request.isNavigationRequest()) {
          const destination = parseXhsReference(request.url());
          if (destination.noteId !== target.noteId) throw new Error('REFERENCE_UNAVAILABLE');
        } else if (![...mainHosts, 'xhslink.com'].includes(requested.hostname) && !requested.hostname.endsWith('.xiaohongshu.com') && !requested.hostname.endsWith('.xhscdn.com')) {
          await route.abort(); return;
        }
        const response = await route.fetch({ maxRedirects: 0, timeout: 15000 });
        if (response.status() >= 300 && response.status() < 400) {
          if (request.isNavigationRequest()) navigationError = 'REFERENCE_LOGIN_REQUIRED';
          await response.dispose(); await route.abort(); return;
        }
        await route.fulfill({ response });
        await response.dispose();
      } catch {
        if (request.isNavigationRequest() && !navigationError) navigationError = 'REFERENCE_UNAVAILABLE';
        await route.abort().catch(() => {});
      }
    });
    try {
      await page.goto(target.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      if (signal.aborted) throw new Error('REFERENCE_CANCELLED');
      if (navigationError) throw new Error(navigationError);
      if (parseXhsReference(page.url()).noteId !== target.noteId) throw new Error('REFERENCE_UNAVAILABLE');
      const expression = `(${pageScript})({noteId:${JSON.stringify(target.noteId)}})`;
      let data: { title?: string; body?: string; error?: string } = {};
      const deadline = Date.now() + 10000;
      do {
        if (signal.aborted) throw new Error('REFERENCE_CANCELLED');
        data = await page.evaluate(expression);
        if (data.body || data.error) break;
        await new Promise((resolve) => setTimeout(resolve, 200));
      } while (Date.now() < deadline);
      if (data.error === 'LOGIN_REQUIRED' || data.error === 'VERIFICATION_REQUIRED') throw new Error('REFERENCE_LOGIN_REQUIRED');
      if (data.error || !data.body?.trim()) throw new Error('REFERENCE_UNAVAILABLE');
      const body = clip(data.body.trim(), 20000);
      const title = clip(data.title?.trim() ?? '', 200);
      return { text: [title, body].filter(Boolean).join('\n\n'), sourceUrl: target.url, title, partial: data.body.length > 20000 };
    } catch (error) {
      if (navigationError) throw new Error(navigationError);
      throw error;
    } finally {
      await page.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
      await page.close().catch(() => {});
    }
  } finally { signal.removeEventListener('abort', cancel); await close(); }
}

export async function extractXhsReference(value: string, env: Pick<RelayEnv, 'BROWSER'>, externalSignal?: AbortSignal) {
  const controller = new AbortController();
  const forward = () => controller.abort('REFERENCE_CANCELLED');
  externalSignal?.addEventListener('abort', forward, { once: true });
  if (externalSignal?.aborted) forward();
  const timer = setTimeout(() => controller.abort('REFERENCE_TIMEOUT'), 55000);
  let aborted!: () => void;
  const cancellation = new Promise<never>((_, reject) => {
    aborted = () => reject(new Error(typeof controller.signal.reason === 'string' ? controller.signal.reason : 'REFERENCE_CANCELLED'));
    controller.signal.addEventListener('abort', aborted, { once: true });
  });
  try {
    if (controller.signal.aborted) throw new Error('REFERENCE_CANCELLED');
    return await Promise.race([readInBrowser(value, env, controller.signal), cancellation]);
  } finally {
    clearTimeout(timer);
    controller.signal.removeEventListener('abort', aborted);
    externalSignal?.removeEventListener('abort', forward);
  }
}
