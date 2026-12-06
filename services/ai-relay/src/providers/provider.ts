import type { ChatMessage, RelayEnv } from '../types';

export class ProviderUnavailableError extends Error {}

export async function requestCompletion(env: RelayEnv, messages: ChatMessage[]): Promise<string> {
  try {
    const response = await fetch(env.AI_PROVIDER_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.AI_PROVIDER_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.AI_MODEL, messages, max_tokens: 1_200, temperature: 0.7, stream: false,
        ...(new URL(env.AI_PROVIDER_URL).hostname === 'api.deepseek.com' ? { thinking: { type: 'disabled' } } : {}),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new ProviderUnavailableError();
    const result = await response.json() as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = result.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new ProviderUnavailableError();
    return content.trim().slice(0, 12_000);
  } catch {
    throw new ProviderUnavailableError();
  }
}
