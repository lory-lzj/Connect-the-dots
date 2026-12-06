import type { getDatabase } from '../../data/db';
import type { Draft, PlanEntry, WeeklyPlan } from '../../data/types';
import type { DraftGenerationApi } from '../ai/generationService';
import { generateDraft } from '../ai/generationService';

type Store = Awaited<ReturnType<typeof getDatabase>>;
export type WeeklySnapshot = { plan: WeeklyPlan; entries: PlanEntry[]; goal: number; publishedCount: number; draftCount: number; remaining: number };

export function getWeekStart(date: Date): string {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (local.getDay() + 6) % 7;
  local.setDate(local.getDate() - daysSinceMonday);
  return `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
}

export async function saveWeeklyGoal(store: Store, goal: number, date = new Date()): Promise<WeeklyPlan> {
  if (!Number.isInteger(goal) || goal < 1 || goal > 14) throw new Error('每周目标需设置为 1 到 14 篇');
  const weekStart = getWeekStart(date);
  const existing = await store.plans.getByWeek(weekStart);
  return store.plans.save({ weekStart, goal, autoFillEnabled: existing?.autoFillEnabled ?? false });
}

export async function getWeeklySnapshot(store: Store, date = new Date()): Promise<WeeklySnapshot> {
  const weekStart = getWeekStart(date);
  const plan = await store.plans.getByWeek(weekStart) ?? await store.plans.save({ weekStart, goal: 3, autoFillEnabled: false });
  const entries = await store.plans.listEntries(plan.id);
  const publishedCount = entries.filter((entry) => entry.status === 'published').length;
  const draftCount = entries.filter((entry) => entry.status === 'draft').length;
  return { plan, entries, goal: plan.goal, publishedCount, draftCount, remaining: Math.max(0, plan.goal - publishedCount - draftCount) };
}

export async function addDraftToPlan(store: Store, plan: WeeklyPlan, draftId: string): Promise<PlanEntry> {
  if ((await store.plans.listEntries(plan.id)).some((entry) => entry.draftId === draftId)) throw new Error('这篇笔记已在本周计划中');
  const draft = await store.drafts.get(draftId);
  if (!draft) throw new Error('找不到这篇笔记');
  return store.plans.addEntry(plan.id, draft);
}

export async function markPlanEntryPublished(store: Store, entryId: string, published: boolean): Promise<PlanEntry> {
  const entry = await store.plans.setEntryStatus(entryId, published ? 'published' : 'draft');
  if (!entry) throw new Error('找不到计划条目');
  return entry;
}

export async function setWeeklyAutoFill(store: Store, enabled: boolean, date = new Date()): Promise<WeeklyPlan> {
  const current = await getWeeklySnapshot(store, date);
  return store.plans.save({ weekStart: current.plan.weekStart, goal: current.goal, autoFillEnabled: enabled });
}

export async function checkAndFillWeek({ store, api, now = new Date(), onGenerated }: {
  store: Store; api: DraftGenerationApi; now?: Date; onGenerated?: (draft: Draft) => void;
}): Promise<Draft[]> {
  if (now.getDay() !== 0) return [];
  const snapshot = await getWeeklySnapshot(store, now);
  if (!snapshot.plan.autoFillEnabled || snapshot.remaining <= 0) return [];
  const claimed = await store.plans.claimAutoFill(snapshot.plan.id, snapshot.plan.weekStart, now.getTime());
  if (!claimed) return [];
  try {
    const ideas = (await store.ideas.list()).slice(0, 12);
    const existingDrafts = await store.drafts.list();
    const text = ideas.map((idea) => idea.content).join('\n') || existingDrafts.map((draft) => `${draft.title}\n${draft.body}`).join('\n');
    if (!text.trim()) { await store.plans.releaseAutoFill(snapshot.plan.id, snapshot.plan.weekStart); return []; }
    const draft = await generateDraft({
      store, api, task: 'weekly-fill', text, sourceIdeaIds: ideas.map((idea) => idea.id), sourcePlanId: snapshot.plan.id,
      instruction: '用户本周的发布目标还有空缺，请基于提供的历史素材写一篇补充笔记。不要虚构个人经历。只生成可编辑草稿，不要发布。',
      saveDraft: (input) => store.transaction(async () => {
        const saved = await store.drafts.create(input);
        await store.plans.addEntry(snapshot.plan.id, saved);
        if (!await store.plans.completeAutoFill(snapshot.plan.id, snapshot.plan.weekStart)) throw new Error('Weekly fill claim expired before the draft was saved');
        return saved;
      }),
    });
    onGenerated?.(draft);
    return [draft];
  } catch (error) {
    await store.plans.releaseAutoFill(snapshot.plan.id, snapshot.plan.weekStart);
    throw error;
  }
}
