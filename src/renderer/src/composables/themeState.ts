// Pure theme decisions, kept free of `window`/`localStorage` so they are testable in the
// Node test harness (useTheme.ts touches localStorage at module scope).
// Dark is the default for a fresh install regardless of the OS preference; a saved
// preference always wins. public/theme-boot.js mirrors this before the first paint.
export type ThemeMode = 'dark' | 'light' | 'system'
export type Theme = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'pioneer-theme'

export function resolveThemeMode(stored: string | null): ThemeMode {
  return stored === 'light' || stored === 'system' ? stored : 'dark'
}

export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): Theme {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light'
  return mode
}
