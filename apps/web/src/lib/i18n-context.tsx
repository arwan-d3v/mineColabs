'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLocale = 'id' | 'en';

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (lang: AppLocale) => void;
  toggleLocale: () => void;
  /**
   * Helper for inline bilingual sub-content (default Indonesian `id`, switchable to English `en`).
   * Note: Page titles & navigation menu names remain in English per product convention.
   */
  t: (idText: string, enText: string) => string;
}

const STORAGE_KEY = 'mc_locale';

const I18nContext = createContext<I18nContextValue>({
  locale: 'id',
  setLocale: () => {},
  toggleLocale: () => {},
  t: (idText) => idText,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // Default language is Indonesian (ID) for all sub-content
  const [locale, setLocaleState] = useState<AppLocale>('id');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'id') {
        setLocaleState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.documentElement.dataset.locale = locale;
    }
  }, [locale]);

  const setLocale = useCallback((lang: AppLocale) => {
    setLocaleState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: AppLocale = prev === 'id' ? 'en' : 'id';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const t = useCallback(
    (idText: string, enText: string) => (locale === 'en' ? enText : idText),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
