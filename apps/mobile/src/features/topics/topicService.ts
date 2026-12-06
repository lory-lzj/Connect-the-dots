import type { GenerationRequest } from '@connect/contracts';
import type { getDatabase } from '../../data/db';
import type { DraftGenerationApi } from '../ai/generationService';
import { generateDraft } from '../ai/generationService';
import type { Draft, Topic } from '../../data/types';

type Store = Awaited<ReturnType<typeof getDatabase>>;
export type TopicRecommendation = Pick<Topic, 'title' | 'angles' | 'sourceIdeaIds'>;
type TopicApi = Pick<DraftGenerationApi, 'generate'>;

function parseRecommendations(raw: string): Array<Pick<Topic, 'title' | 'angles'>> {
  const fenced = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const parsed: unknown = JSON.parse(fenced);
  const records = Array.isArray(parsed) ? parsed : typeof parsed === 'object' && parsed !== null && 'topics' in parsed && Array.isArray((parsed as { topics: unknown }).topics) ? (parsed as { topics: unknown[] }).topics : [];
  return records.flatMap((record) => {
    if (typeof record !== 'object' || record === null) return [];
    const value = record as { title?: unknown; angles?: unknown };
    if (typeof value.title !== 'string' || !value.title.trim() || !Array.isArray(value.angles)) return [];
    const angles = value.angles.filter((angle): angle is string => typeof angle === 'string').map((angle) => angle.trim()).filter(Boolean).slice(0, 5);
    return angles.length ? [{ title: value.title.trim().slice(0, 120), angles }] : [];
  }).slice(0, 8);
}

export async function recommendTopics(store: Store, api: TopicApi): Promise<TopicRecommendation[]> {
  const ideas = (await store.ideas.list()).slice(0, 12);
  if (!ideas.length) return [];
  const text = ideas.map((idea, index) => `${index + 1}. ${idea.content}`).join('\n');
  const result = await api.generate({
    task: 'topic-angles' satisfies GenerationRequest['task'], text,
    instruction: '从这些近期灵感中提炼 3 到 5 个可独立创作的主题。只返回 JSON 数组，每项含 title 和 angles 字符串数组；角度要具体、彼此不同，不要添加素材中没有的个人经历。',
  });
  return parseRecommendations(result).map((topic) => ({ ...topic, sourceIdeaIds: ideas.map((idea) => idea.id) }));
}

export async function saveRecommendedTopic(store: Store, recommendation: TopicRecommendation): Promise<Topic> {
  const existing = (await store.topics.list()).find((topic) => topic.title === recommendation.title);
  if (existing) return existing;
  return store.topics.save(recommendation);
}

export async function unsaveTopic(store: Store, topicId: string): Promise<void> {
  await store.topics.delete(topicId);
}

export async function createDraftFromTopicAngle(store: Store, api: DraftGenerationApi, topic: Topic, angle: string): Promise<Draft> {
  if (!topic.angles.includes(angle)) throw new Error('所选角度不存在于该主题');
  const sourceIdeas = (await Promise.all(topic.sourceIdeaIds.map((id) => store.ideas.get(id)))).filter((idea) => idea !== null);
  const material = sourceIdeas.map((idea) => idea.content).join('\n');
  return generateDraft({
    store, api, task: 'note', text: [topic.title, angle, material].filter(Boolean).join('\n\n'),
    instruction: `请围绕主题“${topic.title}”和创作角度“${angle}”写一篇可编辑的笔记。优先依据提供的真实灵感，不要虚构经历。`,
    sourceTopicId: topic.id, sourceIdeaIds: topic.sourceIdeaIds,
  });
}
