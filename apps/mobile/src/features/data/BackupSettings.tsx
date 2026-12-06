import { useRef, useState } from 'react';
import { getBackupPreview, type BackupPreview } from '../../data/backup/exportBackup';

function previewDescription(preview: BackupPreview): string {
  return `灵感 ${preview.ideas} 条，草稿 ${preview.drafts} 篇，风格样本 ${preview.styleSamples} 条，主题 ${preview.topics} 个，发酵组 ${preview.fermentationGroups} 个，每周计划 ${preview.weeklyPlans} 个。`;
}

export default function BackupSettings({ onExport, onImport }: { onExport: () => Promise<void>; onImport: (text: string) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const chooseFile = async (file?: File) => {
    setError(''); setStatus(''); setPreview(null); setPendingText(null);
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      setPreview(getBackupPreview(text)); setPendingText(text);
    } catch (caught) { setError(caught instanceof Error ? caught.message : '无法读取备份文件。'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const confirmRestore = async () => {
    if (!pendingText) return;
    setBusy(true); setError('');
    try { await onImport(pendingText); setPendingText(null); setPreview(null); setStatus('备份已恢复到本机。'); }
    catch (caught) { setError(caught instanceof Error ? caught.message : '恢复失败，当前数据仍已保留。'); }
    finally { setBusy(false); }
  };
  return <section className="settings-section backup-settings">
    <h3>本机数据备份</h3>
    <p>导出文件可保存到设备或转发给自己。恢复会完整替换本机业务数据；备份只包含本地业务数据。</p>
    <div className="settings-actions">
      <button type="button" disabled={busy} onClick={() => { setBusy(true); setError(''); void onExport().then(() => setStatus('备份文件已准备好。')).catch((caught) => setError(caught instanceof Error ? caught.message : '导出失败，请重试。')).finally(() => setBusy(false)); }}>导出备份</button>
      <button type="button" disabled={busy} onClick={() => input.current?.click()}>选择备份恢复</button>
      <input ref={input} aria-label="选择 JSON 备份文件" type="file" accept=".json,application/json" hidden onChange={(event) => void chooseFile(event.target.files?.[0])} />
    </div>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {preview && pendingText && <div className="disclosure-backdrop"><section className="disclosure-dialog" role="alertdialog" aria-label="确认替换本机数据" aria-modal="true">
      <h4>恢复将完整替换当前数据</h4><p>{previewDescription(preview)}</p><p>这会替换此设备中的灵感、草稿、设置和计划。建议先导出当前备份；此操作无法自动撤销。</p>
      <div className="settings-actions"><button type="button" disabled={busy} onClick={() => void confirmRestore()}>确认替换并恢复</button><button type="button" disabled={busy} onClick={() => { setPendingText(null); setPreview(null); }}>取消恢复</button></div>
    </section></div>}
  </section>;
}
