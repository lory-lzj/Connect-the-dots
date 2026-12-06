import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FermentationRules from '../FermentationRules';

afterEach(cleanup);

describe('automatic fermentation rules', () => {
  it('requires the user to acknowledge what content is sent before enabling automation', async () => {
    const onSave = vi.fn(async () => {});
    render(<FermentationRules rules={{ enabled: false, threshold: 3 }} onSave={onSave} />);
    fireEvent.change(screen.getByRole('spinbutton', { name: '发酵触发门槛' }), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: '开启自动发酵' }));

    const disclosure = await screen.findByRole('alertdialog', { name: '自动发酵说明' });
    expect(disclosure).toHaveTextContent('已加入发酵的灵感会在达到门槛后发送给 AI 服务');
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(within(disclosure).getByRole('button', { name: '确认开启' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ enabled: true, threshold: 2 }));
  });
});
