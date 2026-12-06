import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createSqliteDataStore,
  type SqliteDriver,
} from '../db';

describe('SQLite data repositories', () => {
  it('retains a generated topic source without marking it as a saved favorite', async () => {
    const topic = await store.topics.save({ title: '写作角度', angles: ['日常观察'], sourceIdeaIds: [], saved: false });
    expect(topic.saved).toBe(false);
    expect(await store.topics.get(topic.id)).toMatchObject({ saved: false });
  });
  let folder: string;
  let store: ReturnType<typeof createSqliteDataStore>;

  const openStore = async (path: string) => {
    const connection = new DatabaseSync(path);
    const driver: SqliteDriver = {
      execute: async (sql, values = []) => {
        connection.prepare(sql).run(...values as never[]);
      },
      query: async (sql, values = []) =>
        connection.prepare(sql).all(...values as never[]) as Record<string, unknown>[],
      transaction: async (operation) => {
        connection.exec('BEGIN');
        try {
          const result = await operation();
          connection.exec('COMMIT');
          return result;
        } catch (error) {
          connection.exec('ROLLBACK');
          throw error;
        }
      },
      close: async () => connection.close(),
    };
    return createSqliteDataStore(driver);
  };

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'connect-dots-'));
    store = await openStore(join(folder, 'data.sqlite'));
    await store.migrate();
  });

  afterEach(async () => {
    await store.close();
    await rm(folder, { recursive: true, force: true });
  });

  it('creates an idea, updates it, and preserves its id and timestamps', async () => {
    const created = await store.ideas.create({ content: '周会里那个想法', tags: ['职场'] });
    const updated = await store.ideas.update(created.id, { content: '改过的想法' });

    expect(updated).toMatchObject({ id: created.id, content: '改过的想法', tags: ['职场'] });
    expect(updated.updatedAt).toBeGreaterThanOrEqual(created.updatedAt);
    expect(await store.ideas.get(created.id)).toEqual(updated);
    expect(await store.ideas.delete(created.id)).toBe(true);
    expect(await store.ideas.get(created.id)).toBeNull();
  });

  it('keeps draft source references when an idea is deleted', async () => {
    const idea = await store.ideas.create({ content: '来源素材', tags: [] });
    const draft = await store.drafts.create({
      title: '草稿', body: '正文', sourceIdeaIds: [idea.id], status: 'draft',
    });

    await store.ideas.delete(idea.id);

    expect((await store.drafts.get(draft.id))?.sourceIdeaIds).toEqual([idea.id]);
  });

  it('round-trips profile, style samples, and editable style profiles', async () => {
    await store.profile.save({ occupation: '产品经理', persona: '真实记录职场', topics: ['效率'] });
    const sample = await store.styles.addSample({ sourceType: 'text', content: '我的原文', url: null, note: '日常' });
    const style = await store.styles.saveProfile({ name: '我的口吻', description: '短句，直接' });

    expect(await store.profile.get()).toMatchObject({ occupation: '产品经理', topics: ['效率'] });
    expect(await store.styles.getSample(sample.id)).toMatchObject({ content: '我的原文' });
    expect(await store.styles.getProfile(style.id)).toMatchObject({ description: '短句，直接' });
  });

  it('updates and deletes style samples and clears the active style when its profile is removed', async () => {
    const sample = await store.styles.addSample({ sourceType: 'url', content: '', url: 'https://example.org/post', note: '' });
    await store.styles.updateSample(sample.id, { content: '从网页复制的文案' });
    const profile = await store.styles.saveProfile({ name: '旧风格', description: '简洁' });
    await store.styles.updateProfile(profile.id, { name: '新风格', description: '更新后的描述' });
    await store.settings.set('activeStyleProfileId', profile.id);

    expect(await store.styles.listSamples()).toMatchObject([{ id: sample.id, content: '从网页复制的文案' }]);
    expect(await store.styles.listProfiles()).toMatchObject([{ id: profile.id, name: '新风格', description: '更新后的描述' }]);
    expect(await store.styles.deleteSample(sample.id)).toBe(true);
    expect(await store.styles.deleteProfile(profile.id)).toBe(true);
    expect(await store.settings.get('activeStyleProfileId')).toBeNull();
  });

  it('persists fermentation groups, topics, weekly plans, and settings', async () => {
    const idea = await store.ideas.create({ content: '素材', tags: [] });
    const group = await store.fermentation.createGroup({ title: '职场观察', ideaIds: [idea.id] });
    const topic = await store.topics.save({ title: '加班后的恢复', angles: ['个人体验'], sourceIdeaIds: [idea.id] });
    const plan = await store.plans.save({ weekStart: '2026-11-23', goal: 3, autoFillEnabled: false });
    await store.settings.set('fermentationThreshold', 3);

    expect((await store.fermentation.getGroup(group.id))?.ideaIds).toEqual([idea.id]);
    expect(await store.topics.get(topic.id)).toMatchObject({ saved: true, angles: ['个人体验'] });
    expect(await store.plans.get(plan.id)).toMatchObject({ goal: 3, autoFillEnabled: false });
    expect(await store.settings.get('fermentationThreshold')).toBe(3);
  });

  it('applies all schema migrations to an empty database', async () => {
    const tables = await store.listTables();
    expect(tables).toEqual(expect.arrayContaining([
      'ideas', 'drafts', 'identity_profile', 'style_samples', 'style_profiles',
      'fermentation_groups', 'topics', 'weekly_plans', 'settings',
    ]));
  });

  it('keeps existing records when an import transaction fails', async () => {
    const existing = await store.ideas.create({ content: '原有记录', tags: [] });

    await expect(store.replaceAll(async () => {
      await store.ideas.create({ content: '不应残留', tags: [] });
      throw new Error('restore interrupted');
    })).rejects.toThrow('restore interrupted');

    expect((await store.ideas.list()).map((idea) => idea.content)).toEqual(['原有记录']);
    expect(await store.ideas.get(existing.id)).not.toBeNull();
  });

  it('reads records after reopening the SQLite database', async () => {
    const idea = await store.ideas.create({ content: '关闭后还在', tags: [] });
    await store.close();
    store = await openStore(join(folder, 'data.sqlite'));
    await store.migrate();

    expect(await store.ideas.get(idea.id)).toMatchObject({ content: '关闭后还在' });
  });
});
