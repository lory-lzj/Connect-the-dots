import { useState } from 'react';
import type { StyleProfile } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

export default function StyleTest({ profile, onPreview }: { profile: StyleProfile; onPreview: (profile: StyleProfile, text: string) => Promise<string> }) {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    if (!text.trim()) return;
    setBusy(true); setError('');
    try { setPreview(await onPreview(profile, text.trim())); }
    catch { setError(t('style.testFailed')); }
    finally { setBusy(false); }
  };
  return <div className="style-test">
    <label htmlFor={`style-test-${profile.id}`}>{t('style.testLabel')}</label>
    <textarea id={`style-test-${profile.id}`} aria-label={t('style.testAria', { name: profile.name })} value={text} onChange={(event) => setText(event.target.value)} rows={2} />
    <button type="button" aria-label={t('style.previewAria', { name: profile.name })} disabled={busy || !text.trim()} onClick={() => void run()}>{t('style.preview')}</button>
    {preview && <p className="style-preview">{preview}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
