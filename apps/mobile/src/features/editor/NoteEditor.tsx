import { useState } from 'react';
import type { Draft } from '../../data/types';

type Props = {
  draft: Draft;
  onSave: (title: string, body: string) => Promise<void>;
  onRegenerate: () => Promise<Draft>;
  copyText?: (value: string) => Promise<void>;
  onBack?: () => void;
};

const writeToClipboard = async (value: string) => {
  if (!navigator.clipboard?.writeText) throw new Error('CLIPBOARD_UNAVAILABLE');
  await navigator.clipboard.writeText(value);
};

export default function NoteEditor({ draft, onSave, onRegenerate, copyText = writeToClipboard, onBack }: Props) {
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(draft.body);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true); setError(''); setNotice('');
    try { await onSave(title, body); setNotice('草稿已保存'); }
    catch { setError('保存失败，请稍后重试。'); }
    finally { setBusy(false); }
  };
  const regenerate = async () => {
    setBusy(true); setError(''); setNotice('');
    try { const updated = await onRegenerate(); setTitle(updated.title); setBody(updated.body); setNotice('已生成新版本'); }
    catch { setError('重新生成失败，当前编辑内容已保留。'); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await copyText(`${title}\n\n${body}`); setNotice('已复制到剪贴板'); setError(''); }
    catch { setError('复制失败，请检查应用剪贴板权限。'); }
  };

  return <section className="note-editor">
    <div className="editor-heading"><button className="text-button" type="button" onClick={onBack}>返回</button><span>AI 生成草稿 · 需你确认后发布</span></div>
    <label htmlFor="draft-title">笔记标题</label>
    <input id="draft-title" aria-label="笔记标题" value={title} onChange={(event) => setTitle(event.target.value)} />
    <label htmlFor="draft-body">笔记正文</label>
    <textarea id="draft-body" aria-label="笔记正文" rows={14} value={body} onChange={(event) => setBody(event.target.value)} />
    {draft.sourceIdeaIds.length > 0 && <p className="draft-source">来源于 {draft.sourceIdeaIds.length} 条灵感</p>}
    <div className="editor-actions">
      <button type="button" disabled={busy} onClick={() => void save()}>保存草稿</button>
      <button type="button" disabled={busy} onClick={() => void regenerate()}>{busy ? '处理中…' : '重新生成'}</button>
      <button type="button" disabled={busy} onClick={() => void copy()}>复制笔记</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
