import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FermentationHome from '../FermentationHome';
import type { FermentationGroup, Idea } from '../../../data/types';

const group: FermentationGroup = { id: 'group-1', title: '职场日常', ideaIds: ['idea-1', 'idea-2'], status: 'collecting', draftId: null, createdAt: 1, updatedAt: 1 };
const ideas: Idea[] = [
  { id: 'idea-1', content: '加班后的散步', tags: ['职场'], createdAt: 1, updatedAt: 1 },
  { id: 'idea-2', content: '下班后的休息', tags: ['职场'], createdAt: 2, updatedAt: 2 },
];
afterEach(cleanup);

describe('fermentation workspace', () => {
  it('shows grouped ideas, threshold progress, and group-specific generation actions', () => {
    const onGenerate = vi.fn();
    const onRemoveIdea = vi.fn();
    render(<FermentationHome groups={[group]} ideas={ideas} threshold={3} onGenerate={onGenerate} onRemoveIdea={onRemoveIdea} onOpenDraft={() => {}} />);

    const card = screen.getByRole('article', { name: '职场日常' });
    expect(within(card).getByText('2 / 3 条灵感')).toBeInTheDocument();
    expect(within(card).getByText('加班后的散步')).toBeInTheDocument();
    expect(within(card).getByText('下班后的休息')).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: '生成笔记' }));
    expect(onGenerate).toHaveBeenCalledWith('group-1');
    fireEvent.click(within(card).getByRole('button', { name: '移除灵感：加班后的散步' }));
    expect(onRemoveIdea).toHaveBeenCalledWith('group-1', 'idea-1');
  });

  it('opens a completed local draft from its consumed fermentation group', () => {
    const consumed = { ...group, status: 'consumed' as const, draftId: 'draft-7' };
    const onOpenDraft = vi.fn();
    render(<FermentationHome groups={[consumed]} ideas={ideas} threshold={3} onGenerate={() => {}} onRemoveIdea={() => {}} onOpenDraft={onOpenDraft} />);

    fireEvent.click(screen.getByRole('button', { name: '查看已生成笔记' }));
    expect(onOpenDraft).toHaveBeenCalledWith('draft-7');
    expect(screen.getByText('已生成笔记')).toBeInTheDocument();
  });
});
