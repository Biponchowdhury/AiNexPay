import { useCallback, useSyncExternalStore } from 'react'
import { DEFAULT_THEME, getTheme, setTheme, subscribeTheme, type Theme } from '@/lib/theme'

export function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => DEFAULT_THEME)
  const toggle = useCallback(() => setTheme(getTheme() === 'dark' ? 'light' : 'dark'), [])
  return { theme, toggle, setTheme: (next: Theme) => setTheme(next) }
}
