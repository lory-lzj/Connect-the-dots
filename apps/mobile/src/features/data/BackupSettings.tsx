import { useRef, useState } from 'react';
import { getBackupPreview, type BackupPreview } from '../../data/backup/exportBackup';
import { useLanguage } from '../../i18n/LanguageContext';
import { errorKey } from '../../i18n/errors';

export default function BackupSettings({ onExport, onImport }: { onExport: () => Promise<void>; onImport: (text: string) => Promise<void> }) {
  const { t } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const chooseFile = async (file?: File) => {
    setError(''); setStatus(''); setPreview(null); setPendingText(null);
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      setPreview(getBackupPreview(text)); setPendingText(text);
    } catch (caught) { setError(t(errorKey(caught, 'backup.readFailed'))); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const confirmRestore = async () => {
    if (!pendingText) return;
    setBusy(true); setError('');
    try { await onImport(pendingText); setPendingText(null); setPreview(null); setStatus(t('backup.restored')); }
    catch (caught) { setError(t(errorKey(caught, 'backup.restoreFailed'))); }
    finally { setBusy(false); }
  };
  return <section className="settings-section backup-settings">
    <h3>{t('backup.title')}</h3>
    <p>{t('backup.intro')}</p>
    <div className="settings-actions">
      <button type="button" disabled={busy} onClick={() => { setBusy(true); setError(''); void onExport().then(() => setStatus(t('backup.ready'))).catch((caught) => setError(t(errorKey(caught, 'backup.exportFailed')))).finally(() => setBusy(false)); }}>{t('backup.export')}</button>
      <button type="button" disabled={busy} onClick={() => input.current?.click()}>{t('backup.chooseRestore')}</button>
      <input ref={input} aria-label={t('backup.fileAria')} type="file" accept=".json,application/json" hidden onChange={(event) => void chooseFile(event.target.files?.[0])} />
    </div>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {preview && pendingText && <div className="disclosure-backdrop"><section className="disclosure-dialog" role="alertdialog" aria-label={t('backup.confirmAria')} aria-modal="true">
      <h4>{t('backup.confirmTitle')}</h4><p>{t('backup.preview', { ideas: preview.ideas, drafts: preview.drafts, styleSamples: preview.styleSamples, topics: preview.topics, fermentationGroups: preview.fermentationGroups, weeklyPlans: preview.weeklyPlans })}</p><p>{t('backup.confirmText')}</p>
      <div className="settings-actions"><button type="button" disabled={busy} onClick={() => void confirmRestore()}>{t('backup.confirmReplace')}</button><button type="button" disabled={busy} onClick={() => { setPendingText(null); setPreview(null); }}>{t('backup.cancelRestore')}</button></div>
    </section></div>}
  </section>;
}
