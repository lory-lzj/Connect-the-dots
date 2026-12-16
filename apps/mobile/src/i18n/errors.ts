import { AiRelayError } from '../features/ai/aiClient';
import { aiErrorKey } from './aiErrors';
import type { TranslationKey } from './zh-CN';

export class LocalizedError extends Error {
  constructor(public readonly key: TranslationKey) {
    super(key);
  }
}

export function errorKey(error: unknown, fallback: TranslationKey): TranslationKey {
  if (error instanceof LocalizedError) return error.key;
  if (error instanceof AiRelayError) return aiErrorKey(error.code);
  return fallback;
}
