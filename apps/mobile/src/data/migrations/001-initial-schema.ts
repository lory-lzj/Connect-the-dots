import type { SqliteDriver } from '../types';
import { migrateFermentationDraftLink } from './002-fermentation-draft-link';

export const initialSchema = [
  `CREATE TABLE IF NOT EXISTS ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL, tags_json TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, source_idea_ids_json TEXT NOT NULL, source_fermentation_id TEXT, source_topic_id TEXT, source_plan_id TEXT, style_profile_id TEXT, identity_snapshot_json TEXT, status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS identity_profile (id TEXT PRIMARY KEY, occupation TEXT NOT NULL, persona TEXT NOT NULL, topics_json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS style_samples (id TEXT PRIMARY KEY, source_type TEXT NOT NULL, content TEXT NOT NULL, url TEXT, note TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS style_profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS fermentation_groups (id TEXT PRIMARY KEY, title TEXT NOT NULL, idea_ids_json TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS topics (id TEXT PRIMARY KEY, title TEXT NOT NULL, angles_json TEXT NOT NULL, source_idea_ids_json TEXT NOT NULL, saved INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS weekly_plans (id TEXT PRIMARY KEY, week_start TEXT NOT NULL, goal INTEGER NOT NULL, auto_fill_enabled INTEGER NOT NULL, last_auto_fill_week TEXT)`,
  `CREATE TABLE IF NOT EXISTS plan_entries (id TEXT PRIMARY KEY, weekly_plan_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL, draft_id TEXT, published_at INTEGER, FOREIGN KEY(weekly_plan_id) REFERENCES weekly_plans(id))`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)`,
];

export async function migrateInitialSchema(driver: SqliteDriver): Promise<void> {
  await driver.transaction(async () => {
    for (const statement of initialSchema) await driver.execute(statement);
    await driver.execute('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(1, ?)', [Date.now()]);
  });
  await migrateFermentationDraftLink(driver);
}
