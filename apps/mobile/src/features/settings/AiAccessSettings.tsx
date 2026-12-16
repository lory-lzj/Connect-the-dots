import { useState } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

type Props = {
  relayBaseUrl?: string;
  fetchRelay?: (url: string, init: RequestInit) => Promise<Response>;
};

export default function AiAccessSettings({
  relayBaseUrl = import.meta.env.VITE_AI_RELAY_URL ?? '',
  fetchRelay = (url, init) => fetch(url, init),
}: Props) {
  const { t } = useLanguage();
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const check = async () => {
    setError(''); setStatus('');
    if (!relayBaseUrl) { setError(t('aiAccess.notConfigured')); return; }
    setChecking(true);
    try {
      const response = await fetchRelay(`${relayBaseUrl.replace(/\/$/, '')}/v1/health`, { method: 'GET', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) { setError(t('aiAccess.connectFailed')); return; }
      const result = await response.json() as { status?: string };
      if (result.status !== 'ok') { setError(t('aiAccess.connectFailed')); return; }
      setStatus(t('aiAccess.ok'));
    } catch {
      setError(t('aiAccess.connectFailedNetwork'));
    } finally { setChecking(false); }
  };

  return <section className="settings-section">
    <h3>{t('aiAccess.title')}</h3>
    <p>{t('aiAccess.intro')}</p>
    <div className="settings-actions">
      <button type="button" disabled={checking} onClick={() => void check()}>{checking ? t('aiAccess.checking') : t('aiAccess.check')}</button>
    </div>
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
