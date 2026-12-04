"use client";

import * as React from "react";

interface ThemeContextValue {
  theme: string | undefined;
  resolvedTheme: string | undefined;
  setTheme: (theme: string) => void;
  themes: string[];
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "light",
  resolvedTheme: "light",
  setTheme: () => {},
  themes: ["light", "dark"],
});

export function useTheme() {
  return React.useContext(ThemeContext);
}

export function ThemeProvider({
  children,
  defaultTheme = "light",
  storageKey = "theme",
}: {
  children: React.ReactNode;
  attribute?: string;
  defaultTheme?: string;
  enableSystem?: boolean;
  disableTransitionOnChange?: boolean;
  storageKey?: string;
}) {
  const [theme, setThemeState] = React.useState<string>(defaultTheme);

  const applyTheme = React.useCallback((next: string) => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(next === "dark" ? "dark" : "light");
    root.style.colorScheme = next === "dark" ? "dark" : "light";
  }, []);

  React.useEffect(() => {
    let saved = defaultTheme;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored === "light" || stored === "dark") {
        saved = stored;
      }
    } catch {
      // ignore storage access errors
    }
    setThemeState(saved);
    applyTheme(saved);
  }, [defaultTheme, storageKey, applyTheme]);

  const setTheme = React.useCallback(
    (next: string) => {
      setThemeState(next);
      applyTheme(next);
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        // ignore storage access errors
      }
    },
    [storageKey, applyTheme]
  );

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme: theme,
      setTheme,
      themes: ["light", "dark"],
    }),
    [theme, setTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
