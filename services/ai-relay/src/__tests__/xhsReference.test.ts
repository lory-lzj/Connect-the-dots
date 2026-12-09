import { afterEach, describe, expect, it, vi } from 'vitest';
import { launch } from '@cloudflare/playwright';
import { extractXhsReference, parseXhsReference } from '../xhsReference';
import type { RelayEnv } from '../types';

vi.mock('@cloudflare/playwright', () => ({ launch: vi.fn() }));
vi.mock('../xhs-page-script.txt', async () => ({ default: (await import('node:fs')).readFileSync(new URL('../../../../mcp/xiaohongshu/page-extract.js', import.meta.url), 'utf-8') }));
const id = '69717b9f0000000021031a4f';
const url = `https://www.xiaohongshu.com/discovery/item/${id}?xsec_token=fixture`;
afterEach(() => vi.restoreAllMocks());

describe('online XHS body reader', () => {
  it('keeps note identity and query parameters, and rejects non-note targets', () => {
    expect(parseXhsReference(url)).toMatchObject({ url, noteId: id });
    for (const value of ['https://127.0.0.1', 'https://www.xiaohongshu.com.evil.test/explore/' + id, 'https://www.xiaohongshu.com/search_result?keyword=a']) expect(() => parseXhsReference(value)).toThrow();
  });
  it('launches a fresh cloud browser and runs the MCP extraction script, then closes it', async () => {
    const page = { route: vi.fn(async () => {}), goto: vi.fn(async () => {}), url: () => url, evaluate: vi.fn(async () => ({ title: '目标标题', body: '正文😀', method: 'initial-state' })), unrouteAll: vi.fn(async () => {}), close: vi.fn(async () => {}) };
    const context = { newPage: vi.fn(async () => page) };
    const browser = { newContext: vi.fn(async () => context), close: vi.fn(async () => {}) };
    vi.mocked(launch).mockResolvedValue(browser as never);
    const result = await extractXhsReference(url, { BROWSER: {} } as RelayEnv);
    expect(result).toMatchObject({ text: '目标标题\n\n正文😀', sourceUrl: url, partial: false });
    expect(page.evaluate).toHaveBeenCalledWith(expect.stringContaining('__INITIAL_STATE__'));
    expect(browser.close).toHaveBeenCalledTimes(1);
  });
  it('does not return login pages or a different note as a successful sample', async () => {
    const page = { route: vi.fn(async () => {}), goto: vi.fn(async () => {}), url: () => url, evaluate: vi.fn(async () => ({ error: 'LOGIN_REQUIRED' })), unrouteAll: vi.fn(async () => {}), close: vi.fn(async () => {}) };
    const browser = { newContext: async () => ({ newPage: async () => page }), close: vi.fn(async () => {}) };
    vi.mocked(launch).mockResolvedValue(browser as never);
    await expect(extractXhsReference(url, { BROWSER: {} } as RelayEnv)).rejects.toThrow('REFERENCE_LOGIN_REQUIRED');
    expect(browser.close).toHaveBeenCalled();
  });
  it('closes the browser when the request is aborted', async () => {
    const controller = new AbortController();
    const page = { route: vi.fn(async () => {}), goto: vi.fn(async () => { controller.abort(); }), url: () => url, evaluate: vi.fn(async () => ({ title: '标题', body: '正文' })), unrouteAll: vi.fn(async () => {}), close: vi.fn(async () => {}) };
    const browser = { newContext: async () => ({ newPage: async () => page }), close: vi.fn(async () => {}) };
    vi.mocked(launch).mockResolvedValue(browser as never);
    await expect(extractXhsReference(url, { BROWSER: {} } as RelayEnv, controller.signal)).rejects.toThrow('REFERENCE_CANCELLED');
    expect(browser.close).toHaveBeenCalledTimes(1);
  });
});
