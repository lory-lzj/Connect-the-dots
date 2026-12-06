import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GenerationRequest } from '@connect/contracts';
import App from '../../../app/App';
import { createTestStore } from '../../../test/createTestStore';
import type { DraftGenerationApi } from '../../ai/generationService';
import { saveWeeklyGoal, setWeeklyAutoFill } from '../weeklyPlanService';

afterEach(cleanup);

describe('weekly plan app resume', () => {
  it('checks an opted-in weekly gap when the app opens on Sunday and reports the saved draft', async () => {
    const fixture = await createTestStore();
    const previousDate = new Date();
    vi.setSystemTime(new Date('2026-11-29T12:00:00'));
    try {
      const now = new Date();
      await saveWeeklyGoal(fixture.store, 2, now);
      const idea = await fixture.store.ideas.create({ content: '之前记录但还没写出来的灵感', tags: [] });
      await setWeeklyAutoFill(fixture.store, true, now);
      const generate = vi.fn(async (request: GenerationRequest) => {
        expect(request.task).toBe('weekly-fill');
        return '标题：给旧灵感一个出口\n正文：把记下的想法整理成一篇草稿。';
      });
      const api: DraftGenerationApi = { generate };
      render(<App store={fixture.store} generationApi={api} />);

      expect(await screen.findByRole('status')).toHaveTextContent('笔记已生成');
      await waitFor(async () => expect(await fixture.store.drafts.list()).toHaveLength(1));
      expect(await fixture.store.drafts.list()).toMatchObject([{ sourcePlanId: expect.any(String), sourceIdeaIds: [idea.id] }]);
      expect(await fixture.store.plans.listEntries((await fixture.store.plans.getByWeek('2026-11-23'))!.id)).toHaveLength(1);
      const mainNavigation = within(screen.getByRole('navigation', { name: '主导航' }));
      fireEvent.click(mainNavigation.getByRole('button', { name: '笔记' }));
      const note = await screen.findByRole('button', { name: /给旧灵感一个出口/ });
      expect(note).toHaveTextContent('把记下的想法整理成一篇草稿。');
      expect(generate).toHaveBeenCalledOnce();
    } finally {
      vi.setSystemTime(previousDate);
      await fixture.close();
    }
  });
});
