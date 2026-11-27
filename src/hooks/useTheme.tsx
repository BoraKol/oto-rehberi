import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  APP_THEMES,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getNextThemeId,
  getThemeDefinition,
  isValidThemeId,
  loadStoredTheme,
  saveStoredTheme,
  type AppThemeId,
} from '../domain/themes';

export interface ThemeContextValue {
  readonly theme: AppThemeId;
  readonly themeDef: (typeof APP_THEMES)[number];
  readonly themes: typeof APP_THEMES;
  readonly setTheme: (next: AppThemeId) => void;
  readonly cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppThemeId>(() => loadStoredTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
    saveStoredTheme(theme);
  }, [theme]);

  // Keep theme synchronized across open browser tabs without memory leaks
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && isValidThemeId(event.newValue)) {
        setThemeState(event.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((next: AppThemeId) => {
    if (isValidThemeId(next)) {
      setThemeState(next);
    }
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => getNextThemeId(prev));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themeDef: getThemeDefinition(theme),
      themes: APP_THEMES,
      setTheme,
      cycleTheme,
    }),
    [theme, setTheme, cycleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
