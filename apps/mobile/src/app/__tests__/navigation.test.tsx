import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import App from '../App';
import { createTestStore } from '../../test/createTestStore';

afterEach(cleanup);

function navigation() {
  return within(screen.getByRole('navigation', { name: '主导航' }));
}

it('shows the four main destinations and all three notes sections in order', async () => {
  const fixture = await createTestStore();
  try {
    render(<App store={fixture.store} />);
    expect(navigation().getAllByRole('button').map((button) => button.textContent)).toEqual(['灵感', '笔记', '计划', '我的']);
    fireEvent.click(navigation().getByRole('button', { name: '笔记' }));
    expect(screen.getByRole('heading', { name: '笔记' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: '笔记分类' })).getAllByRole('button').map((button) => button.textContent)).toEqual(['笔记', '发酵', '主题']);
  } finally {
    await fixture.close();
  }
});

it('opens each of the six personal settings in its own page', async () => {
  const fixture = await createTestStore();
  try {
    render(<App store={fixture.store} />);
    fireEvent.click(navigation().getByRole('button', { name: '我的' }));
    const pages = ['发酵规则', '我的身份', '添加风格样本', '我的文案样本', '已保存的风格', '数据备份与恢复'];
    for (const page of pages) {
      fireEvent.click(screen.getByRole('button', { name: page }));
      expect(screen.getByRole('heading', { name: page, level: 2 })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '添加风格样本' })).not.toBeInTheDocument();
      expect(screen.queryByText(/AI 服务说明/)).not.toBeInTheDocument();
      expect(navigation().getByRole('button', { name: '我的' })).toHaveAttribute('aria-current', 'page');
      fireEvent.click(screen.getByRole('button', { name: '返回我的' }));
    }
  } finally {
    await fixture.close();
  }
});

it('opens a persisted draft through its title and excerpt card', async () => {
  const fixture = await createTestStore();
  try {
    await fixture.store.drafts.create({ title: '本机笔记', body: '已经保存的一段正文。', sourceIdeaIds: [], status: 'draft' });
    render(<App store={fixture.store} />);
    fireEvent.click(navigation().getByRole('button', { name: '笔记' }));
    const card = await screen.findByRole('button', { name: /本机笔记/ });
    expect(card).toHaveTextContent('已经保存的一段正文。');
    fireEvent.click(card);
    expect(screen.getByRole('heading', { name: '笔记编辑' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /返回/ }));
    expect(screen.getByRole('button', { name: /本机笔记/ })).toBeInTheDocument();
  } finally {
    await fixture.close();
  }
});
