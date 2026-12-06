import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IdentitySettings from '../IdentitySettings';
import type { IdentityProfile } from '../../../data/types';

afterEach(cleanup);

describe('identity settings', () => {
  it('saves the author identity and topics used to personalize writing', async () => {
    const profile: IdentityProfile = { occupation: '', persona: '', topics: [] };
    const onSave = vi.fn(async (_value: IdentityProfile) => {});
    render(<IdentitySettings profile={profile} onSave={onSave} />);

    fireEvent.change(screen.getByRole('textbox', { name: '职业或身份' }), { target: { value: '设计师' } });
    fireEvent.change(screen.getByRole('textbox', { name: '人设描述' }), { target: { value: '记录工作后的真实生活' } });
    fireEvent.change(screen.getByRole('textbox', { name: '常写话题' }), { target: { value: '通勤，休息，效率' } });
    fireEvent.click(screen.getByRole('button', { name: '保存身份设定' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ occupation: '设计师', persona: '记录工作后的真实生活', topics: ['通勤', '休息', '效率'] }));
  });
});
