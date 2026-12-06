import { useState } from 'react';

type Props = {
  relayBaseUrl?: string;
  fetchRelay?: (url: string, init: RequestInit) => Promise<Response>;
};

export default function AiAccessSettings({
  relayBaseUrl = import.meta.env.VITE_AI_RELAY_URL ?? '',
  fetchRelay = (url, init) => fetch(url, init),
}: Props) {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const check = async () => {
    setError(''); setStatus('');
    if (!relayBaseUrl) { setError('AI 服务地址还未配置'); return; }
    setChecking(true);
    try {
      const response = await fetchRelay(`${relayBaseUrl.replace(/\/$/, '')}/v1/health`, { method: 'GET', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) { setError('暂时无法连接 AI 服务，请稍后重试'); return; }
      const result = await response.json() as { status?: string };
      if (result.status !== 'ok') { setError('暂时无法连接 AI 服务，请稍后重试'); return; }
      setStatus('连接正常，后台已配置；如生成失败，请稍后重试');
    } catch {
      setError('暂时无法连接 AI 服务，请检查网络后重试');
    } finally { setChecking(false); }
  };

  return <section className="settings-section">
    <h3>AI 服务</h3>
    <p>DeepSeek 已由应用后台统一接入，无需填写密钥或访问码。主动使用 AI，或启用自动发酵、自动补稿后，相关素材会发送给 AI 服务；转发服务不会保存正文。</p>
    <div className="settings-actions">
      <button type="button" disabled={checking} onClick={() => void check()}>{checking ? '检查中…' : '检查连接'}</button>
    </div>
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
