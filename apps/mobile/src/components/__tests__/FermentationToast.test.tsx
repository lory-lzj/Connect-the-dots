import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FermentationToast from '../FermentationToast';

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('compact fermentation notification', () => {
  it('shows only the success message and dismisses after two seconds', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<FermentationToast onDismiss={onDismiss} />);
    const toast = screen.getByRole('status');
    expect(toast.textContent).toBe('已加入发酵');
    expect(within(toast).queryByRole('button')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1999); });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('cancels the old deadline when the notification is replaced', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { unmount } = render(<FermentationToast onDismiss={onDismiss} />);
    unmount();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
