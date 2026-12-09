import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { migrateInitialSchema } from './migrations/001-initial-schema';
import { createMemoryDriver } from './memoryDriver';
import type {
  Draft, DraftInput, FermentationGroup, IdentityProfile, Idea, LocalDataSnapshot, PlanEntry, SqliteDriver,
  StyleProfile, StyleSample, Topic, WeeklyPlan,
} from './types';
export type { SqliteDriver } from './types';

const json = (value: unknown) => JSON.stringify(value);
const parse = <T>(value: unknown, fallback: T): T => {
  if (typeof value !== 'string') return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
};
const id = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const now = () => Date.now();

function mapIdea(row: Record<string, unknown>): Idea {
  return { id: String(row.id), content: String(row.content), tags: parse(row.tags_json, []), createdAt: Number(row.created_at), updatedAt: Number(row.updated_at) };
}
function mapDraft(row: Record<string, unknown>): Draft {
  return {
    id: String(row.id), title: String(row.title), body: String(row.body), sourceIdeaIds: parse(row.source_idea_ids_json, []),
    sourceFermentationId: row.source_fermentation_id == null ? null : String(row.source_fermentation_id),
    sourceTopicId: row.source_topic_id == null ? null : String(row.source_topic_id), sourcePlanId: row.source_plan_id == null ? null : String(row.source_plan_id),
    styleProfileId: row.style_profile_id == null ? null : String(row.style_profile_id),
    identitySnapshot: parse(row.identity_snapshot_json, null), status: String(row.status) as Draft['status'],
    createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
  };
}
function mapFermentationGroup(row: Record<string, unknown>): FermentationGroup {
  return {
    id: String(row.id), title: String(row.title), ideaIds: parse(row.idea_ids_json, []),
    status: String(row.status) as FermentationGroup['status'], draftId: row.draft_id == null ? null : String(row.draft_id),
    createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
  };
}

export function createSqliteDataStore(driver: SqliteDriver) {
  let transactionQueue = Promise.resolve();
  const transaction = <T>(operation: () => Promise<T>): Promise<T> => {
    const current = transactionQueue.then(() => driver.transaction(operation));
    transactionQueue = current.then(() => undefined, () => undefined);
    return current;
  };
  const queryOne = async (sql: string, values: unknown[] = []) => (await driver.query(sql, values))[0] ?? null;
  const ideas = {
    create: async ({ content, tags = [] }: { content: string; tags?: string[] }): Promise<Idea> => {
      const timestamp = now(); const record = { id: id(), content: content.trim(), tags, createdAt: timestamp, updatedAt: timestamp };
      await driver.execute('INSERT INTO ideas(id,content,tags_json,created_at,updated_at) VALUES(?,?,?,?,?)', [record.id, record.content, json(tags), timestamp, timestamp]);
      return record;
    },
    get: async (recordId: string) => { const row = await queryOne('SELECT * FROM ideas WHERE id=?', [recordId]); return row ? mapIdea(row) : null; },
    list: async () => (await driver.query('SELECT * FROM ideas ORDER BY created_at DESC')).map(mapIdea),
    update: async (recordId: string, changes: Partial<Pick<Idea, 'content' | 'tags'>>) => {
      const current = await ideas.get(recordId); if (!current) throw new Error('Idea not found');
      const updated = { ...current, ...changes, content: changes.content?.trim() ?? current.content, updatedAt: now() };
      await driver.execute('UPDATE ideas SET content=?,tags_json=?,updated_at=? WHERE id=?', [updated.content, json(updated.tags), updated.updatedAt, recordId]); return updated;
    },
    delete: async (recordId: string) => { await driver.execute('DELETE FROM ideas WHERE id=?', [recordId]); return (await queryOne('SELECT changes() AS count'))?.count === 1; },
  };
  const drafts = {
    create: async (input: DraftInput): Promise<Draft> => {
      const timestamp = now(); const record: Draft = { ...input, sourceFermentationId: input.sourceFermentationId ?? null, sourceTopicId: input.sourceTopicId ?? null, sourcePlanId: input.sourcePlanId ?? null, styleProfileId: input.styleProfileId ?? null, identitySnapshot: input.identitySnapshot ?? null, id: id(), createdAt: timestamp, updatedAt: timestamp };
      await driver.execute('INSERT INTO drafts(id,title,body,source_idea_ids_json,source_fermentation_id,source_topic_id,source_plan_id,style_profile_id,identity_snapshot_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', [record.id, record.title, record.body, json(record.sourceIdeaIds), record.sourceFermentationId, record.sourceTopicId, record.sourcePlanId, record.styleProfileId, record.identitySnapshot == null ? null : json(record.identitySnapshot), record.status, timestamp, timestamp]); return record;
    },
    get: async (recordId: string) => { const row = await queryOne('SELECT * FROM drafts WHERE id=?', [recordId]); return row ? mapDraft(row) : null; },
    list: async () => (await driver.query('SELECT * FROM drafts ORDER BY created_at DESC')).map(mapDraft),
    update: async (recordId: string, changes: Partial<Pick<Draft, 'title' | 'body' | 'status' | 'styleProfileId' | 'identitySnapshot'>>) => {
      const current = await drafts.get(recordId); if (!current) throw new Error('Draft not found'); const updated = { ...current, ...changes, updatedAt: now() };
      await driver.execute('UPDATE drafts SET title=?,body=?,status=?,style_profile_id=?,identity_snapshot_json=?,updated_at=? WHERE id=?', [updated.title, updated.body, updated.status, updated.styleProfileId, updated.identitySnapshot == null ? null : json(updated.identitySnapshot), updated.updatedAt, recordId]); return updated;
    },
  };
  const profile = {
    get: async (): Promise<IdentityProfile> => { const row = await queryOne("SELECT * FROM identity_profile WHERE id='default'"); return row ? { occupation: String(row.occupation), persona: String(row.persona), topics: parse(row.topics_json, []) } : { occupation: '', persona: '', topics: [] }; },
    save: async (value: IdentityProfile) => { await driver.execute("INSERT INTO identity_profile(id,occupation,persona,topics_json) VALUES('default',?,?,?) ON CONFLICT(id) DO UPDATE SET occupation=excluded.occupation,persona=excluded.persona,topics_json=excluded.topics_json", [value.occupation, value.persona, json(value.topics)]); },
  };
  const styles = {
    addSample: async (input: Omit<StyleSample, 'id' | 'createdAt'>) => { const record = { ...input, id: id(), createdAt: now() }; await driver.execute('INSERT INTO style_samples(id,source_type,content,url,note,created_at) VALUES(?,?,?,?,?,?)', [record.id, record.sourceType, record.content, record.url, record.note, record.createdAt]); return record; },
    getSample: async (recordId: string) => { const row = await queryOne('SELECT * FROM style_samples WHERE id=?', [recordId]); return row ? { id: String(row.id), sourceType: String(row.source_type) as StyleSample['sourceType'], content: String(row.content), url: row.url == null ? null : String(row.url), note: String(row.note), createdAt: Number(row.created_at) } : null; },
    listSamples: async () => (await driver.query('SELECT * FROM style_samples ORDER BY created_at DESC')).map((row) => ({ id: String(row.id), sourceType: String(row.source_type) as StyleSample['sourceType'], content: String(row.content), url: row.url == null ? null : String(row.url), note: String(row.note), createdAt: Number(row.created_at) })),
    updateSample: async (recordId: string, changes: Partial<Pick<StyleSample, 'content' | 'url' | 'note'>>) => { const current = await styles.getSample(recordId); if (!current) throw new Error('Style sample not found'); const updated = { ...current, ...changes }; await driver.execute('UPDATE style_samples SET content=?,url=?,note=? WHERE id=?', [updated.content, updated.url, updated.note, recordId]); return updated; },
    deleteSample: async (recordId: string) => { await driver.execute('DELETE FROM style_samples WHERE id=?', [recordId]); return (await queryOne('SELECT changes() AS count'))?.count === 1; },
    saveProfile: async (input: Pick<StyleProfile, 'name' | 'description'>) => { const timestamp = now(); const record = { ...input, id: id(), createdAt: timestamp, updatedAt: timestamp }; await driver.execute('INSERT INTO style_profiles(id,name,description,created_at,updated_at) VALUES(?,?,?,?,?)', [record.id, record.name, record.description, timestamp, timestamp]); return record; },
    saveProfileAndActivate: async (input: Pick<StyleProfile, 'name' | 'description'>): Promise<StyleProfile> => transaction(async () => {
      const saved = await styles.saveProfile(input);
      await settings.set('activeStyleProfileId', saved.id);
      return saved;
    }),
    getProfile: async (recordId: string) => { const row = await queryOne('SELECT * FROM style_profiles WHERE id=?', [recordId]); return row ? { id: String(row.id), name: String(row.name), description: String(row.description), createdAt: Number(row.created_at), updatedAt: Number(row.updated_at) } : null; },
    listProfiles: async () => (await driver.query('SELECT * FROM style_profiles ORDER BY created_at DESC')).map((row) => ({ id: String(row.id), name: String(row.name), description: String(row.description), createdAt: Number(row.created_at), updatedAt: Number(row.updated_at) })),
    updateProfile: async (recordId: string, changes: Partial<Pick<StyleProfile, 'name' | 'description'>>) => { const current = await styles.getProfile(recordId); if (!current) throw new Error('Style profile not found'); const updated = { ...current, ...changes, updatedAt: now() }; await driver.execute('UPDATE style_profiles SET name=?,description=?,updated_at=? WHERE id=?', [updated.name, updated.description, updated.updatedAt, recordId]); return updated; },
    deleteProfile: async (recordId: string) => { await driver.execute('DELETE FROM style_profiles WHERE id=?', [recordId]); if (await settings.get('activeStyleProfileId') === recordId) await settings.set('activeStyleProfileId', null); return (await queryOne('SELECT changes() AS count'))?.count === 1; },
  };
  const fermentation = {
    reopenGroup: async (groupId: string) => driver.execute("UPDATE fermentation_groups SET status='collecting',updated_at=? WHERE id=? AND status='consumed'", [now(), groupId]),
    restoreCompletedGroup: async (groupId: string, draftId: string) => driver.execute("UPDATE fermentation_groups SET status='consumed',draft_id=?,updated_at=? WHERE id=? AND status='collecting'", [draftId, now(), groupId]),
    createGroup: async (input: Pick<FermentationGroup, 'title' | 'ideaIds'>) => { const timestamp = now(); const record: FermentationGroup = { ...input, id: id(), status: 'collecting', draftId: null, createdAt: timestamp, updatedAt: timestamp }; await driver.execute('INSERT INTO fermentation_groups(id,title,idea_ids_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?)', [record.id, record.title, json(record.ideaIds), record.status, timestamp, timestamp]); return record; },
    getGroup: async (recordId: string) => { const row = await queryOne('SELECT * FROM fermentation_groups WHERE id=?', [recordId]); return row ? mapFermentationGroup(row) : null; },
    listGroups: async () => (await driver.query('SELECT * FROM fermentation_groups ORDER BY created_at DESC')).map(mapFermentationGroup),
    addIdea: async (groupId: string, ideaId: string) => {
      const group = await fermentation.getGroup(groupId); if (!group || group.status !== 'collecting') throw new Error('Fermentation group is not collecting');
      if (group.ideaIds.includes(ideaId)) return group;
      const ideaIds = [...group.ideaIds, ideaId]; const updatedAt = now();
      await driver.execute('UPDATE fermentation_groups SET idea_ids_json=?,updated_at=? WHERE id=? AND status=\'collecting\'', [json(ideaIds), updatedAt, groupId]);
      return { ...group, ideaIds, updatedAt };
    },
    removeIdea: async (groupId: string, ideaId: string) => {
      const group = await fermentation.getGroup(groupId); if (!group || group.status !== 'collecting') return group;
      const ideaIds = group.ideaIds.filter((value) => value !== ideaId); const updatedAt = now();
      await driver.execute('UPDATE fermentation_groups SET idea_ids_json=?,updated_at=? WHERE id=? AND status=\'collecting\'', [json(ideaIds), updatedAt, groupId]);
      return { ...group, ideaIds, updatedAt };
    },
    deleteGroup: async (groupId: string) => { await driver.execute('DELETE FROM fermentation_groups WHERE id=? AND status=\'collecting\'', [groupId]); return (await queryOne('SELECT changes() AS count'))?.count === 1; },
    claimGroup: async (groupId: string, staleBefore: number) => transaction(async () => {
      const group = await fermentation.getGroup(groupId); if (!group || group.status === 'consumed') return false;
      if (group.status === 'processing' && group.updatedAt >= staleBefore) return false;
      const claimTime = Math.max(now(), group.updatedAt + 1);
      await driver.execute("UPDATE fermentation_groups SET status='processing',updated_at=? WHERE id=?", [claimTime, groupId]);
      return { ...group, status: 'processing' as const, updatedAt: claimTime };
    }),
    releaseGroup: async (groupId: string, claimTime?: number) => driver.execute(`UPDATE fermentation_groups SET status='collecting',updated_at=? WHERE id=? AND status='processing'${claimTime === undefined ? '' : ' AND updated_at=?'}`, [now(), groupId, ...(claimTime === undefined ? [] : [claimTime])]),
    completeGroup: async (groupId: string, draftId: string, claimTime?: number) => { await driver.execute(`UPDATE fermentation_groups SET status='consumed',draft_id=?,updated_at=? WHERE id=? AND status='processing'${claimTime === undefined ? '' : ' AND updated_at=?'}`, [draftId, now(), groupId, ...(claimTime === undefined ? [] : [claimTime])]); return Number((await queryOne('SELECT changes() AS count'))?.count) === 1; },
  };
  const topics = {
    save: async (input: Pick<Topic, 'title' | 'angles' | 'sourceIdeaIds'> & { saved?: boolean }) => { const record: Topic = { ...input, id: id(), saved: input.saved ?? true, createdAt: now() }; await driver.execute('INSERT INTO topics(id,title,angles_json,source_idea_ids_json,saved,created_at) VALUES(?,?,?,?,?,?)', [record.id, record.title, json(record.angles), json(record.sourceIdeaIds), record.saved ? 1 : 0, record.createdAt]); return record; },
    get: async (recordId: string) => { const row = await queryOne('SELECT * FROM topics WHERE id=?', [recordId]); return row ? { id: String(row.id), title: String(row.title), angles: parse(row.angles_json, []), sourceIdeaIds: parse(row.source_idea_ids_json, []), saved: Number(row.saved) === 1, createdAt: Number(row.created_at) } : null; },
    list: async () => (await driver.query('SELECT * FROM topics ORDER BY created_at DESC')).map((row) => ({ id: String(row.id), title: String(row.title), angles: parse(row.angles_json, []), sourceIdeaIds: parse(row.source_idea_ids_json, []), saved: Number(row.saved) === 1, createdAt: Number(row.created_at) })),
    delete: async (recordId: string) => { await driver.execute('DELETE FROM topics WHERE id=?', [recordId]); return Number((await queryOne('SELECT changes() AS count'))?.count) === 1; },
  };
  const plans = {
    save: async (input: Pick<WeeklyPlan, 'weekStart' | 'goal' | 'autoFillEnabled'>) => {
      const current = await plans.getByWeek(input.weekStart);
      if (current) { await driver.execute('UPDATE weekly_plans SET goal=?,auto_fill_enabled=? WHERE id=?', [input.goal, input.autoFillEnabled ? 1 : 0, current.id]); return { ...current, ...input }; }
      const record: WeeklyPlan = { ...input, id: id(), lastAutoFillWeek: null }; await driver.execute('INSERT INTO weekly_plans(id,week_start,goal,auto_fill_enabled,last_auto_fill_week) VALUES(?,?,?,?,NULL)', [record.id, record.weekStart, record.goal, record.autoFillEnabled ? 1 : 0]); return record;
    },
    get: async (recordId: string) => { const row = await queryOne('SELECT * FROM weekly_plans WHERE id=?', [recordId]); return row ? { id: String(row.id), weekStart: String(row.week_start), goal: Number(row.goal), autoFillEnabled: Number(row.auto_fill_enabled) === 1, lastAutoFillWeek: row.last_auto_fill_week == null ? null : String(row.last_auto_fill_week) } : null; },
    getByWeek: async (weekStart: string) => { const row = await queryOne('SELECT * FROM weekly_plans WHERE week_start=?', [weekStart]); return row ? { id: String(row.id), weekStart: String(row.week_start), goal: Number(row.goal), autoFillEnabled: Number(row.auto_fill_enabled) === 1, lastAutoFillWeek: row.last_auto_fill_week == null ? null : String(row.last_auto_fill_week) } : null; },
    listEntries: async (planId: string): Promise<PlanEntry[]> => (await driver.query('SELECT * FROM plan_entries WHERE weekly_plan_id=? ORDER BY rowid', [planId])).map((row) => ({ id: String(row.id), weeklyPlanId: String(row.weekly_plan_id), title: String(row.title), status: String(row.status) as PlanEntry['status'], draftId: row.draft_id == null ? null : String(row.draft_id), publishedAt: row.published_at == null ? null : Number(row.published_at) })),
    listAll: async (): Promise<WeeklyPlan[]> => (await driver.query('SELECT * FROM weekly_plans ORDER BY week_start')).map((row) => ({ id: String(row.id), weekStart: String(row.week_start), goal: Number(row.goal), autoFillEnabled: Number(row.auto_fill_enabled) === 1, lastAutoFillWeek: row.last_auto_fill_week == null ? null : String(row.last_auto_fill_week) })),
    listAllEntries: async (): Promise<PlanEntry[]> => (await driver.query('SELECT * FROM plan_entries ORDER BY weekly_plan_id,rowid')).map((row) => ({ id: String(row.id), weeklyPlanId: String(row.weekly_plan_id), title: String(row.title), status: String(row.status) as PlanEntry['status'], draftId: row.draft_id == null ? null : String(row.draft_id), publishedAt: row.published_at == null ? null : Number(row.published_at) })),
    getEntry: async (entryId: string): Promise<PlanEntry | null> => { const row = await queryOne('SELECT * FROM plan_entries WHERE id=?', [entryId]); return row ? { id: String(row.id), weeklyPlanId: String(row.weekly_plan_id), title: String(row.title), status: String(row.status) as PlanEntry['status'], draftId: row.draft_id == null ? null : String(row.draft_id), publishedAt: row.published_at == null ? null : Number(row.published_at) } : null; },
    addEntry: async (planId: string, draft: Draft): Promise<PlanEntry> => { const record: PlanEntry = { id: id(), weeklyPlanId: planId, title: draft.title, status: draft.status === 'published' ? 'published' : 'draft', draftId: draft.id, publishedAt: draft.status === 'published' ? now() : null }; await driver.execute('INSERT INTO plan_entries(id,weekly_plan_id,title,status,draft_id,published_at) VALUES(?,?,?,?,?,?)', [record.id, record.weeklyPlanId, record.title, record.status, record.draftId, record.publishedAt]); return record; },
    setEntryStatus: async (entryId: string, status: PlanEntry['status']): Promise<PlanEntry | null> => { const entry = await plans.getEntry(entryId); if (!entry) return null; const publishedAt = status === 'published' ? entry.publishedAt ?? now() : null; await driver.execute('UPDATE plan_entries SET status=?,published_at=? WHERE id=?', [status, publishedAt, entryId]); if (entry.draftId) await drafts.update(entry.draftId, { status }); return { ...entry, status, publishedAt }; },
    claimAutoFill: async (planId: string, weekStart: string, timestamp = now()): Promise<boolean> => transaction(async () => {
      const plan = await plans.get(planId); if (!plan || plan.lastAutoFillWeek === weekStart) return false;
      const key = `weeklyAutoFillClaim:${planId}`;
      const claim = await settings.get<{ weekStart: string; claimedAt: number }>(key);
      if (claim?.weekStart === weekStart && claim.claimedAt >= timestamp - 15 * 60 * 1000) return false;
      await settings.set(key, { weekStart, claimedAt: timestamp }); return true;
    }),
    completeAutoFill: async (planId: string, weekStart: string): Promise<boolean> => {
      const key = `weeklyAutoFillClaim:${planId}`;
      const claim = await settings.get<{ weekStart: string; claimedAt: number }>(key);
      if (claim?.weekStart !== weekStart) return false;
      await driver.execute('UPDATE weekly_plans SET last_auto_fill_week=? WHERE id=?', [weekStart, planId]);
      await settings.set(key, null); return true;
    },
    releaseAutoFill: async (planId: string, weekStart: string) => {
      const key = `weeklyAutoFillClaim:${planId}`;
      const claim = await settings.get<{ weekStart: string; claimedAt: number }>(key);
      if (claim?.weekStart === weekStart) await settings.set(key, null);
    },
  };
  const settings = {
    set: async (key: string, value: unknown) => driver.execute('INSERT INTO settings(key,value_json,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at', [key, json(value), now()]),
    get: async <T>(key: string): Promise<T | null> => { const row = await queryOne('SELECT value_json FROM settings WHERE key=?', [key]); return row ? parse<T | null>(row.value_json, null) : null; },
  };
  return {
    ideas, drafts, profile, styles, fermentation, topics, plans, settings,
    migrate: () => migrateInitialSchema(driver), close: () => driver.close(),
    listTables: async () => (await driver.query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")).map((row) => String(row.name)),
    transaction,
    replaceAll: <T>(operation: () => Promise<T>) => transaction(async () => {
      for (const table of ['plan_entries', 'drafts', 'ideas', 'identity_profile', 'style_samples', 'style_profiles', 'fermentation_groups', 'topics', 'weekly_plans', 'settings']) {
        await driver.execute(`DELETE FROM ${table}`);
      }
      return operation();
    }),
    exportData: async (): Promise<LocalDataSnapshot> => ({
      ideas: await ideas.list(), drafts: await drafts.list(), identity: await profile.get(),
      styleSamples: await styles.listSamples(), styleProfiles: await styles.listProfiles(),
      activeStyleProfileId: await settings.get<string>('activeStyleProfileId'), fermentationGroups: await fermentation.listGroups(),
      topics: await topics.list(), weeklyPlans: await plans.listAll(), planEntries: await plans.listAllEntries(),
      settings: {
        fermentationAutoEnabled: (await settings.get<boolean>('fermentationAutoEnabled')) === true,
        fermentationThreshold: (await settings.get<number>('fermentationThreshold')) ?? 3,
        fermentationLabels: (await settings.get<string[]>('fermentationLabels')) ?? [],
      },
    }),
    importData: async (data: LocalDataSnapshot): Promise<void> => {
      for (const idea of data.ideas) await driver.execute('INSERT INTO ideas(id,content,tags_json,created_at,updated_at) VALUES(?,?,?,?,?)', [idea.id, idea.content, json(idea.tags), idea.createdAt, idea.updatedAt]);
      for (const draft of data.drafts) await driver.execute('INSERT INTO drafts(id,title,body,source_idea_ids_json,source_fermentation_id,source_topic_id,source_plan_id,style_profile_id,identity_snapshot_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', [draft.id, draft.title, draft.body, json(draft.sourceIdeaIds), draft.sourceFermentationId, draft.sourceTopicId, draft.sourcePlanId, draft.styleProfileId, draft.identitySnapshot == null ? null : json(draft.identitySnapshot), draft.status, draft.createdAt, draft.updatedAt]);
      await driver.execute("INSERT INTO identity_profile(id,occupation,persona,topics_json) VALUES('default',?,?,?)", [data.identity.occupation, data.identity.persona, json(data.identity.topics)]);
      for (const sample of data.styleSamples) await driver.execute('INSERT INTO style_samples(id,source_type,content,url,note,created_at) VALUES(?,?,?,?,?,?)', [sample.id, sample.sourceType, sample.content, sample.url, sample.note, sample.createdAt]);
      for (const style of data.styleProfiles) await driver.execute('INSERT INTO style_profiles(id,name,description,created_at,updated_at) VALUES(?,?,?,?,?)', [style.id, style.name, style.description, style.createdAt, style.updatedAt]);
      for (const group of data.fermentationGroups) await driver.execute('INSERT INTO fermentation_groups(id,title,idea_ids_json,status,created_at,updated_at,draft_id) VALUES(?,?,?,?,?,?,?)', [group.id, group.title, json(group.ideaIds), group.status, group.createdAt, group.updatedAt, group.draftId]);
      for (const topic of data.topics) await driver.execute('INSERT INTO topics(id,title,angles_json,source_idea_ids_json,saved,created_at) VALUES(?,?,?,?,?,?)', [topic.id, topic.title, json(topic.angles), json(topic.sourceIdeaIds), topic.saved ? 1 : 0, topic.createdAt]);
      for (const plan of data.weeklyPlans) await driver.execute('INSERT INTO weekly_plans(id,week_start,goal,auto_fill_enabled,last_auto_fill_week) VALUES(?,?,?,?,?)', [plan.id, plan.weekStart, plan.goal, plan.autoFillEnabled ? 1 : 0, plan.lastAutoFillWeek]);
      for (const entry of data.planEntries) await driver.execute('INSERT INTO plan_entries(id,weekly_plan_id,title,status,draft_id,published_at) VALUES(?,?,?,?,?,?)', [entry.id, entry.weeklyPlanId, entry.title, entry.status, entry.draftId, entry.publishedAt]);
      await settings.set('activeStyleProfileId', data.activeStyleProfileId);
      await settings.set('fermentationAutoEnabled', data.settings.fermentationAutoEnabled);
      await settings.set('fermentationThreshold', data.settings.fermentationThreshold);
      await settings.set('fermentationLabels', data.settings.fermentationLabels ?? []);
    },
  };
}

let connectionPromise: Promise<ReturnType<typeof createSqliteDataStore>> | undefined;
export function getDatabase() {
  if (!connectionPromise) connectionPromise = (async () => {
    if (!Capacitor.isNativePlatform()) {
      const store = createSqliteDataStore(createMemoryDriver());
      await store.migrate();
      return store;
    }
    const sqlite = new SQLiteConnection(CapacitorSQLite);
    const connection = await sqlite.createConnection('connect-your-dots', false, 'no-encryption', 1, false);
    await connection.open();
    const driver: SqliteDriver = {
      execute: async (sql, values = []) => {
        if (values.length) await connection.run(sql, values as any[], false);
        else await connection.execute(sql, false);
      },
      query: async (sql, values = []) => (await connection.query(sql, values as any[])).values ?? [],
      transaction: async (operation) => {
        await connection.beginTransaction();
        try { const result = await operation(); await connection.commitTransaction(); return result; }
        catch (error) { await connection.rollbackTransaction(); throw error; }
      },
      close: async () => { await connection.close(); await sqlite.closeConnection('connect-your-dots', false); },
    };
    const store = createSqliteDataStore(driver); await store.migrate(); return store;
  })();
  return connectionPromise;
}
