/**
 * Typed access to Vite environment variables.
 * Only public values belong here: every VITE_ key is shipped to the browser.
 * Never put a private key or API secret in a VITE_ variable.
 */

export function readEnv(name: string): string | undefined {
  const env = import.meta.env as Record<string, string | undefined>
  const value = env[name]?.trim()
  return value === undefined || value === '' ? undefined : value
}

export function readEnvList(name: string): string[] {
  const value = readEnv(name)
  if (!value) return []
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}
