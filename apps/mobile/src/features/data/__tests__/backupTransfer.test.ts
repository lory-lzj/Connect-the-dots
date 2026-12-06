import { afterEach, describe, expect, it, vi } from 'vitest';

const { isNativePlatform, writeFile, share } = vi.hoisted(() => ({ isNativePlatform: vi.fn(), writeFile: vi.fn(), share: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform } }));
vi.mock('@capacitor/filesystem', () => ({ Directory: { Cache: 'CACHE' }, Filesystem: { writeFile } }));
vi.mock('@capacitor/share', () => ({ Share: { share } }));

import { shareBackupFile } from '../backupTransfer';

afterEach(() => vi.clearAllMocks());

describe('Android backup transfer', () => {
  it('writes the JSON into app cache and opens the native share sheet with that file', async () => {
    isNativePlatform.mockReturnValue(true);
    writeFile.mockResolvedValue({ uri: 'file:///app/cache/backup.json' });

    await shareBackupFile('{"version":1}');

    expect(writeFile).toHaveBeenCalledWith(expect.objectContaining({ path: expect.stringMatching(/^connect-your-dots-\d{4}-\d{2}-\d{2}\.json$/), data: '{"version":1}', directory: 'CACHE' }));
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: ['file:///app/cache/backup.json'], dialogTitle: '保存或分享备份' }));
  });
});
