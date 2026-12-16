import { describe, expect, it, vi } from 'vitest';
import { parseReferenceInput, readReference, cancelReferenceRead } from '../referenceReader';
import { aiClient } from '../../ai/aiClient';

const id = '69717b9f0000000021031a4f';
const url = `https://www.xiaohongshu.com/discovery/item/${id}?xsec_token=a%2Bb&source=webshare`;

describe('phone reference reader', () => {
  it('extracts one link from share text without losing security parameters', () => {
    expect(parseReferenceInput(`48 【产品营销笔记】 😆 ${url}。`)).toEqual({ url, isXhs: true, noteId: id });
    expect(parseReferenceInput('https://xhslink.com/a/abc')).toEqual({ url: 'https://xhslink.com/a/abc', isXhs: true, noteId: null });
  });
  it('rejects unsafe inputs, multiple links and non-note XHS pages', () => {
    for (const value of ['', `http://www.xiaohongshu.com/explore/${id}`, `https://user:pass@www.xiaohongshu.com/explore/${id}`, `${url} https://example.org/post`, 'file:///a', 'https://www.xiaohongshu.com/search_result?keyword=abc']) {
      expect(() => parseReferenceInput(value)).toThrow();
    }
  });
  it('reads on the phone with exactly the same extractor script used by MCP', async () => {
    const readNative = vi.fn(async () => ({ title: '营销笔记', bodyText: '第一段\n\n第二段😀', noteId: id, sourceUrl: url, status: 'complete' }));
    const readWeb = vi.fn(async () => 'not used');
    const result = await readReference(`分享 ${url}`, { native: true, readNative, readWeb });
    expect(result).toMatchObject({ url, content: '营销笔记\n\n第一段\n\n第二段😀', title: '营销笔记' });
    expect(readNative).toHaveBeenCalledWith(expect.objectContaining({ url, extractorScript: expect.stringContaining('__INITIAL_STATE__') }));
    expect(readWeb).not.toHaveBeenCalled();
  });
  it('uses the online shared browser when enabled, without needing a desktop process', async () => {
    const readNative = vi.fn();
    const readWeb = vi.fn(async () => '标题\n\n在线提取的正文');
    await expect(readReference(url, { native: true, readNative, readWeb, preferOnline: true })).resolves.toMatchObject({ content: '标题\n\n在线提取的正文' });
    expect(readWeb).toHaveBeenCalledWith(url);
    expect(readNative).not.toHaveBeenCalled();
  });
  it('propagates cancellation to the online HTTP request', async () => {
    let signal: AbortSignal | undefined;
    const spy = vi.spyOn(aiClient, 'extractReferenceDetails').mockImplementation(async (_url, externalSignal) => {
      signal = externalSignal;
      return new Promise((_, reject) => externalSignal?.addEventListener('abort', () => reject(new Error('aborted'))));
    });
    const promise = readReference(url);
    cancelReferenceRead();
    expect(signal?.aborted).toBe(true);
    await expect(promise).rejects.toThrow('aborted');
    spy.mockRestore();
  });
  it('never accepts a different note or a title without body', async () => {
    const readWeb = vi.fn();
    for (const result of [{ title: '推荐', bodyText: 'other', noteId: 'aaaaaaaaaaaaaaaaaaaaaaaa', sourceUrl: url }, { title: '只有标题', bodyText: '', noteId: id, sourceUrl: url }]) {
      await expect(readReference(url, { native: true, readNative: async () => result, readWeb })).rejects.toThrow();
    }
  });
  it('retains regular webpage extraction and gives a clear browser-preview limitation', async () => {
    const readWeb = vi.fn(async () => '普通网页正文');
    await expect(readReference('https://example.org/post', { native: false, readNative: vi.fn(), readWeb })).resolves.toMatchObject({ content: '普通网页正文' });
    await expect(readReference(url, { native: false, readNative: vi.fn(), readWeb })).rejects.toMatchObject({ key: 'ref.nativeOnly' });
  });
});
