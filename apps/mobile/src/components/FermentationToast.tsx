import { useEffect } from 'react';
import { useLanguage } from '../i18n/LanguageContext';

export default function FermentationToast({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useLanguage();
  useEffect(() => {
    const timer = setTimeout(onDismiss, 2000);
    return () => clearTimeout(timer);
  }, [onDismiss]);
  return <p className="fermentation-toast" role="status" aria-live="polite" aria-atomic="true">{t('ferment.toast')}</p>;
}
