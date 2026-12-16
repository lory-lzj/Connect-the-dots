import type { getDatabase } from '../db';
import { backupFileSchema, localDataSnapshotSchema, type BackupFile } from './backupSchema';
import { LocalizedError } from '../../i18n/errors';

type Store = Awaited<ReturnType<typeof getDatabase>>;
const maxBackupBytes = 20 * 1024 * 1024;

export async function exportBackup(store: Store, now = new Date()): Promise<string> {
  const data = localDataSnapshotSchema.parse(await store.exportData());
  const backup: BackupFile = { format: 'connect-your-dots-backup', version: 1, exportedAt: now.toISOString(), data };
  return JSON.stringify(backup, null, 2);
}

export function parseBackup(text: string): BackupFile {
  if (new TextEncoder().encode(text).byteLength > maxBackupBytes) throw new LocalizedError('backup.tooLarge');
  let candidate: unknown;
  try { candidate = JSON.parse(text); }
  catch { throw new LocalizedError('backup.invalidJson'); }
  const result = backupFileSchema.safeParse(candidate);
  if (!result.success) throw new LocalizedError('backup.invalidVersion');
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
