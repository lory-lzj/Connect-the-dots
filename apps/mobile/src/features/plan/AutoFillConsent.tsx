import { useState } from 'react';

export default function AutoFillConsent({ enabled, busy = false, onChange }: { enabled: boolean; busy?: boolean; onChange: (value: boolean) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const toggle = async (value: boolean) => {
    setSaving(true);
    try { await onChange(value); setOpen(false); }
    finally { setSaving(false); }
  };
  return <section className="autofill-consent">
    <h4>每周自动补稿</h4>
    <p>仅在每周最后一天打开应用时检查。目标未完成且有历史素材时，最多生成一篇可编辑草稿，不会自动发布。</p>
    {enabled ? <button type="button" disabled={busy || saving} onClick={() => void toggle(false)}>关闭自动补稿</button> : <button type="button" disabled={busy || saving} onClick={() => setOpen(true)}>开启自动补稿</button>}
    {open && <div className="disclosure-backdrop"><section className="disclosure-dialog" role="alertdialog" aria-label="每周自动补稿说明" aria-modal="true">
      <h4>开启每周自动补稿</h4>
      <p>每周最后一天打开应用时，如果本周目标还有空缺，应用会把你记录过的历史灵感（或已有草稿）发送给 AI 服务，生成最多一篇保存在本机的可编辑草稿。不会自动发布，你可随时关闭。</p>
      <div className="settings-actions"><button type="button" disabled={saving} onClick={() => void toggle(true)}>确认开启</button><button type="button" onClick={() => setOpen(false)}>暂不开启</button></div>
    </section></div>}
  </section>;
}
