import { useState } from 'react';
import type { StyleProfile } from '../../data/types';

export default function StyleTest({ profile, onPreview }: { profile: StyleProfile; onPreview: (profile: StyleProfile, text: string) => Promise<string> }) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    if (!text.trim()) return;
    setBusy(true); setError('');
    try { setPreview(await onPreview(profile, text.trim())); }
    catch { setError('模仿预览失败，已保留输入内容。'); }
    finally { setBusy(false); }
  };
  return <div className="style-test">
    <label htmlFor={`style-test-${profile.id}`}>试写一段看看</label>
    <textarea id={`style-test-${profile.id}`} aria-label={`风格测试内容：${profile.name}`} value={text} onChange={(event) => setText(event.target.value)} rows={2} />
    <button type="button" aria-label={`预览模仿效果：${profile.name}`} disabled={busy || !text.trim()} onClick={() => void run()}>预览模仿效果</button>
    {preview && <p className="style-preview">{preview}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
