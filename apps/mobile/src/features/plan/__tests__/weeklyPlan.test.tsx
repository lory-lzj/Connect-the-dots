import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftGenerationApi } from '../../ai/generationService';
import { createTestStore } from '../../../test/createTestStore';
import { addDraftToPlan, checkAndFillWeek, getWeekStart, getWeeklySnapshot, markPlanEntryPublished, saveWeeklyGoal, setWeeklyAutoFill } from '../weeklyPlanService';
import AutoFillConsent from '../AutoFillConsent';
import WeeklyPlanHome from '../WeeklyPlanHome';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { WeeklySnapshot } from '../weeklyPlanService';

afterEach(cleanup);

describe('weekly publishing plan', () => {
  let fixture: Awaited<ReturnType<typeof createTestStore>>;
  beforeEach(async () => { fixture = await createTestStore(); });
  afterEach(async () => { await fixture.close(); });

  it('tracks weekly goal progress from user-marked publications and linked drafts', async () => {
    const date = new Date('2026-11-25T12:00:00');
    const plan = await saveWeeklyGoal(fixture.store, 3, date);
    const first = await fixture.store.drafts.create({ title: '第一篇', body: '草稿一', sourceIdeaIds: [], status: 'draft' });
    const second = await fixture.store.drafts.create({ title: '第二篇', body: '草稿二', sourceIdeaIds: [], status: 'draft' });
    const publishedEntry = await addDraftToPlan(fixture.store, plan, first.id);
    await markPlanEntryPublished(fixture.store, publishedEntry.id, true);
    await addDraftToPlan(fixture.store, plan, second.id);

    expect(await getWeeklySnapshot(fixture.store, date)).toMatchObject({ goal: 3, publishedCount: 1, draftCount: 1, remaining: 1 });
    expect((await fixture.store.drafts.get(first.id))?.status).toBe('published');
  });

  it('uses Monday as the stable start date of the local calendar week', () => {
    expect(getWeekStart(new Date('2026-11-29T18:00:00'))).toBe('2026-11-23');
    expect(getWeekStart(new Date('2026-11-23T00:01:00'))).toBe('2026-11-23');
  });

  it('does not call AI before Sunday or before explicit automatic-fill consent', async () => {
    const sunday = new Date(2026, 10, 29, 12);
    const plan = await saveWeeklyGoal(fixture.store, 2, sunday);
    await fixture.store.ideas.create({ content: '过去的灵感素材', tags: [] });
    const generate = vi.fn(async () => '标题：补充笔记\n正文：来自旧素材。');
    await setWeeklyAutoFill(fixture.store, false, sunday);

    expect(await checkAndFillWeek({ store: fixture.store, api: { generate }, now: new Date(2026, 10, 28, 12) })).toEqual([]);
    expect(await checkAndFillWeek({ store: fixture.store, api: { generate }, now: sunday })).toEqual([]);
    expect((await fixture.store.plans.get(plan.id))?.autoFillEnabled).toBe(false);
    expect(generate).not.toHaveBeenCalled();
  });

  it('fills at most one weekly gap per week and links its draft to historical material', async () => {
    const sunday = new Date(2026, 10, 29, 12);
    const plan = await saveWeeklyGoal(fixture.store, 2, sunday);
    const idea = await fixture.store.ideas.create({ content: '过去一直没有时间写的灵感', tags: ['职场'] });
    await setWeeklyAutoFill(fixture.store, true, sunday);
    const generate = vi.fn(async () => '标题：把灵感写下来\n正文：给过去的想法一个出口。');
    const notify = vi.fn();

    const first = await checkAndFillWeek({ store: fixture.store, api: { generate }, now: sunday, onGenerated: notify });
    const repeated = await checkAndFillWeek({ store: fixture.store, api: { generate }, now: sunday, onGenerated: notify });

    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ sourcePlanId: plan.id, sourceIdeaIds: [idea.id], status: 'draft' });
    expect(repeated).toEqual([]);
    expect(await fixture.store.drafts.list()).toHaveLength(1);
    expect(await fixture.store.plans.listEntries(plan.id)).toHaveLength(1);
    expect(notify).toHaveBeenCalledWith(first[0]);
    expect(generate).toHaveBeenCalledOnce();
  });

  it('does not create a duplicate on concurrent final-day checks and can retry after AI failure', async () => {
    const sunday = new Date(2026, 10, 29, 12);
    await saveWeeklyGoal(fixture.store, 2, sunday);
    await fixture.store.ideas.create({ content: '保存下来的旧想法', tags: [] });
    await setWeeklyAutoFill(fixture.store, true, sunday);
    await expect(checkAndFillWeek({ store: fixture.store, api: { generate: async () => { throw new Error('AI_UNAVAILABLE'); } }, now: sunday })).rejects.toThrow('AI_UNAVAILABLE');
    expect(await fixture.store.drafts.list()).toHaveLength(0);

    let finish!: (value: string) => void;
    const response = new Promise<string>((resolve) => { finish = resolve; });
    const generate: DraftGenerationApi['generate'] = vi.fn(() => response);
    const one = checkAndFillWeek({ store: fixture.store, api: { generate }, now: sunday });
    const two = checkAndFillWeek({ store: fixture.store, api: { generate }, now: sunday });
    await vi.waitFor(() => expect(generate).toHaveBeenCalledOnce());
    finish('标题：本周补充\n正文：将旧灵感整理成草稿。');
    const results = await Promise.all([one, two]);
    expect(results.flat()).toHaveLength(1);
    expect(await fixture.store.drafts.list()).toHaveLength(1);
  });

  it('recovers an abandoned weekly generation claim after its lease expires', async () => {
    const sunday = new Date(2026, 10, 29, 12);
    const plan = await saveWeeklyGoal(fixture.store, 2, sunday);
    await fixture.store.ideas.create({ content: '旧任务素材', tags: [] });
    await setWeeklyAutoFill(fixture.store, true, sunday);
    const claimed = await fixture.store.plans.claimAutoFill(plan.id, plan.weekStart, sunday.getTime() - 20 * 60 * 1000);
    expect(claimed).toBe(true);

    const recovered = await checkAndFillWeek({ store: fixture.store, api: { generate: async () => '标题：恢复的任务\n正文：系统重启后继续。' }, now: sunday });

    expect(recovered).toHaveLength(1);
    expect((await fixture.store.plans.get(plan.id))?.lastAutoFillWeek).toBe(plan.weekStart);
  });
});

describe('weekly plan screens', () => {
  const snapshot: WeeklySnapshot = {
    plan: { id: 'plan-1', weekStart: '2026-11-23', goal: 3, autoFillEnabled: false, lastAutoFillWeek: null },
    entries: [], goal: 3, publishedCount: 0, draftCount: 0, remaining: 3,
  };

  it('requires explicit content-transfer acknowledgment before enabling weekly auto fill', () => {
    const onChange = vi.fn(async () => {});
    render(<AutoFillConsent enabled={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: '开启自动补稿' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('历史灵感');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '确认开启' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('shows distinct published progress, draft state, goal saving, and add-to-plan actions', () => {
    const onSaveGoal = vi.fn(async () => {});
    const onAddDraft = vi.fn(async () => {});
    const populated: WeeklySnapshot = {
      ...snapshot,
      entries: [{ id: 'entry-1', weeklyPlanId: 'plan-1', title: '已发布文章', status: 'published', draftId: 'draft-1', publishedAt: 1 }],
      publishedCount: 1, draftCount: 0, remaining: 2,
    };
    const available = { id: 'draft-2', title: '待发布草稿', body: '正文', sourceIdeaIds: [], sourceFermentationId: null, sourceTopicId: null, sourcePlanId: null, styleProfileId: null, identitySnapshot: null, status: 'draft' as const, createdAt: 1, updatedAt: 1 };
    render(<WeeklyPlanHome snapshot={populated} drafts={[available]} onSaveGoal={onSaveGoal} onAddDraft={onAddDraft} onTogglePublished={async () => {}} onOpenDraft={() => {}} onSetAutoFill={async () => {}} />);
    expect(screen.getByText(/已发布 1 篇 · 草稿 0 篇 · 还差 2 篇/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '加入本周计划' }));
    expect(onAddDraft).toHaveBeenCalledWith('draft-2');
    fireEvent.change(screen.getByRole('spinbutton', { name: '每周计划发布篇数' }), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: '保存目标' }));
    expect(onSaveGoal).toHaveBeenCalledWith(4);
  });
});
