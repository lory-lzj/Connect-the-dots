import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_LANGUAGE, readStoredLanguage, storeLanguage, type Language } from './language';
import { enUS } from './en-US';
import { zhCN, type TranslationKey } from './zh-CN';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: Translate;
};

export function translate(language: Language, key: TranslationKey, params?: Record<string, string | number>): string {
  const dictionary = language === 'en-US' ? enUS : zhCN;
  let text: string = dictionary[key] ?? zhCN[key] ?? key;
  if (params) {
    for (const [name, replacement] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(replacement));
    }
  }
  return text;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => readStoredLanguage());

  const setLanguage = (next: Language) => {
    setLanguageState(next);
    storeLanguage(next);
  };

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (key, params) => translate(language, key, params),
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

const fallbackContext: LanguageContextValue = {
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  t: (key, params) => translate(DEFAULT_LANGUAGE, key, params),
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext) ?? fallbackContext;
}
