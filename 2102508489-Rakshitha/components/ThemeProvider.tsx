"use client";

import { createContext, useContext, useEffect, useState } from "react";

type ThemeContextType = {
  dark: boolean;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType>({
  dark: true,
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem("hm-theme");
        if (saved === "light") setDark(false);
        if (saved === "dark") setDark(true);
      } catch {
        // ignore
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    try {
      localStorage.setItem("hm-theme", next ? "dark" : "light");
    } catch {
      // ignore
    }
  }

  return (
    <ThemeContext.Provider value={{ dark, toggleTheme }}>
      <div
        className={`hm ${dark ? "dark" : "light"}`}
        style={{ opacity: ready ? 1 : 0, transition: "opacity 0.15s" }}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  );
}
