import type { getDatabase } from '../db';
import { backupFileSchema, localDataSnapshotSchema, type BackupFile } from './backupSchema';

type Store = Awaited<ReturnType<typeof getDatabase>>;
const maxBackupBytes = 20 * 1024 * 1024;

export async function exportBackup(store: Store, now = new Date()): Promise<string> {
  const data = localDataSnapshotSchema.parse(await store.exportData());
  const backup: BackupFile = { format: 'connect-your-dots-backup', version: 1, exportedAt: now.toISOString(), data };
  return JSON.stringify(backup, null, 2);
}

export function parseBackup(text: string): BackupFile {
  if (new TextEncoder().encode(text).byteLength > maxBackupBytes) throw new Error('备份文件超过 20 MB，无法导入。');
  let candidate: unknown;
  try { candidate = JSON.parse(text); }
  catch { throw new Error('备份文件不是有效的 JSON。'); }
  const result = backupFileSchema.safeParse(candidate);
  if (!result.success) throw new Error('备份文件版本或内容无效，现有数据未更改。');
  return result.data;
}

export type BackupPreview = { ideas: number; drafts: number; styleSamples: number; styleProfiles: number; fermentationGroups: number; topics: number; weeklyPlans: number; planEntries: number };
export function getBackupPreview(text: string): BackupPreview {
  const { data } = parseBackup(text);
  return {
    ideas: data.ideas.length, drafts: data.drafts.length, styleSamples: data.styleSamples.length, styleProfiles: data.styleProfiles.length,
    fermentationGroups: data.fermentationGroups.length, topics: data.topics.length, weeklyPlans: data.weeklyPlans.length, planEntries: data.planEntries.length,
  };
}

export async function restoreBackup(store: Store, text: string): Promise<BackupPreview> {
  const backup = parseBackup(text);
  const preview = getBackupPreview(text);
  await store.replaceAll(() => store.importData(backup.data));
  return preview;
}
