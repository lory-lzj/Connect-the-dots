import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestStore } from '../../../test/createTestStore';
import type { DraftGenerationApi } from '../../ai/generationService';
import { createDraftFromTopicAngle, recommendTopics, saveRecommendedTopic, unsaveTopic } from '../topicService';
import TopicHome from '../TopicHome';
import TopicDetail from '../TopicDetail';
import type { Topic } from '../../../data/types';

afterEach(cleanup);

describe('topic expansion', () => {
  let fixture: Awaited<ReturnType<typeof createTestStore>>;
  beforeEach(async () => { fixture = await createTestStore(); });
  afterEach(async () => { await fixture.close(); });

  it('recommends distinct writing angles from recent local ideas and records their sources', async () => {
    const older = await fixture.store.ideas.create({ content: '早期的职场观察', tags: ['职场'] });
    const newer = await fixture.store.ideas.create({ content: '加班后如何恢复精力', tags: ['职场'] });
    const generate = vi.fn(async () => JSON.stringify([{ title: '加班后的精力恢复', angles: ['下班后的十分钟恢复法', '为什么休息也需要计划'] }]));

    const topics = await recommendTopics(fixture.store, { generate });

    expect(topics).toEqual([{ title: '加班后的精力恢复', angles: ['下班后的十分钟恢复法', '为什么休息也需要计划'], sourceIdeaIds: [newer.id, older.id] }]);
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ task: 'topic-angles', text: expect.stringContaining('加班后如何恢复精力') }));
  });

  it('returns no recommendations without ideas and does not call the AI', async () => {
    const generate = vi.fn(async () => '[]');
    expect(await recommendTopics(fixture.store, { generate })).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });

  it('saves and removes a topic independently of the current recommendation list', async () => {
    const idea = await fixture.store.ideas.create({ content: '周末复盘', tags: [] });
    const saved = await saveRecommendedTopic(fixture.store, { title: '周末复盘方法', angles: ['从三个问题开始'], sourceIdeaIds: [idea.id] });
    expect(await fixture.store.topics.list()).toContainEqual(saved);
    await unsaveTopic(fixture.store, saved.id);
    expect(await fixture.store.topics.get(saved.id)).toBeNull();
  });

  it('keeps saved topics and ideas untouched when recommendation generation is offline', async () => {
    const idea = await fixture.store.ideas.create({ content: '保留原始素材', tags: [] });
    const saved = await saveRecommendedTopic(fixture.store, { title: '已保存主题', angles: ['角度'], sourceIdeaIds: [idea.id] });

    await expect(recommendTopics(fixture.store, { generate: async () => { throw new Error('NETWORK_UNAVAILABLE'); } })).rejects.toThrow('NETWORK_UNAVAILABLE');

    expect(await fixture.store.topics.get(saved.id)).toEqual(saved);
    expect(await fixture.store.ideas.get(idea.id)).toMatchObject({ content: '保留原始素材' });
  });

  it('creates an editable draft linked to the selected topic angle and original ideas', async () => {
    const first = await fixture.store.ideas.create({ content: '复盘周报很耗时', tags: [] });
    const topic = await saveRecommendedTopic(fixture.store, { title: '更轻松地做周复盘', angles: ['只记录一个关键变化'], sourceIdeaIds: [first.id] });
    const api: DraftGenerationApi = { generate: async () => '标题：一个变化也值得记录\n正文：从本周最明显的变化开始。' };

    const draft = await createDraftFromTopicAngle(fixture.store, api, topic, topic.angles[0]!);

    expect(draft).toMatchObject({ title: '一个变化也值得记录', sourceTopicId: topic.id, sourceIdeaIds: [first.id], status: 'draft' });
    expect(await fixture.store.drafts.get(draft.id)).toEqual(draft);
  });

  it('shows a useful empty state and preserves saved topics with an explicit offline retry action', () => {
    const onRefresh = vi.fn();
    const saved: Topic = { id: 'saved-1', title: '已保存主题', angles: ['一个角度'], sourceIdeaIds: [], saved: true, createdAt: 1 };
    const { rerender } = render(<TopicHome recommendations={[]} savedTopics={[]} ideas={[]} loading={false} error="" onRefresh={onRefresh} onSave={() => {}} onOpen={() => {}} />);
    expect(screen.getByText('先积累几条灵感')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '重新找主题' }));
    expect(onRefresh).not.toHaveBeenCalled();

    rerender(<TopicHome recommendations={[]} savedTopics={[saved]} ideas={[]} loading={false} error="topic.loadFailed" onRefresh={onRefresh} onSave={() => {}} onOpen={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('已收藏的主题仍保存在本机');
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(screen.getByText('已保存主题')).toBeInTheDocument();
  });

  it('displays topic sources and sends the selected writing angle to the create action', () => {
    const idea = { id: 'idea-source', content: '周五下班后依然很疲惫', tags: ['职场'], createdAt: 1, updatedAt: 1 };
    const topic: Topic = { id: 'topic-source', title: '下班后的恢复', angles: ['从关掉工作通知开始'], sourceIdeaIds: [idea.id], saved: true, createdAt: 1 };
    const onCreate = vi.fn();
    render(<TopicDetail topic={topic} ideas={[idea]} onBack={() => {}} onCreate={onCreate} onUnsave={() => {}} />);
    const angle = screen.getByText('从关掉工作通知开始').closest('article')!;
    fireEvent.click(within(angle).getByRole('button', { name: '用这个角度创作' }));
    expect(onCreate).toHaveBeenCalledWith('从关掉工作通知开始');
    expect(screen.getByText('周五下班后依然很疲惫')).toBeInTheDocument();
  });
});
