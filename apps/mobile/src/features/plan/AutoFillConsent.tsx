import { useState } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

export default function AutoFillConsent({ enabled, busy = false, onChange }: { enabled: boolean; busy?: boolean; onChange: (value: boolean) => Promise<void> }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const toggle = async (value: boolean) => {
    setSaving(true);
    try { await onChange(value); setOpen(false); }
    finally { setSaving(false); }
  };
  return <section className="autofill-consent">
    <h4>{t('plan.autofillTitle')}</h4>
    <p>{t('plan.autofillIntro')}</p>
    {enabled ? <button type="button" disabled={busy || saving} onClick={() => void toggle(false)}>{t('plan.autofillDisable')}</button> : <button type="button" disabled={busy || saving} onClick={() => setOpen(true)}>{t('plan.autofillEnable')}</button>}
    {open && <div className="disclosure-backdrop"><section className="disclosure-dialog" role="alertdialog" aria-label={t('plan.autofillDisclosureAria')} aria-modal="true">
      <h4>{t('plan.autofillDisclosureTitle')}</h4>
      <p>{t('plan.autofillDisclosureText')}</p>
      <div className="settings-actions"><button type="button" disabled={saving} onClick={() => void toggle(true)}>{t('plan.confirm')}</button><button type="button" onClick={() => setOpen(false)}>{t('plan.notNow')}</button></div>
    </section></div>}
  </section>;
}
