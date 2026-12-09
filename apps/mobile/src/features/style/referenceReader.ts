import { Capacitor, registerPlugin } from '@capacitor/core';
import extractorScript from '../../../../../mcp/xiaohongshu/page-extract.js?raw';
import { aiClient } from '../ai/aiClient';

type NativeResult = { title: string; bodyText: string; noteId: string; sourceUrl: string; status?: string; warnings?: string[] };
type NativeOptions = { url: string; extractorScript: string };
const reader = registerPlugin<{ readNote(options: NativeOptions): Promise<NativeResult>; cancelRead(): Promise<void> }>('XhsReader');
const paths = /^\/(?:explore|discovery\/item|search_result)\/([a-f\d]{24})\/?$/i;
let onlineRead: AbortController | undefined;

export function parseReferenceInput(input: string) {
  if (!input.trim() || input.length > 10_000) throw new Error('请粘贴一个参考链接或分享文案，长度不超过 10000 字符。');
  const links = [...new Set((input.match(/https?:\/\/[^\s<>"“”]+/g) ?? []).map((s) => s.replace(/[。，；！？」』】）》、.,;!]+$/, '')))];
  if (links.length !== 1) throw new Error('请只保留一个有效的参考链接。');
  let target: URL;
  try { target = new URL(links[0]!); } catch { throw new Error('参考链接格式不正确。'); }
  if (target.username || target.password || target.port || links[0]!.length > 2000 || /[\\\u0000-\u0020]/.test(links[0]!)) throw new Error('这个参考链接不支持读取。');
  const host = target.hostname.toLowerCase();
  const isXhs = ['xiaohongshu.com', 'www.xiaohongshu.com', 'xhslink.com'].includes(host);
  const noteId = paths.exec(target.pathname)?.[1]?.toLowerCase() ?? null;
  if (isXhs && (target.protocol !== 'https:' || (host === 'xhslink.com' ? target.pathname === '/' : !noteId))) throw new Error('请提供小红书笔记链接，而不是搜索页或个人主页。');
  return { url: links[0]!, isXhs, noteId };
}

type OnlineResult = string | { url: string; content: string; partial?: boolean };
type ReaderDependencies = { native: boolean; preferOnline?: boolean; readNative: (options: NativeOptions) => Promise<NativeResult>; readWeb: (url: string) => Promise<OnlineResult> };
export async function readReference(input: string, dependencies: ReaderDependencies = {
  native: Capacitor.isNativePlatform(),
  preferOnline: true,
  readNative: (options: NativeOptions) => reader.readNote(options),
  readWeb: (url: string) => aiClient.extractReferenceDetails(url, onlineRead?.signal),
}) {
  const parsed = parseReferenceInput(input);
  if (!parsed.isXhs || dependencies.preferOnline) {
    onlineRead?.abort();
    const controller = new AbortController();
    onlineRead = controller;
    try {
      const value = await dependencies.readWeb(parsed.url);
      return typeof value === 'string' ? { url: parsed.url, title: '', content: value, partial: false } : { ...value, title: '' };
    } finally { if (onlineRead === controller) onlineRead = undefined; }
  }
  if (!dependencies.native) throw new Error('小红书正文读取请在 Android 安装包中使用；网页预览可手动粘贴文案。');
  const result = await dependencies.readNative({ url: parsed.url, extractorScript });
  const resolved = parseReferenceInput(result.sourceUrl);
  if (!resolved.isXhs || !resolved.noteId || (parsed.noteId && parsed.noteId !== resolved.noteId) || result.noteId !== resolved.noteId) throw new Error('页面没有返回目标笔记，已停止读取。');
  if (typeof result.bodyText !== 'string' || !result.bodyText.trim()) throw new Error('这篇笔记没有可读取的正文，第一版暂不识别图片内文字。');
  const title = typeof result.title === 'string' ? result.title.trim().slice(0, 200) : '';
  return { url: result.sourceUrl, title, content: [title, result.bodyText.trim()].filter(Boolean).join('\n\n'), partial: result.status === 'partial' };
}

export function cancelReferenceRead() {
  onlineRead?.abort();
  onlineRead = undefined;
  if (Capacitor.isNativePlatform()) void reader.cancelRead().catch(() => {});
}
