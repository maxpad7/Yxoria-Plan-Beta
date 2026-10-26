import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  THEMES, DEFAULT_THEME, applyThemeToDocument, getThemeHex,
  type ThemeId, type ThemeDefinition,
} from './theme-definitions';
import { useAuth } from './auth-context';
import { userPreferencesApi } from './api';

interface ThemeContextValue {
  themeId: ThemeId;
  themes: ThemeDefinition[];
  setThemeId: (id: ThemeId) => void;
  hex: { primary: string; secondary: string };
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_KEY = 'yxoria_theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_THEME);

  // Initial load from localStorage (fast, instant)
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    const id = saved && THEMES.some((t) => t.id === saved) ? saved : DEFAULT_THEME;
    setThemeIdState(id);
    applyThemeToDocument(id);
  }, []);

  // When user logs in, load theme from server (overrides localStorage if different)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const pref = await userPreferencesApi.get();
        if (cancelled) return;
        if (pref.theme && THEMES.some((t) => t.id === pref.theme)) {
          const id = pref.theme as ThemeId;
          setThemeIdState(id);
          applyThemeToDocument(id);
          localStorage.setItem(STORAGE_KEY, id);
        }
      } catch { /* ignore — use localStorage value */ }
    })();
    return () => { cancelled = true; };
  }, [user]);

  function setThemeId(id: ThemeId) {
    setThemeIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
    applyThemeToDocument(id);
    // Sync to server if logged in
    if (user) {
      userPreferencesApi.update({ theme: id }).catch(() => {});
    }
  }

  const hex = getThemeHex(themeId);

  return (
    <ThemeContext.Provider value={{ themeId, themes: THEMES, setThemeId, hex }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
