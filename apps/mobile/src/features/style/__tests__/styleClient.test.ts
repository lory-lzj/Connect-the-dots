import { describe, expect, it, vi } from 'vitest';
import { createAiClient } from '../../ai/aiClient';

describe('phone style analysis boundaries', () => {
  it('uses the same versioned style instruction as the MCP tool', async () => {
    const fetcher = vi.fn(async (_url: string, _options: RequestInit) => new Response(JSON.stringify({ text: '短句，具体场景，平和收尾。' })));
    const client = createAiClient({ relayBaseUrl: 'https://relay.example', fetcher });
    await client.extractStyle(['我的工作观察']);
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(body.instruction).toContain('xhs-text-style-v1');
    expect(body.instruction).toContain('不推断身份');
    expect(body.samples).toEqual(['我的工作观察']);
  });
  it('rejects excessive sample count, UTF16 length and UTF8 bytes before sending', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ text: '风格' })));
    const client = createAiClient({ relayBaseUrl: 'https://relay.example', fetcher });
    for (const samples of [[], [''], Array(6).fill('文案'), ['😀'.repeat(4001)], Array(3).fill('中'.repeat(6000))]) {
      await expect(client.extractStyle(samples)).rejects.toThrow();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('preserves a long response as an error instead of silently truncating it', async () => {
    const client = createAiClient({ relayBaseUrl: 'https://relay.example', fetcher: async () => new Response(JSON.stringify({ text: '字'.repeat(2001) })) });
    await expect(client.extractStyle(['有效文案'])).rejects.toMatchObject({ code: 'INVALID_STYLE_RESPONSE' });
  });
});
