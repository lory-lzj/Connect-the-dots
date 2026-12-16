import { useState } from 'react';
import type { Draft } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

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
  const { t } = useLanguage();
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(draft.body);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true); setError(''); setNotice('');
    try { await onSave(title, body); setNotice(t('note.draftSaved')); }
    catch { setError(t('note.saveFailed')); }
    finally { setBusy(false); }
  };
  const regenerate = async () => {
    setBusy(true); setError(''); setNotice('');
    try { const updated = await onRegenerate(); setTitle(updated.title); setBody(updated.body); setNotice(t('note.regenerated')); }
    catch { setError(t('note.regenerateFailed')); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await copyText(`${title}\n\n${body}`); setNotice(t('note.copied')); setError(''); }
    catch { setError(t('note.copyFailed')); }
  };

  return <section className="note-editor">
    <div className="editor-heading"><button className="text-button" type="button" onClick={onBack}>{t('app.back')}</button><span>{t('note.aiDraftHint')}</span></div>
    <label htmlFor="draft-title">{t('note.titleLabel')}</label>
    <input id="draft-title" aria-label={t('note.titleAria')} value={title} onChange={(event) => setTitle(event.target.value)} />
    <label htmlFor="draft-body">{t('note.bodyLabel')}</label>
    <textarea id="draft-body" aria-label={t('note.bodyAria')} rows={14} value={body} onChange={(event) => setBody(event.target.value)} />
    {draft.sourceIdeaIds.length > 0 && <p className="draft-source">{t('note.sourceOf', { count: draft.sourceIdeaIds.length })}</p>}
    <div className="editor-actions">
      <button type="button" disabled={busy} onClick={() => void save()}>{t('note.saveDraft')}</button>
      <button type="button" disabled={busy} onClick={() => void regenerate()}>{busy ? t('note.processing') : t('note.regenerate')}</button>
      <button type="button" disabled={busy} onClick={() => void copy()}>{t('note.copy')}</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
