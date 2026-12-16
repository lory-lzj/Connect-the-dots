import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

export default function FermentationLabelDialog({ loadLabels, onConfirm, onCancel }: {
  loadLabels: () => Promise<string[]>;
  onConfirm: (label: string) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [labels, setLabels] = useState<string[]>([]);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    loadLabels().then((values) => { if (active) setLabels(values); }).catch(() => {
      if (active) setError(t('ferment.labelDialog.readHistoryFailed'));
    });
    return () => { active = false; };
  }, [loadLabels]);

  return <dialog ref={dialog} className="label-dialog" aria-labelledby="fermentation-label-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) onCancel();
  }}>
    <h3 id="fermentation-label-title">{t('ferment.labelDialog.title')}</h3>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (!label.trim() || busy) return;
      setBusy(true);
      setError('');
      try { await onConfirm(label.trim()); }
      catch { setError(t('ferment.labelDialog.addFailed')); }
      finally { setBusy(false); }
    }}>
      <label htmlFor="fermentation-label">{t('ferment.labelDialog.label')}</label>
      <input id="fermentation-label" autoFocus required maxLength={40} value={label} disabled={busy} onChange={(event) => setLabel(event.target.value)} />
      <label htmlFor="fermentation-history">{t('ferment.labelDialog.history')}</label>
      <select id="fermentation-history" value={labels.includes(label) ? label : ''} disabled={busy || labels.length === 0} onChange={(event) => setLabel(event.target.value)}>
        <option value="" disabled>{labels.length ? t('ferment.labelDialog.selectHistory') : t('ferment.labelDialog.noHistory')}</option>
        {labels.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
      {error && <p role="alert">{error}</p>}
      <div className="label-dialog-actions">
        <button type="button" disabled={busy} onClick={onCancel}>{t('idea.detail.cancel')}</button>
        <button type="submit" disabled={busy || !label.trim()}>{t('ferment.labelDialog.add')}</button>
      </div>
    </form>
  </dialog>;
}
