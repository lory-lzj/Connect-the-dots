import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSqliteDataStore, type SqliteDriver } from '../data/db';

export async function createTestStore() {
  const folder = await mkdtemp(join(tmpdir(), 'connect-dots-test-'));
  const connection = new DatabaseSync(join(folder, 'data.sqlite'));
  const driver: SqliteDriver = {
    execute: async (sql, values = []) => { connection.prepare(sql).run(...values as never[]); },
    query: async (sql, values = []) => connection.prepare(sql).all(...values as never[]) as Record<string, unknown>[],
    transaction: async (operation) => { connection.exec('BEGIN'); try { const value = await operation(); connection.exec('COMMIT'); return value; } catch (error) { connection.exec('ROLLBACK'); throw error; } },
    close: async () => connection.close(),
  };
  const store = createSqliteDataStore(driver);
  await store.migrate();
  return {
    store,
    async close() { await store.close(); await rm(folder, { recursive: true, force: true }); },
  };
}
