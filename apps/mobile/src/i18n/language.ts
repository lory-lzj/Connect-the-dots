export type Language = 'zh-CN' | 'en-US';

export const DEFAULT_LANGUAGE: Language = 'zh-CN';
export const STORAGE_KEY = 'connect-your-dots:language';

export function isLanguage(value: unknown): value is Language {
  return value === 'zh-CN' || value === 'en-US';
}

export function readStoredLanguage(): Language {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLanguage(value) ? value : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function storeLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Storage may be unavailable; the in-memory language still applies for this session.
  }
}
