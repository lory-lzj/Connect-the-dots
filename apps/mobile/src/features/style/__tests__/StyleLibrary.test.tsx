import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StyleLibrary from '../StyleLibrary';
import type { StyleProfile, StyleSample } from '../../../data/types';

const samples: StyleSample[] = [{ id: 'sample-1', sourceType: 'text', content: '我更喜欢写真实的工作感受。', url: null, note: '', createdAt: 1 }];
const profiles: StyleProfile[] = [{ id: 'style-1', name: '直接表达', description: '短句，不夸张', createdAt: 1, updatedAt: 1 }];
afterEach(cleanup);

describe('writing style library', () => {
  it('keeps failed link input and saves manually pasted text only after confirmation', async () => {
    const onReadUrl = vi.fn(async () => { throw new Error('链接暂时无法读取，可以粘贴文案原文。'); });
    const onSaveReference = vi.fn(async () => {});
    render(<StyleLibrary samples={samples} profiles={profiles} activeStyleProfileId="style-1"
      onAddText={async () => {}} onReadUrl={onReadUrl} onSaveReference={onSaveReference}
      onDeleteSample={async () => {}} onExtractStyle={async () => '直接、简洁'}
      onSaveStyle={async (name, description) => ({ ...profiles[0]!, name, description })}
      onSelectStyle={async () => {}} onDeleteStyle={async () => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: '参考链接' }), { target: { value: 'https://example.org/post' } });
    fireEvent.click(screen.getByRole('button', { name: '读取链接' }));
    expect(await screen.findByText('链接暂时无法读取，可以粘贴文案原文。')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '参考链接' })).toHaveValue('https://example.org/post');
    expect(onSaveReference).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: '粘贴链接中的文案' }), { target: { value: '这是我复制出来的文案正文。' } });
    fireEvent.click(screen.getByRole('button', { name: '保存粘贴内容' }));

    await waitFor(() => expect(onSaveReference).toHaveBeenCalledWith('https://example.org/post', '这是我复制出来的文案正文。'));
  });

  it('extracts an editable style summary, saves it, and lets the user activate it', async () => {
    const onExtractStyle = vi.fn(async () => '克制，使用短句');
    const onSaveStyle = vi.fn(async (name: string, description: string) => ({ ...profiles[0]!, id: 'style-2', name, description }));
    const onSelectStyle = vi.fn(async () => {});
    const onTestStyle = vi.fn(async () => '试写出来的模仿预览');
    render(<StyleLibrary samples={samples} profiles={profiles} activeStyleProfileId="style-1"
      onAddText={async () => {}} onReadUrl={async () => ({ url: 'https://example.org/post', content: '原文' })}
      onSaveReference={async () => {}} onDeleteSample={async () => {}}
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

  it('previews and edits extracted text before saving a single local sample', async () => {
    const onSaveReference = vi.fn(async () => {});
    render(<StyleLibrary section="添加风格样本" samples={[]} profiles={[]} activeStyleProfileId={null}
      onAddText={async () => {}} onReadUrl={async () => ({ url: 'https://example.org/post', content: '标题\n\n正文' })}
      onSaveReference={onSaveReference} onDeleteSample={async () => {}} onExtractStyle={async () => '短句'}
      onSaveStyle={async (name, description) => ({ ...profiles[0]!, name, description })} onSelectStyle={async () => {}} onDeleteStyle={async () => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: '参考链接' }), { target: { value: 'https://example.org/post' } });
    fireEvent.click(screen.getByRole('button', { name: '读取链接' }));
    expect(await screen.findByRole('textbox', { name: '读取结果' })).toHaveValue('标题\n\n正文');
    expect(onSaveReference).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: '读取结果' }), { target: { value: '校对后的正文' } });
    fireEvent.click(screen.getByRole('button', { name: '保存到我的文案样本' }));
    await waitFor(() => expect(onSaveReference).toHaveBeenCalledWith('https://example.org/post', '校对后的正文'));
    expect(onSaveReference).toHaveBeenCalledTimes(1);
  });

  it('filters empty samples before selecting five and saves a style for immediate use', async () => {
    const onExtractStyle = vi.fn(async () => '自然，短句');
    const onSaveStyle = vi.fn(async (name: string, description: string) => ({ ...profiles[0]!, name, description }));
    const values = ['', '一', '二', '三', '四', '五', '六'].map((content, i) => ({ ...samples[0]!, id: String(i), content }));
    render(<StyleLibrary section="我的文案样本" samples={values} profiles={[]} activeStyleProfileId={null}
      onAddText={async () => {}} onReadUrl={async () => ({ url: '', content: '' })} onSaveReference={async () => {}}
      onDeleteSample={async () => {}} onExtractStyle={onExtractStyle} onSaveStyle={onSaveStyle}
      onSelectStyle={async () => {}} onDeleteStyle={async () => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '提炼写作风格' }));
    expect(await screen.findByRole('textbox', { name: '风格描述' })).toHaveValue('自然，短句');
    expect(onExtractStyle).toHaveBeenCalledWith(['一', '二', '三', '四', '五']);
    fireEvent.click(screen.getByRole('button', { name: '保存并使用' }));
    await waitFor(() => expect(onSaveStyle).toHaveBeenCalledWith('我的写作风格', '自然，短句', true));
    expect(await screen.findByText('风格已保存并设为当前使用')).toBeInTheDocument();
  });
  it('allows editing a long saved sample and selecting a smaller analysis set', async () => {
    const onEditSample = vi.fn(async () => {});
    const props = { section: '我的文案样本' as const, samples: [{ ...samples[0]!, content: '长'.repeat(8001) }], profiles: [], activeStyleProfileId: null,
      onAddText: async () => {}, onReadUrl: async () => ({ url: '', content: '' }), onSaveReference: async () => {}, onEditSample,
      onDeleteSample: async () => {}, onExtractStyle: async () => '短句', onSaveStyle: async (name: string, description: string) => ({ ...profiles[0]!, name, description }), onSelectStyle: async () => {}, onDeleteStyle: async () => {} };
    render(<StyleLibrary {...props} />);
    fireEvent.click(screen.getByRole('button', { name: '编辑样本' }));
    fireEvent.change(screen.getByRole('textbox', { name: '编辑样本文案' }), { target: { value: '校对并缩短的内容' } });
    fireEvent.click(screen.getByRole('button', { name: '保存样本修改' }));
    await waitFor(() => expect(onEditSample).toHaveBeenCalledWith('sample-1', '校对并缩短的内容'));
    expect(screen.getByRole('checkbox', { name: '用于提炼：sample-1' })).toBeChecked();
  });
  it('does not navigate after a confirmed save finishes on an unmounted page', async () => {
    let finish!: () => void;
    const onReferenceSaved = vi.fn();
    const { unmount } = render(<StyleLibrary section="添加风格样本" samples={[]} profiles={[]} activeStyleProfileId={null}
      onAddText={async () => {}} onReadUrl={async () => ({ url: 'https://example.org/post', content: '正文' })}
      onSaveReference={() => new Promise<void>((resolve) => { finish = resolve; })} onReferenceSaved={onReferenceSaved}
      onDeleteSample={async () => {}} onExtractStyle={async () => '风格'} onSaveStyle={async () => profiles[0]!} onSelectStyle={async () => {}} onDeleteStyle={async () => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: '参考链接' }), { target: { value: 'https://example.org/post' } });
    fireEvent.click(screen.getByRole('button', { name: '读取链接' }));
    await screen.findByRole('textbox', { name: '读取结果' });
    fireEvent.click(screen.getByRole('button', { name: '保存到我的文案样本' }));
    unmount(); finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onReferenceSaved).not.toHaveBeenCalled();
  });
});
