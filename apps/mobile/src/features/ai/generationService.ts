import type { GenerationRequest } from '@connect/contracts';
import type { getDatabase } from '../../data/db';
import type { Draft, DraftInput } from '../../data/types';
import { aiClient } from './aiClient';
import { composeGenerationContext } from './generationContext';

type Store = Awaited<ReturnType<typeof getDatabase>>;
export type DraftGenerationApi = Pick<typeof aiClient, 'generate'>;
export type GenerationSources = {
  sourceIdeaIds?: string[];
  sourceFermentationId?: string | null;
  sourceTopicId?: string | null;
  sourcePlanId?: string | null;
  styleProfileId?: string;
};

export function parseGeneratedNote(value: string): { title: string; body: string } {
  const text = value.trim();
  const titleMatch = text.match(/^(?:标题\s*[:：]\s*|#\s*)([^\r\n]+)\s*(?:\r?\n|$)/);
  const bodyMarker = text.match(/(?:^|\r?\n)正文\s*[:：]\s*/);
  if (titleMatch) {
    const body = bodyMarker ? text.slice(bodyMarker.index! + bodyMarker[0].length).trim() : text.slice(titleMatch[0].length).replace(/^正文\s*[:：]\s*/, '').trim();
    return { title: titleMatch[1]!.trim().slice(0, 80), body: body || text };
  }
  const firstLine = text.split(/\r?\n/).find((line) => line.trim())?.trim() ?? '';
  return { title: firstLine.slice(0, 80) || '新笔记', body: text };
}

export async function regenerateStoredDraft(store: Store, api: DraftGenerationApi, draft: Draft): Promise<Draft> {
  const [ideas, group, topic] = await Promise.all([
    Promise.all(draft.sourceIdeaIds.map((id) => store.ideas.get(id))),
    draft.sourceFermentationId ? store.fermentation.getGroup(draft.sourceFermentationId) : null,
    draft.sourceTopicId ? store.topics.get(draft.sourceTopicId) : null,
  ]);
  const material = ideas.filter((idea) => idea !== null).map((idea) => idea.content).join('\n\n') || `${draft.title}\n${draft.body}`;
  const text = [group ? `分类：${group.title}` : '', topic ? `主题：${topic.title}\n创作角度：${topic.angles.join('、')}` : '', material].filter(Boolean).join('\n\n');
  return generateDraft({ store, api, text, task: group ? 'fermentation' : 'note', sourceIdeaIds: draft.sourceIdeaIds,
    sourceFermentationId: draft.sourceFermentationId, sourceTopicId: draft.sourceTopicId, sourcePlanId: draft.sourcePlanId, existingDraftId: draft.id });
}

export async function generateDraft({
  store, api = aiClient, text, task = 'note', instruction, styleProfileId, existingDraftId, saveDraft, ...sources
}: {
  store: Store; api?: DraftGenerationApi; text: string; task?: GenerationRequest['task']; instruction?: string;
  existingDraftId?: string;
  saveDraft?: (input: DraftInput) => Promise<Draft>;
} & GenerationSources): Promise<Draft> {
  const content = text.trim();
  if (!content) throw new Error('请先添加创作素材');
  const identity = await store.profile.get();
  const activeStyleId = styleProfileId ?? await store.settings.get<string>('activeStyleProfileId') ?? undefined;
  const style = activeStyleId ? await store.styles.getProfile(activeStyleId) : null;
  const context = composeGenerationContext(content, identity, style);
  const generated = await api.generate({ task, text: context.text, identity: context.identity, style: context.style, instruction });
  const { title, body } = parseGeneratedNote(generated);
  if (existingDraftId) return store.drafts.update(existingDraftId, { title, body, status: 'draft', styleProfileId: style?.id ?? null, identitySnapshot: identity });
  const draftInput: DraftInput = {
    title, body, sourceIdeaIds: sources.sourceIdeaIds ?? [], sourceFermentationId: sources.sourceFermentationId ?? null,
    sourceTopicId: sources.sourceTopicId ?? null, sourcePlanId: sources.sourcePlanId ?? null,
    styleProfileId: style?.id ?? null, identitySnapshot: identity, status: 'draft',
  };
  return saveDraft ? saveDraft(draftInput) : store.drafts.create(draftInput);
}
