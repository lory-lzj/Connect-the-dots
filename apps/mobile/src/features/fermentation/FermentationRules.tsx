import { useState } from 'react';
import type { FermentationRules as Rules } from '../../data/types';
import { useLanguage } from '../../i18n/LanguageContext';

export default function FermentationRules({ showHeading = true, rules, onSave }: { showHeading?: boolean; rules: Rules; onSave: (value: Rules) => Promise<void> }) {
  const { t } = useLanguage();
  const [threshold, setThreshold] = useState(rules.threshold);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const save = async (enabled: boolean) => {
    setBusy(true); setStatus('');
    try { await onSave({ enabled, threshold }); setShowDisclosure(false); setStatus(enabled ? t('ferment.rules.enabled') : t('ferment.rules.disabled')); }
    finally { setBusy(false); }
  };
  return <section className="settings-section fermentation-rules">
    {showHeading && <h3>{t('ferment.rules.title')}</h3>}
    <p>{t('ferment.rules.intro')}</p>
    <label htmlFor="fermentation-threshold">{t('ferment.rules.thresholdLabel')}</label>
    <input id="fermentation-threshold" aria-label={t('ferment.rules.thresholdAria')} type="number" min={2} max={10} value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} />
    <p>{t('ferment.rules.progressText', { threshold })}</p>
    {rules.enabled ? <button type="button" disabled={busy} onClick={() => void save(false)}>{t('ferment.rules.disable')}</button> : <button type="button" disabled={busy} onClick={() => setShowDisclosure(true)}>{t('ferment.rules.enable')}</button>}
    {showDisclosure && <div className="disclosure-backdrop"><section className="disclosure-dialog" role="alertdialog" aria-label={t('ferment.rules.disclosureAria')} aria-modal="true">
      <h4>{t('ferment.rules.disclosureTitle')}</h4>
      <p>{t('ferment.rules.disclosureText')}</p>
      <div className="settings-actions"><button type="button" disabled={busy} onClick={() => void save(true)}>{t('ferment.rules.confirm')}</button><button type="button" onClick={() => setShowDisclosure(false)}>{t('ferment.rules.notNow')}</button></div>
    </section></div>}
    {status && <p role="status">{status}</p>}
  </section>;
}
