import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestStore } from '../../../test/createTestStore';
import { exportBackup } from '../../../data/backup/exportBackup';
import BackupSettings from '../BackupSettings';

afterEach(cleanup);

describe('backup settings', () => {
  it('previews a validated replacement and leaves data untouched until confirmed', async () => {
    const fixture = await createTestStore();
    try {
      await fixture.store.ideas.create({ content: '备份中的灵感', tags: [] });
      const backup = await exportBackup(fixture.store);
      const file = new File([backup], 'notes.json', { type: 'application/json' });
      Object.defineProperty(file, 'text', { value: async () => backup });
      const onImport = vi.fn(async () => {});
      const { container } = render(<BackupSettings onExport={async () => {}} onImport={onImport} />);
      fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });

      expect(await screen.findByRole('alertdialog', { name: '确认替换本机数据' })).toHaveTextContent('灵感 1 条');
      expect(onImport).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: '取消恢复' }));
      expect(onImport).not.toHaveBeenCalled();

      fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
      fireEvent.click(await screen.findByRole('button', { name: '确认替换并恢复' }));
      expect(onImport).toHaveBeenCalledWith(backup);
    } finally { await fixture.close(); }
  });

  it('rejects a malformed file before showing replacement confirmation', async () => {
    const file = new File(['not json'], 'bad.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => 'not json' });
    const { container } = render(<BackupSettings onExport={async () => {}} onImport={async () => {}} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('备份文件不是有效的 JSON');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
