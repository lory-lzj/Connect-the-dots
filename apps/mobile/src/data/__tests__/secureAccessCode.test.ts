import { describe, expect, it } from 'vitest';
import { removeAccessCode, saveAccessCode, readAccessCode, type SecureValueStore } from '../secureAccessCode';

describe('tester access code storage', () => {
  it('trims and retrieves the code, then removes it', async () => {
    const values = new Map<string, string>();
    const storage: SecureValueStore = {
      get: async (key) => values.get(key) ?? null,
      set: async (key, value) => { values.set(key, value); },
      remove: async (key) => { values.delete(key); },
    };

    await saveAccessCode('  tester-code  ', storage);
    expect(await readAccessCode(storage)).toBe('tester-code');
    await removeAccessCode(storage);
    expect(await readAccessCode(storage)).toBeNull();
  });

  it('does not store an empty access code', async () => {
    const values = new Map<string, string>();
    const storage: SecureValueStore = {
      get: async (key) => values.get(key) ?? null,
      set: async (key, value) => { values.set(key, value); },
      remove: async (key) => { values.delete(key); },
    };

    await expect(saveAccessCode('  ', storage)).rejects.toThrow('请输入测试码');
    expect(values.size).toBe(0);
  });
});
