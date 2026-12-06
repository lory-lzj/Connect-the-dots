import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GenerationRequest } from '@connect/contracts';
import App from '../../../app/App';
import { createTestStore } from '../../../test/createTestStore';
import type { DraftGenerationApi } from '../../ai/generationService';

afterEach(cleanup);

describe('topic app flow', () => {
  it('creates a locally linked draft directly from a recommended angle', async () => {
    const fixture = await createTestStore();
    try {
      const idea = await fixture.store.ideas.create({ content: '加班后恢复精力的办法', tags: ['职场'] });
      const generate = vi.fn(async (request: GenerationRequest) => request.task === 'topic-angles'
        ? JSON.stringify([{ title: '下班后的精力恢复', angles: ['试试十分钟散步'] }])
        : '标题：十分钟散步的作用\n正文：从短暂离开屏幕开始。');
      const api: DraftGenerationApi = { generate };
      render(<App store={fixture.store} generationApi={api} />);

      fireEvent.click(await screen.findByRole('button', { name: '笔记' }));
      fireEvent.click(within(screen.getByRole('navigation', { name: '笔记分类' })).getByRole('button', { name: '主题' }));
      const recommendation = await screen.findByRole('article', { name: '下班后的精力恢复' });
      expect(screen.queryByRole('button', { name: /收藏/ })).not.toBeInTheDocument();
      expect(within(recommendation).getByText('参考灵感（1 条）')).toBeInTheDocument();
      fireEvent.click(within(recommendation).getByRole('button', { name: '用这个角度创作' }));
      fireEvent.click(await screen.findByRole('button', { name: /十分钟散步的作用/ }));

      expect(await screen.findByRole('heading', { name: '笔记编辑', level: 2 })).toBeInTheDocument();
      expect(await fixture.store.topics.list()).toMatchObject([{ title: '下班后的精力恢复', sourceIdeaIds: [idea.id], saved: false }]);
      expect(await fixture.store.drafts.list()).toMatchObject([{ title: '十分钟散步的作用', sourceTopicId: expect.any(String), sourceIdeaIds: [idea.id] }]);
      expect(generate).toHaveBeenCalledTimes(2);
    } finally {
      await fixture.close();
    }
  });
});
