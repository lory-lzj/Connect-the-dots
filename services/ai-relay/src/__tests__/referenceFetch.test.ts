import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractPublicText } from '../referenceFetch';

afterEach(() => vi.unstubAllGlobals());

describe('public reference extraction', () => {
  it('returns readable page text after removing scripts and markup', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html><script>private code</script><p>A long public article paragraph with useful writing style details and examples.</p></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));

    await expect(extractPublicText('https://example.org/article')).resolves.toContain('A long public article paragraph');
    await expect(extractPublicText('https://example.org/article')).resolves.not.toContain('private code');
  });

  it('bounds the response size before returning extracted text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(`<p>${'x'.repeat(600_000)}</p>`, { headers: { 'Content-Type': 'text/html' } })));

    await expect(extractPublicText('https://example.org/large')).rejects.toThrow('REFERENCE_UNAVAILABLE');
  });

  it('uses a finite timeout and manual redirect handling for public URLs', async () => {
    const fetchPage = vi.fn(async (_url: string, _options: RequestInit) => new Response(`<p>${'This article has enough useful text to pass the minimum length check.'}</p>`, { headers: { 'Content-Type': 'text/html' } }));
    vi.stubGlobal('fetch', fetchPage);

    await extractPublicText('https://example.org/article');

    expect(fetchPage.mock.calls[0]?.[1].redirect).toBe('manual');
    expect(fetchPage.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
  });
});
