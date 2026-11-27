import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

type Listener = (event: { key: string | null; newValue: string | null }) => void

interface Fake {
  attrs: Map<string, string>
  store: Map<string, string>
  meta: { content: string }
  storageListeners: Set<Listener>
}

function installDom(initialStore: Record<string, string> = {}): Fake {
  const fake: Fake = {
    attrs: new Map(),
    store: new Map(Object.entries(initialStore)),
    meta: { content: '' },
    storageListeners: new Set(),
  }
  const root = {
    getAttribute: (name: string) => fake.attrs.get(name) ?? null,
    setAttribute: (name: string, value: string) => void fake.attrs.set(name, value),
    style: { colorScheme: '' },
  }
  Object.assign(globalThis, {
    document: {
      documentElement: root,
      querySelector: () => ({ setAttribute: (_: string, value: string) => (fake.meta.content = value) }),
    },
    localStorage: {
      getItem: (key: string) => fake.store.get(key) ?? null,
      setItem: (key: string, value: string) => void fake.store.set(key, value),
    },
    window: {
      addEventListener: (_: string, listener: Listener) => fake.storageListeners.add(listener),
      removeEventListener: (_: string, listener: Listener) => fake.storageListeners.delete(listener),
    },
  })
  return fake
}

/** Runs the same inline script index.html runs before first paint. */
function runBootScript(fake: Fake): void {
  const html = readFileSync('index.html', 'utf8')
  const match = /<script>([\s\S]*?)<\/script>/.exec(html)
  if (!match) throw new Error('boot script missing from index.html')
  new Function(match[1])()
  void fake
}

let fake: Fake
beforeEach(() => {
  fake = installDom()
})
afterEach(() => {
  for (const key of ['document', 'localStorage', 'window']) delete (globalThis as Record<string, unknown>)[key]
})

describe('theme boot script (no flash)', () => {
  test('first-time visitors get dark mode', () => {
    runBootScript(fake)
    expect(fake.attrs.get('data-theme')).toBe('dark')
    expect(fake.meta.content).toBe('#060a1c')
  })

  test('a saved light theme is applied before the app loads', () => {
    fake = installDom({ 'ainexpay:theme': 'light' })
    runBootScript(fake)
    expect(fake.attrs.get('data-theme')).toBe('light')
    expect(fake.meta.content).toBe('#ffffff')
  })

  test('a corrupted saved value falls back to dark', () => {
    fake = installDom({ 'ainexpay:theme': 'purple' })
    runBootScript(fake)
    expect(fake.attrs.get('data-theme')).toBe('dark')
  })
})

describe('theme switching', () => {
  test('setTheme applies instantly, persists, and notifies subscribers', async () => {
    const { getTheme, setTheme, subscribeTheme } = await import('@/lib/theme')
    let notified = 0
    const unsubscribe = subscribeTheme(() => (notified += 1))
    expect(getTheme()).toBe('dark')

    setTheme('light')
    expect(getTheme()).toBe('light')
    expect(fake.store.get('ainexpay:theme')).toBe('light')
    expect(fake.meta.content).toBe('#ffffff')

    setTheme('dark')
    expect(getTheme()).toBe('dark')
    expect(fake.store.get('ainexpay:theme')).toBe('dark')
    expect(notified).toBe(2)
    unsubscribe()
  })

  test('a theme saved by another tab is picked up', async () => {
    const { getTheme, subscribeTheme } = await import('@/lib/theme')
    const unsubscribe = subscribeTheme(() => undefined)
    for (const listener of fake.storageListeners) listener({ key: 'ainexpay:theme', newValue: 'light' })
    expect(getTheme()).toBe('light')
    unsubscribe()
  })
})
