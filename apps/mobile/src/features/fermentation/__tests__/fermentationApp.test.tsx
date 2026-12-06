import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../../app/App';
import { createTestStore } from '../../../test/createTestStore';
import type { DraftGenerationApi } from '../../ai/generationService';

afterEach(cleanup);

describe('fermentation app flow', () => {
  it('lets the user manually generate a one-idea group while automatic fermentation is off', async () => {
    const fixture = await createTestStore();
    try {
      const idea = await fixture.store.ideas.create({ content: '下班后的一个小发现', tags: ['职场'] });
      const group = await fixture.store.fermentation.createGroup({ title: '职场灵感', ideaIds: [idea.id] });
      const generate = vi.fn(async () => '标题：下班后的发现\n正文：先把这个念头记下来。');
      const generationApi: DraftGenerationApi = { generate };
      render(<App store={fixture.store} generationApi={generationApi} />);

      fireEvent.click(await screen.findByRole('button', { name: '笔记' }));
      fireEvent.click(within(screen.getByRole('navigation', { name: '笔记分类' })).getByRole('button', { name: '发酵' }));
      const card = await screen.findByRole('article', { name: '职场灵感' });
      fireEvent.click(within(card).getByRole('button', { name: '生成笔记' }));

      await waitFor(() => expect(generate).toHaveBeenCalledOnce());
      await waitFor(async () => expect(await fixture.store.drafts.list()).toHaveLength(1));
      const note = await screen.findByRole('button', { name: /下班后的发现/ });
      expect(note).toHaveTextContent('先把这个念头记下来。');
      fireEvent.click(note);
      expect(await screen.findByRole('heading', { name: '笔记编辑', level: 2 })).toBeInTheDocument();
      expect(await fixture.store.drafts.list()).toMatchObject([{ sourceIdeaIds: [idea.id], sourceFermentationId: group.id }]);
      expect((await fixture.store.fermentation.getGroup(group.id))?.status).toBe('consumed');
    } finally {
      await fixture.close();
    }
  });
});
