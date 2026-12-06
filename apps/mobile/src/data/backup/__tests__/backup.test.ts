import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestStore } from '../../../test/createTestStore';
import { exportBackup, getBackupPreview, restoreBackup } from '../exportBackup';

describe('local JSON backup and restore', () => {
  let fixture: Awaited<ReturnType<typeof createTestStore>>;
  beforeEach(async () => { fixture = await createTestStore(); });
  afterEach(async () => { await fixture.close(); });

  it('exports versioned business data, relations, user settings, and no credentials', async () => {
    const idea = await fixture.store.ideas.create({ content: '一条本机灵感', tags: ['生活'] });
    const draft = await fixture.store.drafts.create({ title: '本机草稿', body: '可编辑内容', sourceIdeaIds: [idea.id], status: 'draft' });
    await fixture.store.profile.save({ occupation: '工程师', persona: '普通上班族', topics: ['职场'] });
    const sample = await fixture.store.styles.addSample({ sourceType: 'text', content: '我的表达风格', url: null, note: '' });
    const style = await fixture.store.styles.saveProfile({ name: '自然口语', description: '短句、克制' });
    await fixture.store.settings.set('activeStyleProfileId', style.id);
    const group = await fixture.store.fermentation.createGroup({ title: '职场灵感', ideaIds: [idea.id] });
    const topic = await fixture.store.topics.save({ title: '职场休息', angles: ['给自己十分钟'], sourceIdeaIds: [idea.id] });
    const plan = await fixture.store.plans.save({ weekStart: '2026-11-23', goal: 2, autoFillEnabled: true });
    await fixture.store.plans.addEntry(plan.id, draft);
    await fixture.store.settings.set('fermentationThreshold', 4);
    await fixture.store.settings.set('providerApiKey', 'never-export-this');
    const text = await exportBackup(fixture.store, new Date('2026-11-29T12:00:00.000Z'));
    const backup = JSON.parse(text);

    expect(backup).toMatchObject({ format: 'connect-your-dots-backup', version: 1, data: { ideas: [{ id: idea.id }], drafts: [{ id: draft.id, sourceIdeaIds: [idea.id] }], styleSamples: [{ id: sample.id }], styleProfiles: [{ id: style.id }], fermentationGroups: [{ id: group.id }], topics: [{ id: topic.id }], weeklyPlans: [{ id: plan.id }], planEntries: [{ draftId: draft.id, weeklyPlanId: plan.id }], settings: { fermentationThreshold: 4 } } });
    expect(text).not.toContain('never-export-this');
    expect(backup.data.settings.providerApiKey).toBeUndefined();
  });

  it('restores all records and source links while previewing replacement counts first', async () => {
    const source = await fixture.store.ideas.create({ content: '来源想法', tags: [] });
    const draft = await fixture.store.drafts.create({ title: '关联草稿', body: '正文', sourceIdeaIds: [source.id], status: 'draft' });
    const topic = await fixture.store.topics.save({ title: '来源主题', angles: ['角度'], sourceIdeaIds: [source.id] });
    const plan = await fixture.store.plans.save({ weekStart: '2026-11-23', goal: 3, autoFillEnabled: false });
    await fixture.store.plans.addEntry(plan.id, draft);
    const text = await exportBackup(fixture.store);
    const target = await createTestStore();
    try {
      expect(getBackupPreview(text)).toMatchObject({ ideas: 1, drafts: 1, topics: 1, weeklyPlans: 1 });
      await restoreBackup(target.store, text);
      expect(await target.store.ideas.get(source.id)).toMatchObject({ content: '来源想法' });
      expect(await target.store.drafts.get(draft.id)).toMatchObject({ sourceIdeaIds: [source.id] });
      expect(await target.store.topics.get(topic.id)).toMatchObject({ sourceIdeaIds: [source.id] });
      expect(await target.store.plans.listEntries(plan.id)).toMatchObject([{ draftId: draft.id, weeklyPlanId: plan.id }]);
    } finally { await target.close(); }
  });

  it('rejects corrupt or unsupported backups without changing existing records', async () => {
    const original = await fixture.store.ideas.create({ content: '现有内容要保留', tags: [] });
    await expect(restoreBackup(fixture.store, '{broken')).rejects.toThrow();
    await expect(restoreBackup(fixture.store, JSON.stringify({ format: 'connect-your-dots-backup', version: 999, data: {} }))).rejects.toThrow();
    expect(await fixture.store.ideas.list()).toEqual([original]);
  });

  it('rolls back a failed full replacement and keeps the previous database intact', async () => {
    const original = await fixture.store.ideas.create({ content: '替换失败前的数据', tags: [] });
    const incomingFixture = await createTestStore();
    const incomingIdea = await incomingFixture.store.ideas.create({ content: '导入中的新数据', tags: [] });
    const backup = await exportBackup(incomingFixture.store);
    await incomingFixture.close();
    const importData = fixture.store.importData.bind(fixture.store);
    vi.spyOn(fixture.store, 'importData').mockImplementation(async (data) => { await importData(data); throw new Error('simulated restore failure'); });

    await expect(restoreBackup(fixture.store, backup)).rejects.toThrow('simulated restore failure');

    expect(await fixture.store.ideas.list()).toEqual([original]);
    expect(await fixture.store.ideas.get(incomingIdea.id)).toBeNull();
  });
});
