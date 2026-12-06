import type { GenerationRequest } from '@connect/contracts';

export class AiRelayError extends Error {
  constructor(public readonly code: string, message: string) { super(message); }
}

type ClientOptions = { relayBaseUrl: string; fetcher?: (url: string, init: RequestInit) => Promise<Response> };

export function createAiClient({ relayBaseUrl, fetcher = (url, init) => fetch(url, init) }: ClientOptions) {
  const send = async (path: string, body: unknown): Promise<string> => {
    if (!relayBaseUrl) throw new AiRelayError('CONFIG_MISSING', 'AI 服务地址还未配置。');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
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
      const message = code === 'CONFIG_MISSING' ? 'AI 后台尚未配置完成，请联系应用提供者。' : code === 'RATE_LIMITED' ? 'AI 使用次数暂时达到上限。' : code === 'AI_UNAVAILABLE' ? 'AI 服务暂时不可用，已保留本地内容。' : '请求未能完成，请稍后重试。';
      throw new AiRelayError(code, message);
    }
    const result = await response.json().catch(() => null) as { text?: unknown } | null;
    if (!result || typeof result.text !== 'string' || !result.text.trim() || result.text.length > 12_000) throw new AiRelayError('INVALID_RESPONSE', 'AI 返回内容暂时无法读取，请重试。');
    return result.text;
    } finally { clearTimeout(timeout); }
  };

  return {
    generate: (request: GenerationRequest) => send('/v1/ai/generate', request),
    extractStyle: (samples: string[], instruction?: string) => send('/v1/ai/style', { samples, instruction }),
    extractReference: (url: string) => send('/v1/ai/extract-reference', { url }),
  };
}

export const aiClient = createAiClient({ relayBaseUrl: import.meta.env.VITE_AI_RELAY_URL ?? '' });
