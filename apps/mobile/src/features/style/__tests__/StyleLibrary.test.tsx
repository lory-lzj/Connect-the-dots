import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StyleLibrary from '../StyleLibrary';
import type { StyleProfile, StyleSample } from '../../../data/types';

const samples: StyleSample[] = [{ id: 'sample-1', sourceType: 'text', content: '我更喜欢写真实的工作感受。', url: null, note: '', createdAt: 1 }];
const profiles: StyleProfile[] = [{ id: 'style-1', name: '直接表达', description: '短句，不夸张', createdAt: 1, updatedAt: 1 }];
afterEach(cleanup);

describe('writing style library', () => {
  it('keeps an inaccessible link sample and saves pasted text into that sample', async () => {
    const onReadUrl = vi.fn(async () => ({ id: 'url-sample-2', content: null }));
    const onSavePastedText = vi.fn(async () => {});
    render(<StyleLibrary samples={samples} profiles={profiles} activeStyleProfileId="style-1"
      onAddText={async () => {}} onReadUrl={onReadUrl} onSavePastedText={onSavePastedText}
      onDeleteSample={async () => {}} onExtractStyle={async () => '直接、简洁'}
      onSaveStyle={async (name, description) => ({ ...profiles[0]!, name, description })}
      onSelectStyle={async () => {}} onDeleteStyle={async () => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: '参考链接' }), { target: { value: 'https://example.org/post' } });
    fireEvent.click(screen.getByRole('button', { name: '读取链接' }));
    expect(await screen.findByText('链接暂时无法读取，可以粘贴文案原文。')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: '粘贴链接中的文案' }), { target: { value: '这是我复制出来的文案正文。' } });
    fireEvent.click(screen.getByRole('button', { name: '保存粘贴内容' }));

    await waitFor(() => expect(onSavePastedText).toHaveBeenCalledWith('url-sample-2', '这是我复制出来的文案正文。'));
  });

  it('extracts an editable style summary, saves it, and lets the user activate it', async () => {
    const onExtractStyle = vi.fn(async () => '克制，使用短句');
    const onSaveStyle = vi.fn(async (name: string, description: string) => ({ ...profiles[0]!, id: 'style-2', name, description }));
    const onSelectStyle = vi.fn(async () => {});
    const onTestStyle = vi.fn(async () => '试写出来的模仿预览');
    render(<StyleLibrary samples={samples} profiles={profiles} activeStyleProfileId="style-1"
      onAddText={async () => {}} onReadUrl={async () => ({ id: 'url-1', content: '原文' })}
      onSavePastedText={async () => {}} onDeleteSample={async () => {}}
      onExtractStyle={onExtractStyle} onSaveStyle={onSaveStyle} onSelectStyle={onSelectStyle} onDeleteStyle={async () => {}} onTestStyle={onTestStyle} />);

    fireEvent.click(screen.getByRole('button', { name: '提炼写作风格' }));
    expect(await screen.findByRole('textbox', { name: '风格描述' })).toHaveValue('克制，使用短句');
    fireEvent.change(screen.getByRole('textbox', { name: '风格名称' }), { target: { value: '我的日常口吻' } });
    fireEvent.click(screen.getByRole('button', { name: '保存风格' }));
    await waitFor(() => expect(onSaveStyle).toHaveBeenCalledWith('我的日常口吻', '克制，使用短句'));
    fireEvent.click(screen.getByRole('button', { name: /使用风格：直接表达/ }));
    expect(onSelectStyle).toHaveBeenCalledWith('style-1');
    fireEvent.change(screen.getByRole('textbox', { name: '风格测试内容：直接表达' }), { target: { value: '我今天有一些新的工作想法。' } });
    fireEvent.click(screen.getByRole('button', { name: '预览模仿效果：直接表达' }));
    expect(await screen.findByText('试写出来的模仿预览')).toBeInTheDocument();
    expect(onTestStyle).toHaveBeenCalledWith(profiles[0], '我今天有一些新的工作想法。');
  });
});
