import { useEffect, useRef, useState } from 'react';
import type { StyleProfile, StyleSample } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';
import { errorKey, LocalizedError } from '../../i18n/errors';
import StyleExtraction from './StyleExtraction';
import StyleTest from './StyleTest';

type Props = {
  section?: '添加风格样本' | '我的文案样本' | '已保存的风格';
  samples: StyleSample[];
  profiles: StyleProfile[];
  activeStyleProfileId: string | null;
  onAddText: (content: string) => Promise<void>;
  onReadUrl: (url: string) => Promise<{ url: string; content: string; partial?: boolean }>;
  onSaveReference: (url: string, content: string) => Promise<void>;
  onReferenceSaved?: () => void;
  onCancelReading?: () => void;
  onDeleteSample: (sampleId: string) => Promise<void>;
  onEditSample?: (sampleId: string, content: string) => Promise<void>;
  onExtractStyle: (samples: string[]) => Promise<string>;
  onSaveStyle: (name: string, description: string, activate?: boolean) => Promise<StyleProfile>;
  onSelectStyle: (styleId: string) => Promise<void>;
  onDeleteStyle: (styleId: string) => Promise<void>;
  onTestStyle?: (style: StyleProfile, text: string) => Promise<string>;
};

export default function StyleLibrary(props: Props) {
  const { t } = useLanguage();
  const { samples, profiles, activeStyleProfileId, onAddText, onReadUrl, onSaveReference, onDeleteSample, onExtractStyle, onSaveStyle, onSelectStyle, onDeleteStyle, onTestStyle } = props;
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [fallbackText, setFallbackText] = useState('');
  const [preview, setPreview] = useState<{ url: string; content: string; partial?: boolean } | null>(null);
  const [editingSample, setEditingSample] = useState<string | null>(null);
  const [sampleText, setSampleText] = useState('');
  const [selection, setSelection] = useState<string[] | null>(null);
  const [createdProfiles, setCreatedProfiles] = useState<StyleProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const generation = useRef(0);
  const saving = useRef(false);
  const selectedIds = (selection ?? samples.filter((sample) => sample.content.trim()).slice(0, 5).map((sample) => sample.id)).filter((id) => samples.some((sample) => sample.id === id && sample.content.trim()));
  useEffect(() => () => { generation.current++; props.onCancelReading?.(); }, []);

  const addText = async () => {
    if (!text.trim()) return;
    if (saving.current) return;
    saving.current = true; setError('');
    try { await onAddText(text.trim()); setText(''); setStatus(t('style.sampleSaved')); }
    catch (value) { setError(t(errorKey(value, 'style.saveFailedGeneric'))); }
    finally { saving.current = false; }
  };
  const readUrl = async () => {
    if (!url.trim()) return;
    const request = ++generation.current;
    setBusy(true); setError(''); setStatus(''); setPreview(null); setFallbackOpen(false);
    try {
      const result = await onReadUrl(url.trim());
      if (generation.current !== request) return;
      if (!result.content.trim()) throw new LocalizedError('style.noBody');
      setPreview(result); setStatus(t('style.readDone'));
    } catch (value) { if (generation.current === request) { setFallbackOpen(true); setError(t(errorKey(value, 'style.readFailed'))); } }
    finally { if (generation.current === request) setBusy(false); }
  };
  const saveReference = async (source: string, content: string) => {
    if (!content.trim() || saving.current) return;
    const currentPage = generation.current;
    saving.current = true; setBusy(true); setError('');
    try {
      await onSaveReference(source, content.trim());
      if (generation.current !== currentPage) return;
      setPreview(null); setUrl(''); setFallbackText(''); setFallbackOpen(false); setStatus(t('style.sampleSaved')); props.onReferenceSaved?.();
    } catch (value) { setError(t(errorKey(value, 'style.saveFailedKeep'))); }
    finally { saving.current = false; if (generation.current === currentPage) setBusy(false); }
  };
  return <div className="style-library">
    {(!props.section || props.section === '添加风格样本') && <section className="settings-section">
      {!props.section && <h3>{t('style.addSamples')}</h3>}
      <label htmlFor="style-sample">{t('style.pasteSample')}</label>
      <textarea id="style-sample" aria-label={t('style.pasteSample')} rows={4} value={text} onChange={(event) => setText(event.target.value)} />
      <button type="button" disabled={!text.trim()} onClick={() => void addText()}>{t('style.saveSample')}</button>
      <label htmlFor="style-url">{t('style.referenceLink')}</label>
      <div className="inline-form"><input id="style-url" aria-label={t('style.referenceLink')} disabled={busy} value={url} onChange={(event) => setUrl(event.target.value)} placeholder={t('style.linkPlaceholder')} /><button type="button" disabled={!url.trim() || busy} onClick={() => void readUrl()}>{busy ? t('style.processing') : t('style.readLink')}</button></div>
      <p className="field-hint">{t('style.fieldHint')}</p>
      {busy && !saving.current && <button type="button" onClick={() => { generation.current++; props.onCancelReading?.(); setBusy(false); setStatus(t('style.readCancelled')); }}>{t('style.cancelRead')}</button>}
      {preview && <div className="reference-preview"><label htmlFor="reference-content">{t('style.readResult')}</label><textarea id="reference-content" aria-label={t('style.readResult')} rows={9} value={preview.content} onChange={(event) => setPreview({ ...preview, content: event.target.value })} />{preview.partial && <p>{t('style.bodyTruncated')}</p>}<button type="button" disabled={busy || !preview.content.trim()} onClick={() => void saveReference(preview.url, preview.content)}>{t('style.saveToSamples')}</button></div>}
      {fallbackOpen && <div className="reference-fallback"><label htmlFor="style-fallback">{t('style.pasteFromLink')}</label><textarea id="style-fallback" aria-label={t('style.pasteFromLink')} rows={4} value={fallbackText} onChange={(event) => setFallbackText(event.target.value)} /><button type="button" disabled={busy || !fallbackText.trim()} onClick={() => void saveReference(url, fallbackText)}>{t('style.savePasted')}</button></div>}
    </section>}

    {(!props.section || props.section === '我的文案样本') && <section className="settings-section">
      {!props.section && <h3>{t('style.mySamples')}</h3>}
      {samples.length === 0 ? <p>{t('style.samplesEmpty')}</p> : samples.map((sample) => <article className="sample-card" key={sample.id}>
        <label className="sample-selection"><input type="checkbox" aria-label={`${t('style.forExtraction')}：${sample.id}`} checked={selectedIds.includes(sample.id)} disabled={!sample.content.trim()} onChange={(event) => {
          if (event.target.checked && selectedIds.length >= 5) { setError(t('style.maxFive')); return; }
          setSelection(event.target.checked ? [...selectedIds, sample.id] : selectedIds.filter((id) => id !== sample.id));
        }} />{t('style.forExtraction')}</label>
        <p>{sample.content || t('style.waitingForPaste')}</p><small>{sample.sourceType === 'url' ? (() => { try { const source = new URL(sample.url ?? ''); return source.hostname + source.pathname; } catch { return t('style.referenceLinkFallback'); } })() : t('style.pastedText')}{sample.note && ` · ${sample.note}`}</small>
        {sample.content.length > 8000 && <p>{t('style.sampleTooLong')}</p>}
        {props.onEditSample && <button type="button" onClick={() => { setEditingSample(sample.id); setSampleText(sample.content); }}>{t('style.editSample')}</button>}
        {editingSample === sample.id && <div><label htmlFor="edit-sample-text">{t('style.editSampleLabel')}</label><textarea id="edit-sample-text" aria-label={t('style.editSampleLabel')} rows={8} value={sampleText} onChange={(event) => setSampleText(event.target.value)} /><button type="button" disabled={!sampleText.trim() || busy} onClick={() => {
          setBusy(true); setError(''); void props.onEditSample?.(sample.id, sampleText.trim()).then(() => { setEditingSample(null); setStatus(t('style.sampleEdited')); }).catch((value) => setError(t(errorKey(value, 'style.sampleEditFailed')))).finally(() => setBusy(false));
        }}>{t('style.saveSampleEdit')}</button></div>}
        <button type="button" onClick={() => void onDeleteSample(sample.id)}>{t('style.deleteSample')}</button>
      </article>)}
      <p>{t('style.selectionHint')}</p>
      <p className="field-hint">{t('style.selectionPrivacy')}</p>
      <StyleExtraction samples={samples.filter((sample) => selectedIds.includes(sample.id) && sample.content.trim()).slice(0, 5).map((sample) => sample.content)} onExtract={onExtractStyle} onSave={onSaveStyle} onSaved={(profile) => setCreatedProfiles((current) => [...current.filter((item) => item.id !== profile.id), profile])} />
    </section>}

    {(!props.section || props.section === '已保存的风格') && <section className="settings-section">
      {!props.section && <h3>{t('style.savedStyles')}</h3>}
      {[...profiles, ...createdProfiles.filter((item) => !profiles.some((profile) => profile.id === item.id))].map((profile) => <article className="profile-card" key={profile.id}>
        <div><strong>{profile.name}</strong>{activeStyleProfileId === profile.id && <span className="active-style">{t('style.current')}</span>}<p>{profile.description}</p></div>
        <div className="profile-actions"><button type="button" onClick={() => void onSelectStyle(profile.id)}>{t('style.useStyle', { name: profile.name })}</button><button type="button" onClick={() => void onDeleteStyle(profile.id)}>{t('style.delete')}</button></div>
        {onTestStyle && <StyleTest profile={profile} onPreview={onTestStyle} />}
      </article>)}
      {profiles.length === 0 && createdProfiles.length === 0 && <p>{t('style.noStyles')}</p>}
    </section>}
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
