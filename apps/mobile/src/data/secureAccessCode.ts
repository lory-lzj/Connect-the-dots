import { SecureStorage } from '@aparajita/capacitor-secure-storage';

const accessCodeKey = 'ai-access-code';

export type SecureValueStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

const nativeStore: SecureValueStore = {
  get: async (key) => { const value = await SecureStorage.get(key); return typeof value === 'string' ? value : null; },
  set: (key, value) => SecureStorage.set(key, value),
  remove: async (key) => { await SecureStorage.remove(key); },
};

export async function saveAccessCode(value: string, storage: SecureValueStore = nativeStore): Promise<void> {
  const code = value.trim();
  if (!code || code.length > 256) throw new Error('请输入测试码');
  await storage.set(accessCodeKey, code);
}

export const readAccessCode = (storage: SecureValueStore = nativeStore) => storage.get(accessCodeKey);
export const removeAccessCode = (storage: SecureValueStore = nativeStore) => storage.remove(accessCodeKey);
