import { useState } from 'react';
import type { StyleProfile } from '../../data/types';

export default function StyleExtraction({ samples, onExtract, onSave, onSaved }: {
  samples: string[];
  onExtract: (samples: string[]) => Promise<string>;
  onSave: (name: string, description: string) => Promise<StyleProfile>;
  onSaved?: (profile: StyleProfile) => void;
}) {
  const [name, setName] = useState('我的写作风格');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const extract = async () => {
    const usable = samples.filter((sample) => sample.trim());
    if (!usable.length) { setError('先添加至少一篇文案样本'); return; }
    setBusy(true); setError(''); setStatus('');
    try { setDescription(await onExtract(usable)); setStatus('风格描述已生成，可以继续编辑'); }
    catch { setError('风格提炼失败，样本文案仍已保存在本机。'); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!name.trim() || !description.trim()) return;
    setBusy(true);
    try { const profile = await onSave(name.trim(), description.trim()); onSaved?.(profile); setStatus('风格已保存'); }
    catch { setError('风格保存失败，请重试。'); }
    finally { setBusy(false); }
  };
  return <div className="style-review">
    <button type="button" disabled={busy} onClick={() => void extract()}>提炼写作风格</button>
    {description && <>
      <label htmlFor="style-name">风格名称</label><input id="style-name" aria-label="风格名称" value={name} onChange={(event) => setName(event.target.value)} />
      <label htmlFor="style-description">风格描述</label><textarea id="style-description" aria-label="风格描述" rows={5} value={description} onChange={(event) => setDescription(event.target.value)} />
      <button type="button" disabled={busy || !description.trim()} onClick={() => void save()}>保存风格</button>
    </>}
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
