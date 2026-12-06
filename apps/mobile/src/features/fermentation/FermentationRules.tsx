import { useState } from 'react';
import type { FermentationRules as Rules } from '../../data/types';

export default function FermentationRules({ showHeading = true, rules, onSave }: { showHeading?: boolean; rules: Rules; onSave: (value: Rules) => Promise<void> }) {
  const [threshold, setThreshold] = useState(rules.threshold);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const save = async (enabled: boolean) => {
    setBusy(true); setStatus('');
    try { await onSave({ enabled, threshold }); setShowDisclosure(false); setStatus(enabled ? '自动发酵已开启' : '自动发酵已关闭'); }
    finally { setBusy(false); }
  };
  return <section className="settings-section fermentation-rules">
    {showHeading && <h3>发酵规则</h3>}
    <p>把主动加入发酵的灵感按相近主题整理，达到门槛后生成一篇可编辑草稿。</p>
    <label htmlFor="fermentation-threshold">触发需要的灵感数量</label>
    <input id="fermentation-threshold" aria-label="发酵触发门槛" type="number" min={2} max={10} value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} />
    <p>当前进度达到 {threshold} 条时开始生成。</p>
    {rules.enabled ? <button type="button" disabled={busy} onClick={() => void save(false)}>关闭自动发酵</button> : <button type="button" disabled={busy} onClick={() => setShowDisclosure(true)}>开启自动发酵</button>}
    {showDisclosure && <div className="disclosure-backdrop"><section className="disclosure-dialog" role="alertdialog" aria-label="自动发酵说明" aria-modal="true">
      <h4>开启自动发酵</h4>
      <p>已加入发酵的灵感会在达到门槛后发送给 AI 服务，组合成一篇保存在本机的可编辑草稿。笔记不会自动发布。你可以随时关闭。</p>
      <div className="settings-actions"><button type="button" disabled={busy} onClick={() => void save(true)}>确认开启</button><button type="button" onClick={() => setShowDisclosure(false)}>暂不开启</button></div>
    </section></div>}
    {status && <p role="status">{status}</p>}
  </section>;
}
