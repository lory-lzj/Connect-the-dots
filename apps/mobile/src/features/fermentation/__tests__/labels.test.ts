import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestStore } from '../../../test/createTestStore';
import { addIdeaToFermentation, listFermentationLabels, processEligibleFermentation, undoFermentationAdd } from '../fermentationService';
import { exportBackup, restoreBackup } from '../../../data/backup/exportBackup';

describe('user-labelled fermentation', () => {
  let fixture: Awaited<ReturnType<typeof createTestStore>>;
  beforeEach(async () => { fixture = await createTestStore(); });
  afterEach(async () => { await fixture.close(); });

  it('starts with no suggested labels and groups unrelated material by the chosen label', async () => {
    const { store } = fixture;
    expect(await listFermentationLabels(store)).toEqual([]);
    const one = await store.ideas.create({ content: '通勤时看见夕阳', tags: [] });
    const two = await store.ideas.create({ content: '做饭的感受', tags: [] });
    const a = await addIdeaToFermentation(store, one.id, '  生活片段  ');
    const b = await addIdeaToFermentation(store, two.id, '生活片段');
    expect(a.groupId).toBe(b.groupId);
    expect(await listFermentationLabels(store)).toEqual(['生活片段']);
    expect(await store.fermentation.getGroup(a.groupId)).toMatchObject({ title: '生活片段', ideaIds: [one.id, two.id] });
  });

  it('rejects blank labels without saving a label or a group', async () => {
    const idea = await fixture.store.ideas.create({ content: '素材', tags: [] });
    await expect(addIdeaToFermentation(fixture.store, idea.id, '  ')).rejects.toThrow();
    expect(await fixture.store.fermentation.listGroups()).toEqual([]);
    expect(await listFermentationLabels(fixture.store)).toEqual([]);
  });

  it('keeps label choices after undo and includes them in restored backups', async () => {
    const idea = await fixture.store.ideas.create({ content: '素材', tags: [] });
    const undo = await addIdeaToFermentation(fixture.store, idea.id, '自定义分类');
    await undoFermentationAdd(fixture.store, undo);
    expect(await fixture.store.fermentation.listGroups()).toEqual([]);
    expect(await listFermentationLabels(fixture.store)).toEqual(['自定义分类']);
    const target = await createTestStore();
    try {
      await restoreBackup(target.store, await exportBackup(fixture.store));
      expect(await listFermentationLabels(target.store)).toEqual(['自定义分类']);
    } finally { await target.close(); }
  });

  it('does not remove already grouped material when undoing a duplicate add', async () => {
    const idea = await fixture.store.ideas.create({ content: '同一素材', tags: [] });
    const first = await addIdeaToFermentation(fixture.store, idea.id, '我的分类');
    const duplicate = await addIdeaToFermentation(fixture.store, idea.id, '我的分类');
    await undoFermentationAdd(fixture.store, duplicate);
    expect((await fixture.store.fermentation.getGroup(first.groupId))?.ideaIds).toEqual([idea.id]);
  });

  it('includes the chosen classification and all material in generation, then reopens it for new material', async () => {
    const { store } = fixture;
    const one = await store.ideas.create({ content: '散步让我放松', tags: [] });
    const group = await addIdeaToFermentation(store, one.id, '下班自救');
    let context = '';
    const api = { generate: async (request: { text: string }) => { context = request.text; return '标题：下班自救\n正文：留一些时间给自己。'; } };
    const [original] = await processEligibleFermentation({ store, api, forceGroupId: group.groupId });
    expect(context).toContain('下班自救');
    expect(context).toContain(one.content);
    const two = await store.ideas.create({ content: '写两句话也算开始', tags: [] });
    const added = await addIdeaToFermentation(store, two.id, '下班自救');
    expect(added.groupId).toBe(group.groupId);
    expect(await store.fermentation.getGroup(group.groupId)).toMatchObject({ status: 'collecting', ideaIds: [one.id, two.id] });
    expect(await store.drafts.get(original.id)).not.toBeNull();
    await undoFermentationAdd(store, added);
    expect(await store.fermentation.getGroup(group.groupId)).toMatchObject({ status: 'consumed', draftId: original.id, ideaIds: [one.id] });
  });

  it('serializes simultaneous additions into one classification card', async () => {
    const { store } = fixture;
    const one = await store.ideas.create({ content: '观察甲', tags: [] });
    const two = await store.ideas.create({ content: '观察乙', tags: [] });
    await Promise.all([addIdeaToFermentation(store, one.id, '随手记'), addIdeaToFermentation(store, two.id, '随手记')]);
    const groups = await store.fermentation.listGroups();
    expect(groups).toHaveLength(1);
    expect(groups[0].ideaIds).toEqual([one.id, two.id]);
    let received = '';
    await processEligibleFermentation({ store, forceGroupId: groups[0].id, api: { generate: async (request) => { received = request.text; return '标题：观察\n正文：汇总两个观察。'; } } });
    expect(received).toContain('随手记');
    expect(received).toContain('观察甲');
    expect(received).toContain('观察乙');
  });

  it('rolls back the label history when saving its group fails', async () => {
    const idea = await fixture.store.ideas.create({ content: '素材', tags: [] });
    vi.spyOn(fixture.store.fermentation, 'createGroup').mockRejectedValueOnce(new Error('disk full'));
    await expect(addIdeaToFermentation(fixture.store, idea.id, '没能保存的标签')).rejects.toThrow('disk full');
    expect(await listFermentationLabels(fixture.store)).toEqual([]);
  });

  it('restores older version-one backups which have no label-history field', async () => {
    const backup = JSON.parse(await exportBackup(fixture.store));
    delete backup.data.settings.fermentationLabels;
    await restoreBackup(fixture.store, JSON.stringify(backup));
    expect(await listFermentationLabels(fixture.store)).toEqual([]);
  });

  it('generates from the material captured when a group is claimed, including a just-added idea', async () => {
    const { store } = fixture;
    const one = await store.ideas.create({ content: '原来的素材', tags: [] });
    const two = await store.ideas.create({ content: '刚补充的素材', tags: [] });
    const group = await addIdeaToFermentation(store, one.id, '我的观察');
    const claim = store.fermentation.claimGroup.bind(store.fermentation);
    vi.spyOn(store.fermentation, 'claimGroup').mockImplementationOnce(async (...args) => {
      await addIdeaToFermentation(store, two.id, '我的观察');
      return claim(...args);
    });
    let material = '';
    const [draft] = await processEligibleFermentation({ store, forceGroupId: group.groupId, api: { generate: async (request) => { material = request.text; return '标题：观察\n正文：合并两条素材'; } } });
    expect(material).toContain(two.content);
    expect(draft.sourceIdeaIds).toEqual([one.id, two.id]);
  });

  it('does not let an expired generation complete or release a newer claim', async () => {
    const { store } = fixture;
    const idea = await store.ideas.create({ content: '素材', tags: [] });
    const group = await addIdeaToFermentation(store, idea.id, '我的分类');
    const first = await store.fermentation.claimGroup(group.groupId, 0);
    const next = await store.fermentation.claimGroup(group.groupId, Date.now() + 1000);
    expect(first).toBeTruthy(); expect(next).toBeTruthy();
    const firstTime = typeof first === 'object' ? first.updatedAt : -1;
    const nextTime = typeof next === 'object' ? next.updatedAt : -2;
    expect(await store.fermentation.completeGroup(group.groupId, 'wrong-draft', firstTime)).toBe(false);
    await store.fermentation.releaseGroup(group.groupId, firstTime);
    expect(await store.fermentation.getGroup(group.groupId)).toMatchObject({ status: 'processing', updatedAt: nextTime });
  });
});
