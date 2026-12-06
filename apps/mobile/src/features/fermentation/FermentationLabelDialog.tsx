import { useEffect, useRef, useState } from 'react';

export default function FermentationLabelDialog({ loadLabels, onConfirm, onCancel }: {
  loadLabels: () => Promise<string[]>;
  onConfirm: (label: string) => Promise<void>;
  onCancel: () => void;
}) {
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
      if (active) setError('暂时无法读取历史标签。');
    });
    return () => { active = false; };
  }, [loadLabels]);

  return <dialog ref={dialog} className="label-dialog" aria-labelledby="fermentation-label-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) onCancel();
  }}>
    <h3 id="fermentation-label-title">选择发酵标签</h3>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (!label.trim() || busy) return;
      setBusy(true);
      setError('');
      try { await onConfirm(label.trim()); }
      catch { setError('暂时无法加入发酵，请重试。'); }
      finally { setBusy(false); }
    }}>
      <label htmlFor="fermentation-label">发酵标签</label>
      <input id="fermentation-label" autoFocus required maxLength={40} value={label} disabled={busy} onChange={(event) => setLabel(event.target.value)} />
      <label htmlFor="fermentation-history">历史标签</label>
      <select id="fermentation-history" value={labels.includes(label) ? label : ''} disabled={busy || labels.length === 0} onChange={(event) => setLabel(event.target.value)}>
        <option value="" disabled>{labels.length ? '选择历史标签' : '暂无历史标签'}</option>
        {labels.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
      {error && <p role="alert">{error}</p>}
      <div className="label-dialog-actions">
        <button type="button" disabled={busy} onClick={onCancel}>取消</button>
        <button type="submit" disabled={busy || !label.trim()}>加入发酵</button>
      </div>
    </form>
  </dialog>;
}
