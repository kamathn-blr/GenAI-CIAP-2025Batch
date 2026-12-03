import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export const THEME_KEY = 'myfitsync_theme';

const readStoredTheme = () => {
  try {
    return window.localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
};

const writeStoredTheme = (value) => {
  try {
    window.localStorage.setItem(THEME_KEY, value);
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
};

export const getInitialTheme = () => {
  const stored = readStoredTheme();
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
};

export const applyThemeToDom = (theme) => {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.classList.toggle('light', !isDark);
  if (document.body) {
    document.body.classList.toggle('dark', isDark);
    document.body.style.backgroundColor = '';
    document.body.style.color = '';
  }
};

const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
  const [theme, setThemeState] = useState(getInitialTheme);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const setTheme = useCallback((next) => {
    const resolved = next === 'dark' ? 'dark' : 'light';
    setThemeState(resolved);
    writeStoredTheme(resolved);
    applyThemeToDom(resolved);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      writeStoredTheme(next);
      applyThemeToDom(next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  const [localTheme, setLocalTheme] = useState(getInitialTheme);

  useEffect(() => {
    if (!ctx) {
      applyThemeToDom(localTheme);
    }
  }, [ctx, localTheme]);

  if (ctx) return ctx;

  const setTheme = (next) => {
    const resolved = next === 'dark' ? 'dark' : 'light';
    setLocalTheme(resolved);
    writeStoredTheme(resolved);
    applyThemeToDom(resolved);
  };

  const toggleTheme = () => {
    setTheme(localTheme === 'dark' ? 'light' : 'dark');
  };

  return { theme: localTheme, setTheme, toggleTheme };
};
