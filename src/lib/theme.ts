/** All stored IDs remain valid. Each tint shares the same emerald controls. */
export const THEMES = [
  { id: 'light', label: 'Light', group: 'Appearance', swatch: '#00785a', bg: '#f0f6f4' },
  { id: 'dark', label: 'Dark', group: 'Appearance', swatch: '#61edc0', bg: '#0b1415' },
  { id: 'oled', label: 'OLED Black', group: 'Tints', swatch: '#62edbd', bg: '#000000' },
  { id: 'navy', label: 'Midnight Navy', group: 'Tints', swatch: '#60dec0', bg: '#0b1624' },
  { id: 'indigo', label: 'Indigo Executive', group: 'Tints', swatch: '#7be6c6', bg: '#151629' },
  { id: 'emerald', label: 'Emerald Ledger', group: 'Tints', swatch: '#61edb4', bg: '#061b16' },
  { id: 'slate', label: 'Slate Graphite', group: 'Tints', swatch: '#8ce6d0', bg: '#17191e' },
  { id: 'pearl', label: 'Pearl', group: 'Tints', swatch: '#046e55', bg: '#f6f4ef' },
] as const;

export function isLightTheme(theme: ThemeId) {
  return theme === 'light' || theme === 'pearl';
}

export type ThemeId = (typeof THEMES)[number]['id'];

export const THEME_STORAGE_KEY = 'ledger.theme';
const VALID = new Set(THEMES.map((t) => t.id as string));

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && VALID.has(v);
}

export function getStoredTheme(): ThemeId | null {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(v) ? v : null;
  } catch {
    return null;
  }
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* private mode - the attribute still applies for this session */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  const entry = THEMES.find((t) => t.id === theme);
  if (meta && entry) meta.setAttribute('content', entry.bg);
}

export function systemPreferredTheme(): ThemeId {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
