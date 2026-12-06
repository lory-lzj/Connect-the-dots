import type { DraftGenerationApi } from '../ai/generationService';
import { generateDraft } from '../ai/generationService';
import type { getDatabase } from '../../data/db';
import type { Draft, FermentationGroup, FermentationRules, Idea } from '../../data/types';

type Store = Awaited<ReturnType<typeof getDatabase>>;
export type FermentationUndo = { groupId: string; ideaId: string; createdGroup: boolean; added?: boolean; previousGroup?: FermentationGroup };

export async function listFermentationLabels(store: Store): Promise<string[]> {
  const labels = await store.settings.get<unknown>('fermentationLabels');
  return Array.isArray(labels) ? [...new Set(labels.filter((label): label is string => typeof label === 'string' && !!label.trim()).map((label) => label.trim()))] : [];
}

const defaultRules: FermentationRules = { enabled: false, threshold: 3 };

export async function getFermentationRules(store: Store): Promise<FermentationRules> {
  const [enabled, threshold] = await Promise.all([
    store.settings.get<boolean>('fermentationAutoEnabled'),
    store.settings.get<number>('fermentationThreshold'),
  ]);
  return {
    enabled: enabled === true,
    threshold: typeof threshold === 'number' && Number.isInteger(threshold) && threshold >= 2 && threshold <= 10 ? threshold : defaultRules.threshold,
  };
}

export async function saveFermentationRules(store: Store, rules: FermentationRules): Promise<void> {
  if (!Number.isInteger(rules.threshold) || rules.threshold < 2 || rules.threshold > 10) throw new Error('发酵门槛需设置为 2 到 10 条灵感');
  await store.transaction(async () => {
    await store.settings.set('fermentationAutoEnabled', rules.enabled);
    await store.settings.set('fermentationThreshold', rules.threshold);
  });
}

function tokens(idea: Idea): Set<string> {
  const result = new Set(idea.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean));
  const text = idea.content.toLowerCase();
  for (const match of text.matchAll(/[\u4e00-\u9fff]{2,}/g)) {
    const phrase = match[0];
    for (let index = 0; index < phrase.length - 1; index += 1) result.add(phrase.slice(index, index + 2));
  }
  for (const match of text.matchAll(/[a-z0-9]{3,}/g)) result.add(match[0]);
  return result;
}

function related(left: Idea, right: Idea): boolean {
  const leftTags = new Set(left.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean));
  if (right.tags.some((tag) => leftTags.has(tag.trim().toLowerCase()))) return true;
  const leftTokens = tokens(left); const rightTokens = tokens(right);
  if (!leftTokens.size || !rightTokens.size) return false;
  let overlap = 0;
  for (const token of rightTokens) if (leftTokens.has(token)) overlap += 1;
  return overlap / new Set([...leftTokens, ...rightTokens]).size >= 0.18;
}

export async function addIdeaToFermentation(store: Store, ideaId: string, label?: string): Promise<FermentationUndo> {
  if (label !== undefined) {
    const normalized = label.trim();
    if (!normalized || normalized.length > 40) throw new Error('请输入1到40字的分类标签');
    return store.transaction(async () => {
      const idea = await store.ideas.get(ideaId);
      if (!idea) throw new Error('Idea not found');
      const groups = await store.fermentation.listGroups();
      const group = groups.find((candidate) => candidate.title === normalized);
      if (group?.status === 'processing') throw new Error('该分类正在生成笔记，请完成后再添加');
      const labels = await listFermentationLabels(store);
      await store.settings.set('fermentationLabels', [...new Set([...labels, normalized])]);
      if (group?.ideaIds.includes(ideaId)) return { groupId: group.id, ideaId, createdGroup: false, added: false };
      if (group) {
        if (group.status === 'consumed') await store.fermentation.reopenGroup(group.id);
        await store.fermentation.addIdea(group.id, ideaId);
        return { groupId: group.id, ideaId, createdGroup: false, added: true, previousGroup: group };
      }
      const created = await store.fermentation.createGroup({ title: normalized, ideaIds: [ideaId] });
      return { groupId: created.id, ideaId, createdGroup: true, added: true };
    });
  }
  const idea = await store.ideas.get(ideaId);
  if (!idea) throw new Error('Idea not found');
  const groups = await store.fermentation.listGroups();
  for (const group of groups) {
    if (group.status !== 'collecting') continue;
    if (group.ideaIds.includes(ideaId)) return { groupId: group.id, ideaId, createdGroup: false };
    const groupIdeas = await Promise.all(group.ideaIds.map((id) => store.ideas.get(id)));
    if (groupIdeas.some((candidate) => candidate && related(idea, candidate))) {
      await store.fermentation.addIdea(group.id, ideaId);
      return { groupId: group.id, ideaId, createdGroup: false };
    }
  }
  const group = await store.fermentation.createGroup({ title: idea.tags[0] ?? idea.content.slice(0, 24), ideaIds: [ideaId] });
  return { groupId: group.id, ideaId, createdGroup: true };
}

export async function undoFermentationAdd(store: Store, undo: FermentationUndo): Promise<void> {
  if (undo.added === false) return;
  await store.transaction(async () => {
  const group = await store.fermentation.removeIdea(undo.groupId, undo.ideaId);
  if (undo.createdGroup && group?.ideaIds.length === 0) await store.fermentation.deleteGroup(undo.groupId);
  const previous = undo.previousGroup;
  if (previous?.status === 'consumed' && previous.draftId && group?.ideaIds.length === previous.ideaIds.length && previous.ideaIds.every((id) => group.ideaIds.includes(id))) {
    await store.fermentation.restoreCompletedGroup(undo.groupId, previous.draftId);
  }
  });
}

export async function processEligibleFermentation({
  store, api, onGenerated, now = Date.now(), forceGroupId,
}: {
  store: Store; api: DraftGenerationApi; onGenerated?: (draft: Draft) => void; now?: number; forceGroupId?: string;
}): Promise<Draft[]> {
  const rules = await getFermentationRules(store);
  if (!rules.enabled && !forceGroupId) return [];
  const groups = await store.fermentation.listGroups();
  const created: Draft[] = [];
  for (const group of groups.filter((candidate) => !forceGroupId || candidate.id === forceGroupId)) {
    if (group.status === 'consumed' || group.ideaIds.length < (forceGroupId ? 1 : rules.threshold)) continue;
    const claimed = await store.fermentation.claimGroup(group.id, now - 15 * 60 * 1000);
    if (!claimed) continue;
    try {
      const ideas = (await Promise.all(claimed.ideaIds.map((ideaId) => store.ideas.get(ideaId)))).filter((idea): idea is Idea => Boolean(idea));
      if (ideas.length < (forceGroupId ? 1 : rules.threshold)) { await store.fermentation.releaseGroup(group.id, claimed.updatedAt); continue; }
      const draft = await generateDraft({
        store, api, task: 'fermentation', text: `分类：${claimed.title}\n\n${ideas.map((idea) => idea.content).join('\n\n')}`,
        sourceIdeaIds: ideas.map((idea) => idea.id), sourceFermentationId: group.id,
        saveDraft: (input) => store.transaction(async () => {
          const saved = await store.drafts.create(input);
          const completed = await store.fermentation.completeGroup(group.id, saved.id, claimed.updatedAt);
          if (!completed) throw new Error('Fermentation group changed before save');
          return saved;
        }),
      });
      created.push(draft);
      onGenerated?.(draft);
    } catch (error) {
      await store.fermentation.releaseGroup(group.id, claimed.updatedAt);
      throw error;
    }
  }
  return created;
}
