import { useEffect, useState } from 'react';

/**
 * Light or dark mode: follows the system ("system", the default) or is locked by the user. The
 * choice is kept in localStorage and applied as the "dark" class on <html>; the inline script in
 * index.html does the same before the app loads, so a dark start does not flash white. Keep
 * THEME_STORAGE_KEY in step with that script.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'pelletstracker.theme';
const THEME_EVENT = 'pelletstracker-theme';

const systemQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

export const getThemeChoice = (): ThemeChoice => {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
};

export const resolveTheme = (choice: ThemeChoice): Theme =>
  choice === 'system' ? (systemQuery().matches ? 'dark' : 'light') : choice;

const applyTheme = () => {
  document.documentElement.classList.toggle('dark', resolveTheme(getThemeChoice()) === 'dark');
  window.dispatchEvent(new Event(THEME_EVENT));
};

export const setThemeChoice = (choice: ThemeChoice) => {
  try {
    if (choice === 'system') {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, choice);
    }
  } catch {
    // Private mode etc.: the choice holds until the page is reloaded
  }
  applyTheme();
};

/** Re-applies the theme when the system switches (e.g. dark in the evening). Call once at start */
export const watchSystemTheme = () => {
  applyTheme();
  systemQuery().addEventListener('change', applyTheme);
};

const currentTheme = (): Theme =>
  document.documentElement.classList.contains('dark') ? 'dark' : 'light';

/** The theme in use, updated when it changes; for redrawing the charts */
export const useTheme = (): Theme => {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  useEffect(() => {
    const update = () => setTheme(currentTheme());
    window.addEventListener(THEME_EVENT, update);
    return () => window.removeEventListener(THEME_EVENT, update);
  }, []);
  return theme;
};

/** The user's choice, for the switch */
export const useThemeChoice = (): [ThemeChoice, (choice: ThemeChoice) => void] => {
  const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice);
  const change = (next: ThemeChoice) => {
    setChoice(next);
    setThemeChoice(next);
  };
  return [choice, change];
};

/** A colour from style.css, e.g. cssColor('--chart-grid'), as the current theme has it */
export const cssColor = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
