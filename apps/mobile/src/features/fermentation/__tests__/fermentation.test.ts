import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestStore } from '../../../test/createTestStore';
import type { DraftGenerationApi } from '../../ai/generationService';
import { addIdeaToFermentation, getFermentationRules, processEligibleFermentation, saveFermentationRules, undoFermentationAdd } from '../fermentationService';

describe('idea fermentation', () => {
  let store: Awaited<ReturnType<typeof createTestStore>>['store'];
  let closeStore: () => Promise<void>;
  beforeEach(async () => { const fixture = await createTestStore(); store = fixture.store; closeStore = fixture.close; });
  afterEach(async () => { await closeStore(); });

  it('groups explicitly added ideas with a shared topic and allows undo', async () => {
    const firstIdea = await store.ideas.create({ content: '加班后我开始散步', tags: ['职场'] });
    const secondIdea = await store.ideas.create({ content: '职场人需要休息', tags: ['职场'] });
    const first = await addIdeaToFermentation(store, firstIdea.id);
    const second = await addIdeaToFermentation(store, secondIdea.id);

    expect(second.groupId).toBe(first.groupId);
    expect((await store.fermentation.getGroup(first.groupId))?.ideaIds).toEqual([firstIdea.id, secondIdea.id]);
    await undoFermentationAdd(store, second);
    expect((await store.fermentation.getGroup(first.groupId))?.ideaIds).toEqual([firstIdea.id]);
  });

  it('keeps automatic fermentation off until the user explicitly enables it', async () => {
    const rules = await getFermentationRules(store);
    expect(rules).toMatchObject({ enabled: false, threshold: 3 });
    const first = await store.ideas.create({ content: '加班后散步', tags: ['职场'] });
    const second = await store.ideas.create({ content: '下班后休息', tags: ['职场'] });
    const group = await store.fermentation.createGroup({ title: '职场', ideaIds: [first.id, second.id] });
    const generate: DraftGenerationApi['generate'] = vi.fn(async () => '标题：休息\n正文：先休息一下。');

    expect(await processEligibleFermentation({ store, api: { generate } })).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });

  it('creates one local draft and notifies after an opted-in group reaches its threshold', async () => {
    const first = await store.ideas.create({ content: '加班后的休息', tags: ['职场'] });
    const second = await store.ideas.create({ content: '下班散步能放松', tags: ['职场'] });
    const group = await store.fermentation.createGroup({ title: '职场', ideaIds: [first.id, second.id] });
    await saveFermentationRules(store, { enabled: true, threshold: 2 });
    const generate = vi.fn(async () => '标题：给自己一点休息\n正文：下班后可以从散步开始。');
    const notify = vi.fn();

    const created = await processEligibleFermentation({ store, api: { generate }, onGenerated: notify });
    const repeated = await processEligibleFermentation({ store, api: { generate }, onGenerated: notify });

    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ sourceIdeaIds: [first.id, second.id], sourceFermentationId: group.id, status: 'draft' });
    expect(repeated).toEqual([]);
    expect(await store.drafts.list()).toHaveLength(1);
    expect((await store.fermentation.getGroup(group.id))?.status).toBe('consumed');
    expect(notify).toHaveBeenCalledWith(created[0]);
    expect(generate).toHaveBeenCalledOnce();
  });

  it('leaves a failed group pending and retries without losing its ideas', async () => {
    const first = await store.ideas.create({ content: '会议里的想法', tags: ['工作'] });
    const second = await store.ideas.create({ content: '下班后的复盘', tags: ['工作'] });
    const group = await store.fermentation.createGroup({ title: '工作', ideaIds: [first.id, second.id] });
    await saveFermentationRules(store, { enabled: true, threshold: 2 });
    await expect(processEligibleFermentation({ store, api: { generate: async () => { throw new Error('AI_UNAVAILABLE'); } } })).rejects.toThrow('AI_UNAVAILABLE');

    expect((await store.fermentation.getGroup(group.id))?.status).toBe('collecting');
    expect((await store.fermentation.getGroup(group.id))?.ideaIds).toEqual([first.id, second.id]);
    const retried = await processEligibleFermentation({ store, api: { generate: async () => '标题：复盘\n正文：先记下会议里的收获。' } });
    expect(retried).toHaveLength(1);
    expect(await store.drafts.list()).toHaveLength(1);
  });

  it('claims one group once when two app-resume checks run together', async () => {
    const first = await store.ideas.create({ content: '并发素材甲', tags: ['工作'] });
    const second = await store.ideas.create({ content: '并发素材乙', tags: ['工作'] });
    await store.fermentation.createGroup({ title: '工作', ideaIds: [first.id, second.id] });
    await saveFermentationRules(store, { enabled: true, threshold: 2 });
    let finish!: (value: string) => void;
    const generation = new Promise<string>((resolve) => { finish = resolve; });
    const generate = vi.fn(() => generation);

    const one = processEligibleFermentation({ store, api: { generate } });
    const two = processEligibleFermentation({ store, api: { generate } });
    await vi.waitFor(() => expect(generate).toHaveBeenCalledOnce());
    finish('标题：并发结果\n正文：只生成一篇。');

    const results = await Promise.all([one, two]);
    expect(results.flat()).toHaveLength(1);
    expect(await store.drafts.list()).toHaveLength(1);
  });
});
