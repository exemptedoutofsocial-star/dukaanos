import { createContext, useContext } from 'react';
import type { AppLanguage } from '../types/domain';
import { en, type TranslationKey } from './en';
import { hi } from './hi';

export type { TranslationKey };

export interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: (key: TranslationKey) => string;
}

export const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => undefined,
  t: (key) => en[key],
});

export function translate(lang: AppLanguage, key: TranslationKey): string {
  return lang === 'hi' ? hi[key] : en[key];
}

export function useTranslation(): LanguageContextValue {
  return useContext(LanguageContext);
}
