export type Theme = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'ainexpay:theme'
export const DEFAULT_THEME: Theme = 'dark'

const META_COLOR: Record<Theme, string> = { dark: '#060a1c', light: '#ffffff' }

export function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light'
}

/** The theme currently applied to the page. index.html sets it before first paint. */
export function getTheme(): Theme {
  const applied = typeof document === 'undefined' ? undefined : document.documentElement.getAttribute('data-theme')
  return isTheme(applied) ? applied : DEFAULT_THEME
}

const listeners = new Set<() => void>()

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener)
  // Another tab changing the theme should update this one too.
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY && isTheme(event.newValue)) {
      applyTheme(event.newValue)
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function applyTheme(theme: Theme): void {
  const root = document.documentElement
  root.setAttribute('data-theme', theme)
  root.style.colorScheme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLOR[theme])
  listeners.forEach((listener) => listener())
}

/** Applies the theme immediately and remembers it for the next visit. */
export function setTheme(theme: Theme): void {
  applyTheme(theme)
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Storage can be blocked (private mode). The theme still applies for this session.
  }
}
