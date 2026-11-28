import type { ColorSchemePreference } from '../types.ts';

export const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';

export function getStoredScheme(): 'light' | 'dark' | null {
  try {
    const raw = window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredSchemePreference(): ColorSchemePreference {
  return getStoredScheme() ?? 'system';
}

export function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function getEffectiveScheme(): 'light' | 'dark' {
  return getStoredScheme() ?? getSystemScheme();
}

export function applySchemeToMeta(pref: ColorSchemePreference): void {
  const metaContent = pref === 'system' ? 'light dark' : pref;

  try {
    if (pref === 'system') {
      window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, pref);
    }
  } catch {
    // Still update DOM meta even when storage is restricted
  }

  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = metaContent;
  }
}

/**
 * Two-state header toggle following modern-web-guidance:
 * - Target = opposite of currently rendered scheme
 * - Store literally only if it differs from current system preference
 * - Remove stored value when toggling back to match system preference
 */
export function toggleTwoStateScheme(): ColorSchemePreference {
  const rendered = getEffectiveScheme();
  const target: 'light' | 'dark' = rendered === 'dark' ? 'light' : 'dark';
  const system = getSystemScheme();
  const nextPref: ColorSchemePreference = target === system ? 'system' : target;
  applySchemeToMeta(nextPref);
  return nextPref;
}
