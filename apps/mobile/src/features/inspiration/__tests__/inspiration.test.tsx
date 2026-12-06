import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../../app/App';
import { createSqliteDataStore, type SqliteDriver } from '../../../data/db';
import type { DraftGenerationApi } from '../../ai/generationService';

describe('inspiration workflow', () => {
  let folder: string;
  let connection: DatabaseSync;
  let store: ReturnType<typeof createSqliteDataStore>;
  let onCreate: (ideaId: string) => void;

  beforeEach(async () => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (this: HTMLDialogElement) {
      this.open = true;
    });
    folder = await mkdtemp(join(tmpdir(), 'connect-dots-ui-'));
    connection = new DatabaseSync(join(folder, 'ui.sqlite'));
    const driver: SqliteDriver = {
      execute: async (sql, values = []) => { connection.prepare(sql).run(...values as never[]); },
      query: async (sql, values = []) => connection.prepare(sql).all(...values as never[]) as Record<string, unknown>[],
      transaction: async (operation) => { connection.exec('BEGIN'); try { const result = await operation(); connection.exec('COMMIT'); return result; } catch (error) { connection.exec('ROLLBACK'); throw error; } },
      close: async () => connection.close(),
    };
    store = createSqliteDataStore(driver);
    await store.migrate();
    onCreate = vi.fn();
  });

  afterEach(async () => { await store.close(); await rm(folder, { recursive: true, force: true }); });

  it('opens directly to inspiration with the same four-tab navigation', async () => {
    render(<App store={store} onCreate={onCreate} />);

    expect(await screen.findByRole('heading', { name: '灵感', level: 2 })).toBeInTheDocument();
    const navigation = screen.getByRole('navigation', { name: '主导航' });
    expect(within(navigation).getAllByRole('button').map((button) => button.textContent)).toEqual(['灵感', '笔记', '计划', '我的']);
    expect(screen.queryByText(/新手引导|欢迎使用/)).not.toBeInTheDocument();
    for (const [label, heading] of [['笔记', '笔记'], ['计划', '计划'], ['我的', '我的']]) {
      fireEvent.click(within(navigation).getByRole('button', { name: label }));
      expect(await screen.findByRole('heading', { name: heading, level: 2 })).toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: '主导航' })).toBeInTheDocument();
    }
  });

  it('saves a quick idea and exposes create and fermentation actions on its card', async () => {
    render(<App store={store} onCreate={onCreate} />);
    fireEvent.change(await screen.findByRole('textbox', { name: '快速记录灵感' }), { target: { value: '加班回家后，十分钟也能做一点自己的事。' } });
    fireEvent.click(screen.getByRole('button', { name: '记录灵感' }));

    const card = await screen.findByRole('article', { name: /加班回家后/ });
    const idea = (await store.ideas.list())[0];
    fireEvent.click(within(card).getByRole('button', { name: '创作' }));
    expect(onCreate).toHaveBeenCalledWith(idea.id);
    fireEvent.click(within(card).getByRole('button', { name: '发酵' }));
    const dialog = await screen.findByRole('dialog', { name: '选择发酵标签' });
    expect(within(dialog).getByRole('button', { name: '加入发酵' })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('textbox', { name: '发酵标签' }), { target: { value: '下班之后' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '加入发酵' }));
    await waitFor(() => expect(connection.prepare('SELECT COUNT(*) AS count FROM fermentation_groups').get()?.count).toBe(1));
    const toast = screen.getByRole('status');
    expect(toast.textContent).toBe('已加入发酵');
    expect(within(toast).queryByRole('button')).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: '发酵' }));
    const reopenedDialog = await screen.findByRole('dialog');
    expect(await within(reopenedDialog).findByRole('option', { name: '下班之后' })).toBeInTheDocument();
    fireEvent.click(within(reopenedDialog).getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await store.fermentation.listGroups()).toHaveLength(1);
    expect(await store.ideas.get(idea.id)).toMatchObject({ content: '加班回家后，十分钟也能做一点自己的事。' });
  });

  it('opens an idea for editing and removes it only after confirmation', async () => {
    const idea = await store.ideas.create({ content: '先记录的想法', tags: [] });
    render(<App store={store} onCreate={onCreate} />);
    fireEvent.click(await screen.findByRole('button', { name: /先记录的想法/ }));

    const editor = await screen.findByRole('textbox', { name: '编辑灵感' });
    fireEvent.change(editor, { target: { value: '编辑后的想法' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    expect(await screen.findByRole('article', { name: /编辑后的想法/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /编辑后的想法/ }));
    fireEvent.click(await screen.findByRole('button', { name: '删除灵感' }));
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }));
    await waitFor(async () => expect(await store.ideas.get(idea.id)).toBeNull());
  });

  it('shows the locally saved draft as a note card before the editor', async () => {
    const idea = await store.ideas.create({ content: '有十分钟也可以开始写作', tags: [] });
    const generationApi: DraftGenerationApi = { generate: async () => '标题：先写十分钟\n正文：先从很小的一步开始。' };
    render(<App store={store} generationApi={generationApi} />);
    const card = await screen.findByRole('article', { name: /有十分钟也可以开始写作/ });
    fireEvent.click(within(card).getByRole('button', { name: '创作' }));

    const note = await screen.findByRole('button', { name: /先写十分钟/ });
    expect(note).toHaveTextContent('先从很小的一步开始。');
    expect(screen.getByRole('heading', { name: '笔记', level: 2 })).toBeInTheDocument();
    fireEvent.click(note);
    expect(await screen.findByRole('heading', { name: '笔记编辑', level: 2 })).toBeInTheDocument();
    expect(await store.drafts.list()).toMatchObject([{ title: '先写十分钟', sourceIdeaIds: [idea.id], body: '先从很小的一步开始。' }]);
    expect(screen.getByRole('button', { name: '复制笔记' })).toBeInTheDocument();
  });

  it('keeps the original idea visible when AI generation fails', async () => {
    const idea = await store.ideas.create({ content: 'AI 不可用时也要保留', tags: [] });
    const generationApi: DraftGenerationApi = { generate: async () => { throw new Error('AI_UNAVAILABLE'); } };
    render(<App store={store} generationApi={generationApi} />);
    const card = await screen.findByRole('article', { name: /AI 不可用时也要保留/ });
    fireEvent.click(within(card).getByRole('button', { name: '创作' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('AI 服务暂时不可用，已保留本地内容');
    expect(await store.ideas.get(idea.id)).toMatchObject({ content: 'AI 不可用时也要保留' });
  });
});
