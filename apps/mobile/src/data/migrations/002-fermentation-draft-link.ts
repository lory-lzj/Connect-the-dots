import type { SqliteDriver } from '../types';

export async function migrateFermentationDraftLink(driver: SqliteDriver): Promise<void> {
  const applied = await driver.query('SELECT version FROM schema_migrations WHERE version=2');
  if (applied.length > 0) return;
  await driver.transaction(async () => {
    const columns = await driver.query('PRAGMA table_info(fermentation_groups)');
    if (!columns.some((column) => column.name === 'draft_id')) await driver.execute('ALTER TABLE fermentation_groups ADD COLUMN draft_id TEXT');
    await driver.execute('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(2, ?)', [Date.now()]);
  });
}
