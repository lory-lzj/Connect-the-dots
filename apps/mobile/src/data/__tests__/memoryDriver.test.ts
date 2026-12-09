import { describe, expect, it } from 'vitest';
import { createSqliteDataStore } from '../db';
import { createMemoryDriver } from '../memoryDriver';
import type { SqliteDriver } from '../types';

describe('memoryDriver SQL subset', () => {
  it('creates tables and reports column metadata', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE IF NOT EXISTS ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL, created_at INTEGER NOT NULL)');
    const info = await driver.query('PRAGMA table_info(ideas)');
    expect(info.map((row) => row.name)).toEqual(['id', 'content', 'created_at']);
    await driver.execute('CREATE TABLE IF NOT EXISTS ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL, created_at INTEGER NOT NULL)');
    expect(await driver.query('SELECT * FROM ideas')).toEqual([]);
  });

  it('inserts rows and reads them back with projection and WHERE', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL, created_at INTEGER NOT NULL)');
    await driver.execute('INSERT INTO ideas(id,content,created_at) VALUES(?,?,?)', ['a', 'hello', 1]);
    await driver.execute('INSERT INTO ideas(id,content,created_at) VALUES(?,?,?)', ['b', 'world', 2]);
    expect(await driver.query('SELECT * FROM ideas WHERE id=?', ['a'])).toEqual([{ id: 'a', content: 'hello', created_at: 1 }]);
    expect(await driver.query('SELECT content FROM ideas WHERE id=?', ['b'])).toEqual([{ content: 'world' }]);
  });

  it('honours INSERT OR IGNORE for duplicate primary keys', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
    await driver.execute('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(1, ?)', [100]);
    await driver.execute('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES(1, ?)', [200]);
    expect(await driver.query('SELECT * FROM schema_migrations')).toEqual([{ version: 1, applied_at: 100 }]);
    expect((await driver.query('SELECT changes() AS count'))[0].count).toBe(0);
  });

  it('applies ON CONFLICT DO UPDATE using excluded values', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    const upsert = "INSERT INTO settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at";
    await driver.execute(upsert, ['k', '1', 1]);
    await driver.execute(upsert, ['k', '2', 2]);
    expect(await driver.query('SELECT value_json FROM settings WHERE key=?', ['k'])).toEqual([{ value_json: '2' }]);
  });

  it('updates rows matching AND conditions', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE fermentation_groups (id TEXT PRIMARY KEY, status TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    await driver.execute('INSERT INTO fermentation_groups(id,status,updated_at) VALUES(?,?,?)', ['g1', 'consumed', 1]);
    await driver.execute('INSERT INTO fermentation_groups(id,status,updated_at) VALUES(?,?,?)', ['g2', 'collecting', 1]);
    await driver.execute("UPDATE fermentation_groups SET status='collecting',updated_at=? WHERE id=? AND status='consumed'", [5, 'g1']);
    expect(await driver.query("SELECT * FROM fermentation_groups WHERE id='g1'")).toEqual([{ id: 'g1', status: 'collecting', updated_at: 5 }]);
    expect(await driver.query("SELECT * FROM fermentation_groups WHERE id='g2'")).toEqual([{ id: 'g2', status: 'collecting', updated_at: 1 }]);
  });

  it('deletes rows with and without a WHERE clause', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE topics (id TEXT PRIMARY KEY, title TEXT NOT NULL)');
    await driver.execute('INSERT INTO topics(id,title) VALUES(?,?)', ['t1', 'a']);
    await driver.execute('INSERT INTO topics(id,title) VALUES(?,?)', ['t2', 'b']);
    await driver.execute('DELETE FROM topics WHERE id=?', ['t1']);
    expect((await driver.query('SELECT changes() AS count'))[0].count).toBe(1);
    expect((await driver.query('SELECT * FROM topics')).map((row) => row.id)).toEqual(['t2']);
    await driver.execute('DELETE FROM topics');
    expect((await driver.query('SELECT changes() AS count'))[0].count).toBe(1);
    expect(await driver.query('SELECT * FROM topics')).toEqual([]);
  });

  it('supports ORDER BY including multi-column and rowid ordering', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE plan_entries (id TEXT PRIMARY KEY, weekly_plan_id TEXT NOT NULL, title TEXT NOT NULL)');
    await driver.execute('INSERT INTO plan_entries(id,weekly_plan_id,title) VALUES(?,?,?)', ['e1', 'w2', 'b']);
    await driver.execute('INSERT INTO plan_entries(id,weekly_plan_id,title) VALUES(?,?,?)', ['e2', 'w1', 'a']);
    await driver.execute('INSERT INTO plan_entries(id,weekly_plan_id,title) VALUES(?,?,?)', ['e3', 'w1', 'c']);
    expect((await driver.query('SELECT id FROM plan_entries ORDER BY rowid')).map((row) => row.id)).toEqual(['e1', 'e2', 'e3']);
    expect((await driver.query('SELECT id FROM plan_entries ORDER BY weekly_plan_id,rowid')).map((row) => row.id)).toEqual(['e2', 'e3', 'e1']);
  });

  it('stores NULL literals and null parameters', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE weekly_plans (id TEXT PRIMARY KEY, last_auto_fill_week TEXT)');
    await driver.execute('INSERT INTO weekly_plans(id,last_auto_fill_week) VALUES(?,NULL)', ['p1']);
    await driver.execute('INSERT INTO weekly_plans(id,last_auto_fill_week) VALUES(?,?)', ['p2', null]);
    expect(await driver.query('SELECT * FROM weekly_plans ORDER BY id')).toEqual([
      { id: 'p1', last_auto_fill_week: null },
      { id: 'p2', last_auto_fill_week: null },
    ]);
  });

  it('adds columns via ALTER TABLE', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE fermentation_groups (id TEXT PRIMARY KEY, title TEXT NOT NULL)');
    await driver.execute('INSERT INTO fermentation_groups(id,title) VALUES(?,?)', ['g1', 't']);
    await driver.execute('ALTER TABLE fermentation_groups ADD COLUMN draft_id TEXT');
    expect(await driver.query('PRAGMA table_info(fermentation_groups)')).toMatchObject([
      { name: 'id' }, { name: 'title' }, { name: 'draft_id' },
    ]);
    expect(await driver.query('SELECT * FROM fermentation_groups')).toEqual([{ id: 'g1', title: 't', draft_id: null }]);
  });

  it('commits a successful transaction', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    await driver.transaction(async () => {
      await driver.execute('INSERT INTO ideas(id,content) VALUES(?,?)', ['a', 'kept']);
    });
    expect(await driver.query('SELECT * FROM ideas')).toEqual([{ id: 'a', content: 'kept' }]);
  });

  it('rolls back to the exact pre-transaction state on failure', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    await driver.execute('INSERT INTO ideas(id,content) VALUES(?,?)', ['a', 'before']);
    await expect(driver.transaction(async () => {
      await driver.execute('INSERT INTO ideas(id,content) VALUES(?,?)', ['b', 'transient']);
      await driver.execute("UPDATE ideas SET content='mutated' WHERE id='a'");
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect(await driver.query('SELECT * FROM ideas ORDER BY id')).toEqual([{ id: 'a', content: 'before' }]);
  });

  it('isolates data between driver instances', async () => {
    const first = createMemoryDriver();
    const second = createMemoryDriver();
    await first.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    await first.execute('INSERT INTO ideas(id,content) VALUES(?,?)', ['a', 'only-first']);
    await second.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    expect(await second.query('SELECT * FROM ideas')).toEqual([]);
  });

  it('rejects operations after close', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    await driver.close();
    await expect(driver.query('SELECT * FROM ideas')).rejects.toThrow(/closed/);
    await expect(driver.execute('INSERT INTO ideas(id,content) VALUES(?,?)', ['a', 'x'])).rejects.toThrow(/closed/);
  });

  it('fails loudly for unsupported SQL instead of silently ignoring it', async () => {
    const driver = createMemoryDriver();
    await driver.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    await expect(driver.execute('DROP TABLE ideas')).rejects.toThrow(/unsupported SQL statement type "DROP"/);
    await expect(driver.query('SELECT * FROM ideas LIMIT 1')).rejects.toThrow(/unexpected trailing input/);
    await expect(driver.execute("SELECT * FROM ideas WHERE content LIKE 'x%'")).rejects.toThrow();
  });
});

describe('memoryDriver-backed data store', () => {
  const openStore = async () => {
    const store = createSqliteDataStore(createMemoryDriver());
    await store.migrate();
    return store;
  };

  it('runs migrations and lists the expected tables', async () => {
    const store = await openStore();
    const tables = await store.listTables();
    expect(tables).toEqual(expect.arrayContaining([
      'ideas', 'drafts', 'identity_profile', 'style_samples', 'style_profiles',
      'fermentation_groups', 'topics', 'weekly_plans', 'plan_entries', 'settings', 'schema_migrations',
    ]));
  });

  it('supports ideas CRUD and tags', async () => {
    const store = await openStore();
    const created = await store.ideas.create({ content: 'a thought', tags: ['work'] });
    const updated = await store.ideas.update(created.id, { content: 'a revised thought', tags: ['work', 'life'] });
    expect(updated).toMatchObject({ id: created.id, tags: ['work', 'life'] });
    expect(await store.ideas.get(created.id)).toEqual(updated);
    expect(await store.ideas.delete(created.id)).toBe(true);
    expect(await store.ideas.get(created.id)).toBeNull();
  });

  it('keeps draft source references when an idea is deleted', async () => {
    const store = await openStore();
    const idea = await store.ideas.create({ content: 'source', tags: [] });
    const draft = await store.drafts.create({ title: 'draft', body: 'body', sourceIdeaIds: [idea.id], status: 'draft' });
    await store.ideas.delete(idea.id);
    expect((await store.drafts.get(draft.id))?.sourceIdeaIds).toEqual([idea.id]);
  });

  it('round-trips profile, style samples, and style profiles', async () => {
    const store = await openStore();
    await store.profile.save({ occupation: 'product manager', persona: 'real', topics: ['work'] });
    const sample = await store.styles.addSample({ sourceType: 'text', content: 'my text', url: null, note: 'daily' });
    const style = await store.styles.saveProfile({ name: 'my voice', description: 'short, direct' });
    await store.settings.set('activeStyleProfileId', style.id);
    expect(await store.profile.get()).toMatchObject({ occupation: 'product manager', topics: ['work'] });
    expect(await store.styles.getSample(sample.id)).toMatchObject({ content: 'my text' });
    expect(await store.styles.getProfile(style.id)).toMatchObject({ description: 'short, direct' });
    expect(await store.settings.get('activeStyleProfileId')).toBe(style.id);
    expect(await store.styles.deleteSample(sample.id)).toBe(true);
    expect(await store.styles.deleteProfile(style.id)).toBe(true);
    expect(await store.settings.get('activeStyleProfileId')).toBeNull();
  });

  it('persists fermentation groups, topics, weekly plans, and settings', async () => {
    const store = await openStore();
    const idea = await store.ideas.create({ content: 'material', tags: [] });
    const group = await store.fermentation.createGroup({ title: 'work observations', ideaIds: [idea.id] });
    const topic = await store.topics.save({ title: 'recovery after overtime', angles: ['experience'], sourceIdeaIds: [idea.id] });
    const plan = await store.plans.save({ weekStart: '2026-11-23', goal: 3, autoFillEnabled: false });
    await store.settings.set('fermentationThreshold', 3);

    expect((await store.fermentation.getGroup(group.id))?.ideaIds).toEqual([idea.id]);
    expect(await store.topics.get(topic.id)).toMatchObject({ saved: true, angles: ['experience'] });
    expect(await store.plans.get(plan.id)).toMatchObject({ goal: 3, autoFillEnabled: false });
    expect(await store.settings.get('fermentationThreshold')).toBe(3);
  });

  it('supports fermentation claim, complete, and draft linkage', async () => {
    const store = await openStore();
    const idea = await store.ideas.create({ content: 'idea', tags: [] });
    const group = await store.fermentation.createGroup({ title: 'group', ideaIds: [idea.id] });
    const claimed = await store.fermentation.claimGroup(group.id, Date.now() + 1000);
    expect(claimed).toMatchObject({ id: group.id, status: 'processing' });
    const draft = await store.drafts.create({ title: 'result', body: 'body', sourceIdeaIds: [idea.id], status: 'draft' });
    expect(await store.fermentation.completeGroup(group.id, draft.id)).toBe(true);
    expect((await store.fermentation.getGroup(group.id))?.draftId).toBe(draft.id);
    expect((await store.fermentation.getGroup(group.id))?.status).toBe('consumed');
  });

  it('round-trips a full export and import through separate stores', async () => {
    const source = await openStore();
    const idea = await source.ideas.create({ content: 'exported idea', tags: ['travel'] });
    const draft = await source.drafts.create({ title: 'exported draft', body: 'body', sourceIdeaIds: [idea.id], status: 'draft' });
    await source.profile.save({ occupation: 'writer', persona: 'casual', topics: ['life'] });
    await source.topics.save({ title: 'exported topic', angles: ['angle'], sourceIdeaIds: [idea.id] });
    const plan = await source.plans.save({ weekStart: '2026-11-30', goal: 2, autoFillEnabled: true });
    await source.plans.addEntry(plan.id, draft);
    const snapshot = await source.exportData();

    const target = await openStore();
    await target.replaceAll(() => target.importData(snapshot));

    expect(await target.ideas.get(idea.id)).toMatchObject({ content: 'exported idea', tags: ['travel'] });
    expect(await target.drafts.get(draft.id)).toMatchObject({ sourceIdeaIds: [idea.id] });
    expect(await target.profile.get()).toMatchObject({ occupation: 'writer' });
    expect(await target.topics.get((await target.topics.list())[0].id)).toMatchObject({ title: 'exported topic' });
    expect(await target.plans.get(plan.id)).toMatchObject({ goal: 2, autoFillEnabled: true });
    expect(await target.plans.listEntries(plan.id)).toMatchObject([{ draftId: draft.id }]);
  });

  it('keeps existing records when a replacement transaction fails', async () => {
    const store = await openStore();
    const existing = await store.ideas.create({ content: 'original record', tags: [] });
    await expect(store.replaceAll(async () => {
      await store.ideas.create({ content: 'should not remain', tags: [] });
      throw new Error('restore interrupted');
    })).rejects.toThrow('restore interrupted');
    expect((await store.ideas.list()).map((idea) => idea.content)).toEqual(['original record']);
    expect(await store.ideas.get(existing.id)).not.toBeNull();
  });

  it('does not support persistence across reopen (in-memory only)', async () => {
    const store = await openStore();
    const idea = await store.ideas.create({ content: 'volatile', tags: [] });
    await store.close();
    const reopened = await openStore();
    expect(await reopened.ideas.get(idea.id)).toBeNull();
  });
});

describe('memoryDriver type conformance', () => {
  it('satisfies the SqliteDriver interface used by the data layer', async () => {
    const driver: SqliteDriver = createMemoryDriver();
    await driver.execute('CREATE TABLE ideas (id TEXT PRIMARY KEY, content TEXT NOT NULL)');
    const rows = await driver.query('SELECT * FROM ideas');
    expect(Array.isArray(rows)).toBe(true);
    await driver.transaction(async () => undefined);
    await driver.close();
  });
});
