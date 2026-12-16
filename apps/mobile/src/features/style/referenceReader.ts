import { Capacitor, registerPlugin } from '@capacitor/core';
import extractorScript from '../../../../../mcp/xiaohongshu/page-extract.js?raw';
import { aiClient } from '../ai/aiClient';
import { LocalizedError } from '../../i18n/errors';

type NativeResult = { title: string; bodyText: string; noteId: string; sourceUrl: string; status?: string; warnings?: string[] };
type NativeOptions = { url: string; extractorScript: string };
const reader = registerPlugin<{ readNote(options: NativeOptions): Promise<NativeResult>; cancelRead(): Promise<void> }>('XhsReader');
const paths = /^\/(?:explore|discovery\/item|search_result)\/([a-f\d]{24})\/?$/i;
let onlineRead: AbortController | undefined;

export function parseReferenceInput(input: string) {
  if (!input.trim() || input.length > 10_000) throw new LocalizedError('ref.inputTooLong');
  const links = [...new Set((input.match(/https?:\/\/[^\s<>"“”]+/g) ?? []).map((s) => s.replace(/[。，；！？」』】）》、.,;!]+$/, '')))];
  if (links.length !== 1) throw new LocalizedError('ref.singleLink');
  let target: URL;
  try { target = new URL(links[0]!); } catch { throw new LocalizedError('ref.invalidFormat'); }
  if (target.username || target.password || target.port || links[0]!.length > 2000 || /[\\\u0000-\u0020]/.test(links[0]!)) throw new LocalizedError('ref.unsupported');
  const host = target.hostname.toLowerCase();
  const isXhs = ['xiaohongshu.com', 'www.xiaohongshu.com', 'xhslink.com'].includes(host);
  const noteId = paths.exec(target.pathname)?.[1]?.toLowerCase() ?? null;
  if (isXhs && (target.protocol !== 'https:' || (host === 'xhslink.com' ? target.pathname === '/' : !noteId))) throw new LocalizedError('ref.xhsNoteOnly');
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
  if (!dependencies.native) throw new LocalizedError('ref.nativeOnly');
  const result = await dependencies.readNative({ url: parsed.url, extractorScript });
  const resolved = parseReferenceInput(result.sourceUrl);
  if (!resolved.isXhs || !resolved.noteId || (parsed.noteId && parsed.noteId !== resolved.noteId) || result.noteId !== resolved.noteId) throw new LocalizedError('ref.notTargetNote');
  if (typeof result.bodyText !== 'string' || !result.bodyText.trim()) throw new LocalizedError('ref.noBody');
  const title = typeof result.title === 'string' ? result.title.trim().slice(0, 200) : '';
  return { url: result.sourceUrl, title, content: [title, result.bodyText.trim()].filter(Boolean).join('\n\n'), partial: result.status === 'partial' };
}

export function cancelReferenceRead() {
  onlineRead?.abort();
  onlineRead = undefined;
  if (Capacitor.isNativePlatform()) void reader.cancelRead().catch(() => {});
}
