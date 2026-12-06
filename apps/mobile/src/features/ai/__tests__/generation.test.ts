import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestStore } from '../../../test/createTestStore';
import { composeGenerationContext } from '../generationContext';
import { generateDraft, parseGeneratedNote, regenerateStoredDraft, type DraftGenerationApi } from '../generationService';
import { createAiClient } from '../aiClient';

describe('draft generation', () => {
  it('atomically saves and activates a style, then uses it in the next generation', async () => {
    const style = await store.styles.saveProfileAndActivate({ name: '导入的口吻', description: '用具体场景开头，短句，温和收尾' });
    const api = { generate: vi.fn(async () => '标题：记录一个观察\n正文：从小事开始。') };
    const draft = await generateDraft({ store, api, text: '今天在地铁上记下一个想法' });
    expect(await store.settings.get('activeStyleProfileId')).toBe(style.id);
    expect(api.generate).toHaveBeenCalledWith(expect.objectContaining({ style: style.description }));
    expect(draft.styleProfileId).toBe(style.id);
  });
  it('rolls back a new style if activation cannot be persisted', async () => {
    const original = await store.styles.saveProfile({ name: '原风格', description: '朴素' });
    await store.settings.set('activeStyleProfileId', original.id);
    vi.spyOn(store.settings, 'set').mockRejectedValueOnce(new Error('disk full'));
    await expect(store.styles.saveProfileAndActivate({ name: '新风格', description: '短句' })).rejects.toThrow('disk full');
    expect(await store.styles.listProfiles()).toHaveLength(1);
    expect(await store.settings.get('activeStyleProfileId')).toBe(original.id);
  });
  let store: Awaited<ReturnType<typeof createTestStore>>['store'];
  let closeStore: () => Promise<void>;

  beforeEach(async () => { const fixture = await createTestStore(); store = fixture.store; closeStore = fixture.close; });
  afterEach(async () => { await closeStore(); });

  it('combines identity and selected writing style into a concise prompt context', () => {
    expect(composeGenerationContext('加班后散步', { occupation: '设计师', persona: '记录真实生活', topics: ['通勤', '休息'] }, { id: 'style-1', description: '短句，少用感叹号' })).toEqual({
      text: '加班后散步',
      identity: '职业或身份：设计师\n人设描述：记录真实生活\n常写话题：通勤、休息',
      style: '短句，少用感叹号',
    });
  });

  it('parses a generated title and body while preserving the full body', () => {
    expect(parseGeneratedNote('标题：下班后的十分钟\n正文：不用等到有整块时间，今晚也可以先做一点。\n明天再继续。')).toEqual({
      title: '下班后的十分钟',
      body: '不用等到有整块时间，今晚也可以先做一点。\n明天再继续。',
    });
  });

  it('saves an editable draft with identity, style, and source references after generation succeeds', async () => {
    const idea = await store.ideas.create({ content: '加班结束后，留十分钟给自己', tags: [] });
    await store.profile.save({ occupation: '运营', persona: '真实记录职场', topics: ['时间管理'] });
    const style = await store.styles.saveProfile({ name: '日常口吻', description: '自然，短句' });
    await store.settings.set('activeStyleProfileId', style.id);
    const api: DraftGenerationApi = { generate: vi.fn(async () => '标题：十分钟属于自己\n正文：先从很小的一步开始。') };

    const draft = await generateDraft({ store, api, text: idea.content, sourceIdeaIds: [idea.id] });

    expect(draft).toMatchObject({
      title: '十分钟属于自己', body: '先从很小的一步开始。', sourceIdeaIds: [idea.id],
      styleProfileId: style.id, identitySnapshot: { occupation: '运营', persona: '真实记录职场', topics: ['时间管理'] }, status: 'draft',
    });
    expect(await store.drafts.get(draft.id)).toEqual(draft);
    expect(api.generate).toHaveBeenCalledWith(expect.objectContaining({ task: 'note', text: idea.content, style: '自然，短句' }));
  });

  it('preserves the original idea and creates no incomplete draft when the relay fails', async () => {
    const idea = await store.ideas.create({ content: '希望以后能多写一点', tags: [] });
    const api: DraftGenerationApi = { generate: vi.fn(async () => { throw new Error('AI_UNAVAILABLE'); }) };

    await expect(generateDraft({ store, api, text: idea.content, sourceIdeaIds: [idea.id] })).rejects.toThrow('AI_UNAVAILABLE');

    expect((await store.ideas.get(idea.id))?.content).toBe('希望以后能多写一点');
    expect(await store.drafts.list()).toEqual([]);
  });

  it('replaces the same local draft during regeneration instead of duplicating it', async () => {
    const idea = await store.ideas.create({ content: '原始素材', tags: [] });
    const firstApi: DraftGenerationApi = { generate: async () => '标题：第一版\n正文：第一版正文' };
    const first = await generateDraft({ store, api: firstApi, text: idea.content, sourceIdeaIds: [idea.id] });
    const secondApi: DraftGenerationApi = { generate: async () => '标题：第二版\n正文：第二版正文' };

    const second = await generateDraft({ store, api: secondApi, text: idea.content, sourceIdeaIds: [idea.id], existingDraftId: first.id });

    expect(second.id).toBe(first.id);
    expect(second.body).toBe('第二版正文');
    expect(await store.drafts.list()).toHaveLength(1);
  });

  it('preserves the fermentation classification when regenerating the saved draft', async () => {
    const idea = await store.ideas.create({ content: '下班散步', tags: [] });
    const group = await store.fermentation.createGroup({ title: '我的下班生活', ideaIds: [idea.id] });
    const draft = await store.drafts.create({ title: '下班', body: '原文', status: 'draft', sourceIdeaIds: [idea.id], sourceFermentationId: group.id });
    let material = '';
    const regenerated = await regenerateStoredDraft(store, { generate: async (request) => { material = request.text; return '标题：新的下班笔记\n正文：新的内容'; } }, draft);
    expect(material).toContain('我的下班生活');
    expect(material).toContain(idea.content);
    expect(regenerated.id).toBe(draft.id);
    expect(await store.drafts.list()).toHaveLength(1);
  });

  it('preserves the source topic and selected angle during regeneration', async () => {
    const idea = await store.ideas.create({ content: '日常记录', tags: [] });
    const topic = await store.topics.save({ title: '碎片写作', angles: ['从通勤时间开始'], sourceIdeaIds: [idea.id], saved: false });
    const draft = await store.drafts.create({ title: '原题', body: '原文', status: 'draft', sourceIdeaIds: [idea.id], sourceTopicId: topic.id });
    let material = '';
    await regenerateStoredDraft(store, { generate: async (request) => { material = request.text; return '标题：新题\n正文：新正文'; } }, draft);
    expect(material).toContain('碎片写作');
    expect(material).toContain('从通勤时间开始');
    expect(material).toContain('日常记录');
  });

  it('generates on a fresh installation without access codes or provider credentials', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ text: 'editable note' }), { status: 200 }));
    const client = createAiClient({ relayBaseUrl: 'https://relay.example', fetcher });

    await expect(client.generate({ task: 'note', text: '素材正文' })).resolves.toBe('editable note');

    expect(fetcher).toHaveBeenCalledWith('https://relay.example/v1/ai/generate', expect.objectContaining({ headers: { 'Content-Type': 'application/json' } }));
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1].body))).toEqual({ task: 'note', text: '素材正文' });
  });
});

describe('AI client request deadline', () => {
  it('aborts an unresponsive network request instead of leaving creation pending', async () => {
    vi.useFakeTimers();
    try {
      const fetcher = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      }));
      const client = createAiClient({ relayBaseUrl: 'https://relay.example', fetcher });
      const pending = client.generate({ task: 'note', text: '网络超时测试素材' });
      const rejected = expect(pending).rejects.toMatchObject({ code: 'NETWORK_UNAVAILABLE' });
      expect(fetcher.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
      await vi.advanceTimersByTimeAsync(45_000);
      await rejected;
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
});
