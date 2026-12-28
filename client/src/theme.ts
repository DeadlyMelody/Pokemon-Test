// Light/dark theme: stored choice wins, otherwise the OS preference.
export type ThemeMode = 'light' | 'dark';
const KEY = 'pokenerds-theme';

export function initialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* private mode */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(mode: ThemeMode, persist = true) {
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
  if (persist) { try { localStorage.setItem(KEY, mode); } catch { /* ignore */ } }
}
