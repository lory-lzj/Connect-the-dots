import { describe, expect, it, vi } from 'vitest';

const { connection } = vi.hoisted(() => ({
  connection: {
    open: vi.fn(async () => undefined),
    execute: vi.fn(async () => ({ changes: { changes: 0 } })),
    run: vi.fn(async () => ({ changes: { changes: 0 } })),
    query: vi.fn(async () => ({ values: [] })),
    beginTransaction: vi.fn(async () => undefined),
    commitTransaction: vi.fn(async () => undefined),
    rollbackTransaction: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  },
}));

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {},
  SQLiteConnection: class {
    createConnection = vi.fn(async () => connection);
  },
}));

import { getDatabase } from '../db';

describe('native SQLite transaction adapter', () => {
  it('does not start nested plugin transactions inside an app transaction', async () => {
    await getDatabase();

    expect(connection.execute.mock.calls.length).toBeGreaterThan(0);
    expect(connection.run.mock.calls.length).toBeGreaterThan(0);
    expect((connection.execute.mock.calls as unknown[][]).every(([, transaction]) => transaction === false)).toBe(true);
    expect((connection.run.mock.calls as unknown[][]).every(([, , transaction]) => transaction === false)).toBe(true);
  });
});
