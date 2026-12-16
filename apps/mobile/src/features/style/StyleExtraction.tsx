import { useState } from 'react';
import type { StyleProfile } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';
import { errorKey } from '../../i18n/errors';

export default function StyleExtraction({ samples, onExtract, onSave, onSaved }: {
  samples: string[];
  onExtract: (samples: string[]) => Promise<string>;
  onSave: (name: string, description: string, activate?: boolean) => Promise<StyleProfile>;
  onSaved?: (profile: StyleProfile) => void;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(() => t('style.defaultName'));
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const extract = async () => {
    const usable = samples.filter((sample) => sample.trim());
    if (!usable.length) { setError(t('style.addSampleFirst')); return; }
    setBusy(true); setError(''); setStatus('');
    try { setDescription(await onExtract(usable)); setStatus(t('style.extracted')); }
    catch (value) { setError(t(errorKey(value, 'style.extractFailed'))); }
    finally { setBusy(false); }
  };
  const save = async (activate = false) => {
    if (!name.trim() || !description.trim()) return;
    if (name.trim().length > 120 || description.trim().length > 2000) { setError(t('style.tooLong')); return; }
    setBusy(true); setError(''); setStatus('');
    try { const profile = await (activate ? onSave(name.trim(), description.trim(), true) : onSave(name.trim(), description.trim())); onSaved?.(profile); setStatus(activate ? t('style.savedAndActive') : t('style.saved')); }
    catch (value) { setError(t(errorKey(value, 'style.saveFailed'))); }
    finally { setBusy(false); }
  };
  return <div className="style-review">
    <button type="button" disabled={busy} onClick={() => void extract()}>{t('style.extract')}</button>
    {description && <>
      <label htmlFor="style-name">{t('style.name')}</label><input id="style-name" aria-label={t('style.name')} value={name} onChange={(event) => setName(event.target.value)} />
      <label htmlFor="style-description">{t('style.description')}</label><textarea id="style-description" aria-label={t('style.description')} rows={5} value={description} onChange={(event) => setDescription(event.target.value)} />
      <small>{t('style.charsCount', { count: description.length })}</small>
      <button type="button" disabled={busy || !description.trim()} onClick={() => void save(false)}>{t('style.save')}</button>
      <button type="button" disabled={busy || !description.trim()} onClick={() => void save(true)}>{t('style.saveAndUse')}</button>
    </>}
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
