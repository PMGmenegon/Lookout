import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

export type Theme = 'light' | 'dark';
const KEY = 'lookout-tema';
const ThemeContext = createContext({ theme: 'dark' as Theme, enabled: false, toggleTheme: () => {} });

function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

/** Public theme only: the password recovery and analyst area retain their own styles. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // React Router accepts trailing slashes and case-insensitive page URLs.
  const pagePath = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const enabled = ['/', '/login', '/cadastro'].includes(pagePath);
  const [theme, setTheme] = useState<Theme>(readTheme);

  useLayoutEffect(() => {
    if (enabled) document.documentElement.dataset.theme = theme;
    else document.documentElement.removeAttribute('data-theme');
    return () => document.documentElement.removeAttribute('data-theme');
  }, [enabled, theme]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch { /* Keep the in-memory choice when storage is blocked. */ }
    setTheme(next);
  };

  return <ThemeContext.Provider value={{ theme, enabled, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
