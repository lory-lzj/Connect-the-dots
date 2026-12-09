import { useState } from 'react';
import type { StyleProfile } from '../../data/types';

export default function StyleExtraction({ samples, onExtract, onSave, onSaved }: {
  samples: string[];
  onExtract: (samples: string[]) => Promise<string>;
  onSave: (name: string, description: string, activate?: boolean) => Promise<StyleProfile>;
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
    catch (value) { setError(value instanceof Error ? value.message : '风格提炼失败，样本文案仍已保存在本机。'); }
    finally { setBusy(false); }
  };
  const save = async (activate = false) => {
    if (!name.trim() || !description.trim()) return;
    if (name.trim().length > 120 || description.trim().length > 2000) { setError('风格名称最多 120 字符，描述最多 2000 字符，请缩短后保存。'); return; }
    setBusy(true); setError(''); setStatus('');
    try { const profile = await (activate ? onSave(name.trim(), description.trim(), true) : onSave(name.trim(), description.trim())); onSaved?.(profile); setStatus(activate ? '风格已保存并设为当前使用' : '风格已保存'); }
    catch { setError('风格保存失败，请重试。'); }
    finally { setBusy(false); }
  };
  return <div className="style-review">
    <button type="button" disabled={busy} onClick={() => void extract()}>提炼写作风格</button>
    {description && <>
      <label htmlFor="style-name">风格名称</label><input id="style-name" aria-label="风格名称" value={name} onChange={(event) => setName(event.target.value)} />
      <label htmlFor="style-description">风格描述</label><textarea id="style-description" aria-label="风格描述" rows={5} value={description} onChange={(event) => setDescription(event.target.value)} />
      <small>{description.length} / 2000 字符</small>
      <button type="button" disabled={busy || !description.trim()} onClick={() => void save(false)}>保存风格</button>
      <button type="button" disabled={busy || !description.trim()} onClick={() => void save(true)}>保存并使用</button>
    </>}
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
