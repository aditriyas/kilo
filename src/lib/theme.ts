import { useLayoutEffect, useState } from 'react';

export const THEME_OPTIONS = ['system', 'light', 'dark'] as const;
export type ThemePreference = typeof THEME_OPTIONS[number];

const storageKey = 'kilo_web_theme';

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Theme can still be changed for the current session.
  }
  return 'system';
}

export function useThemePreference() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);

  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const theme = preference === 'system' ? media.matches ? 'dark' : 'light' : preference;
      document.documentElement.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121212' : '#f5f6f2');
    };
    applyTheme();
    if (preference === 'system') media.addEventListener('change', applyTheme);
    try {
      localStorage.setItem(storageKey, preference);
    } catch {
      // Keep the in-memory choice when storage is unavailable.
    }
    return () => media.removeEventListener('change', applyTheme);
  }, [preference]);

  return { preference, setPreference };
}
