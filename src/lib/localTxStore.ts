import { isAddress, isHash, type Address, type Hash } from 'viem'

/**
 * Remembers payments submitted from this browser so they show up as Pending right away,
 * before any indexer has seen them. Only public data is stored: hash, recipient, amount.
 * The stored record is a hint; the status shown always comes from the chain's receipt.
 */
export interface LocalTx {
  hash: Hash
  from: Address
  to: Address
  amountRaw: string
  decimals: number
  symbol: string
  createdAtMs: number
}

const MAX_RECORDS = 50
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const storageKey = (chainId: number, address: string) => `ainexpay:tx:v1:${chainId}:${address.toLowerCase()}`

function isLocalTx(value: unknown): value is LocalTx {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    typeof v.hash === 'string' &&
    isHash(v.hash) &&
    typeof v.from === 'string' &&
    isAddress(v.from) &&
    typeof v.to === 'string' &&
    isAddress(v.to) &&
    typeof v.amountRaw === 'string' &&
    /^\d+$/.test(v.amountRaw) &&
    typeof v.decimals === 'number' &&
    typeof v.symbol === 'string' &&
    typeof v.createdAtMs === 'number'
  )
}

export function readLocalTxs(chainId: number, address: string, nowMs = Date.now()): LocalTx[] {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(chainId, address))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isLocalTx).filter((tx) => nowMs - tx.createdAtMs < MAX_AGE_MS)
  } catch {
    return []
  }
}

export function saveLocalTx(chainId: number, address: string, tx: LocalTx): void {
  try {
    const existing = readLocalTxs(chainId, address).filter((entry) => entry.hash.toLowerCase() !== tx.hash.toLowerCase())
    const next = [tx, ...existing].slice(0, MAX_RECORDS)
    globalThis.localStorage?.setItem(storageKey(chainId, address), JSON.stringify(next))
  } catch {
    // Storage can be unavailable (private mode). The chain remains the source of truth.
  }
}

export function removeLocalTx(chainId: number, address: string, hash: string): void {
  try {
    const next = readLocalTxs(chainId, address).filter((entry) => entry.hash.toLowerCase() !== hash.toLowerCase())
    globalThis.localStorage?.setItem(storageKey(chainId, address), JSON.stringify(next))
  } catch {
    // ignore
  }
}
