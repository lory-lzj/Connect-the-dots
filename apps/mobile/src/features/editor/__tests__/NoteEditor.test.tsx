import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NoteEditor from '../NoteEditor';
import type { Draft } from '../../../data/types';

const draft: Draft = {
  id: 'draft-1', title: '原始标题', body: '原始正文', sourceIdeaIds: ['idea-1'], sourceFermentationId: null,
  sourceTopicId: null, sourcePlanId: null, styleProfileId: null, identitySnapshot: null,
  status: 'draft', createdAt: 1, updatedAt: 1,
};

afterEach(cleanup);

describe('note editor', () => {
  it('saves edits to both title and body', async () => {
    const onSave = vi.fn(async () => {});
    render(<NoteEditor draft={draft} onSave={onSave} onRegenerate={async () => draft} copyText={async () => {}} onBack={() => {}} />);

    fireEvent.change(screen.getByRole('textbox', { name: '笔记标题' }), { target: { value: '改过的标题' } });
    fireEvent.change(screen.getByRole('textbox', { name: '笔记正文' }), { target: { value: '改过的正文' } });
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('改过的标题', '改过的正文'));
  });

  it('copies the current edited note text without publishing it', async () => {
    const copyText = vi.fn(async () => {});
    render(<NoteEditor draft={draft} onSave={async () => {}} onRegenerate={async () => draft} copyText={copyText} onBack={() => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: '笔记正文' }), { target: { value: '准备复制的内容' } });
    fireEvent.click(screen.getByRole('button', { name: '复制笔记' }));

    await waitFor(() => expect(copyText).toHaveBeenCalledWith('原始标题\n\n准备复制的内容'));
    expect(screen.queryByRole('button', { name: '发布' })).not.toBeInTheDocument();
  });

  it('replaces the editor text only after regeneration succeeds', async () => {
    const regenerate = vi.fn(async () => ({ ...draft, title: '新标题', body: '新正文' }));
    render(<NoteEditor draft={draft} onSave={async () => {}} onRegenerate={regenerate} copyText={async () => {}} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '重新生成' }));

    await waitFor(() => expect(screen.getByRole('textbox', { name: '笔记正文' })).toHaveValue('新正文'));
    expect(screen.getByRole('textbox', { name: '笔记标题' })).toHaveValue('新标题');
  });
});
