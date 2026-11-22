import { getAddress, isAddress, isHash, type Address } from 'viem'
import { isTransientRpcError } from '../errors'
import { withRetry } from '../retry'
import type { TxStatus } from '../txStatus'
import type { HistoryCursor, HistoryItem, TrackedToken } from './types'

/**
 * Transaction history from a Blockscout-compatible explorer API (Arc's explorer).
 * Every response is validated before use; anything unexpected is treated as "unavailable"
 * so the caller can fall back to reading logs from the RPC.
 */

export class ExplorerUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExplorerUnavailableError'
  }
}

type Rec = Record<string, unknown>

const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value)
const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

function addressOf(value: unknown): Address | undefined {
  const candidate = isRec(value) ? str(value.hash) : str(value)
  return candidate && isAddress(candidate, { strict: false }) ? getAddress(candidate) : undefined
}

function toSeconds(value: unknown): number | null {
  const text = str(value)
  if (!text) return null
  const ms = Date.parse(text)
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null
}

function toBigInt(value: unknown): bigint | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value)
  if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value)
  return null
}

function nextParams(json: Rec): Record<string, string> | null {
  const raw = json.next_page_params
  if (!isRec(raw)) return null
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' || typeof value === 'number') out[key] = String(value)
  }
  return Object.keys(out).length > 0 ? out : null
}

function statusOf(tx: Rec): TxStatus {
  const status = str(tx.status)
  if (status === 'ok') return 'confirmed'
  if (status === 'error') return 'failed'
  return 'pending'
}

export interface ParsedPage {
  items: HistoryItem[]
  next: Record<string, string> | null
}

/** Native USDC sends and receipts (value > 0). Contract calls with no value are skipped. */
export function parseExplorerTransactions(json: unknown, me: Address, nativeSymbol: string, nativeDecimals: number): ParsedPage {
  if (!isRec(json) || !Array.isArray(json.items)) throw new ExplorerUnavailableError('Unexpected transactions response')
  const items: HistoryItem[] = []
  for (const entry of json.items as unknown[]) {
    if (!isRec(entry)) continue
    const hash = str(entry.hash)
    const from = addressOf(entry.from)
    const to = addressOf(entry.to)
    const value = toBigInt(entry.value)
    if (!hash || !isHash(hash) || !from || !to || value === null || value === 0n) continue
    const sent = from.toLowerCase() === me.toLowerCase()
    const received = to.toLowerCase() === me.toLowerCase()
    if (!sent && !received) continue
    items.push({
      id: `${hash}:${nativeSymbol}:${sent ? 'sent' : 'received'}`,
      hash,
      direction: sent ? 'sent' : 'received',
      counterparty: sent ? to : from,
      amountRaw: value,
      decimals: nativeDecimals,
      symbol: nativeSymbol,
      timestamp: toSeconds(entry.timestamp),
      blockNumber: toBigInt(entry.block_number),
      status: statusOf(entry),
      source: 'explorer',
    })
  }
  return { items, next: nextParams(json) }
}

/** ERC-20 transfers for the tokens this app supports. */
export function parseExplorerTokenTransfers(json: unknown, me: Address, tracked: readonly TrackedToken[]): ParsedPage {
  if (!isRec(json) || !Array.isArray(json.items)) throw new ExplorerUnavailableError('Unexpected token transfer response')
  const items: HistoryItem[] = []
  for (const entry of json.items as unknown[]) {
    if (!isRec(entry)) continue
    const hash = str(entry.transaction_hash) ?? str(entry.tx_hash)
    const from = addressOf(entry.from)
    const to = addressOf(entry.to)
    const token = isRec(entry.token) ? addressOf(entry.token.address_hash ?? entry.token.address) : undefined
    const total = isRec(entry.total) ? toBigInt(entry.total.value) : null
    if (!hash || !isHash(hash) || !from || !to || !token || total === null || total === 0n) continue
    const match = tracked.find((candidate) => candidate.address.toLowerCase() === token.toLowerCase())
    if (!match) continue
    const sent = from.toLowerCase() === me.toLowerCase()
    const received = to.toLowerCase() === me.toLowerCase()
    if (!sent && !received) continue
    items.push({
      id: `${hash}:${match.symbol}:${sent ? 'sent' : 'received'}`,
      hash,
      direction: sent ? 'sent' : 'received',
      counterparty: sent ? to : from,
      amountRaw: total,
      decimals: match.decimals,
      symbol: match.symbol,
      timestamp: toSeconds(entry.timestamp),
      blockNumber: toBigInt(entry.block_number),
      status: 'confirmed',
      source: 'explorer',
    })
  }
  return { items, next: nextParams(json) }
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  return withRetry(
    async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 10_000)
      const onAbort = () => controller.abort()
      signal?.addEventListener('abort', onAbort)
      try {
        const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } })
        if (response.status === 429 || response.status >= 500) throw new Error(`rate limited or server error ${response.status}`)
        if (!response.ok) throw new ExplorerUnavailableError(`Explorer API answered ${response.status}`)
        const type = response.headers.get('content-type') ?? ''
        if (!type.includes('json')) throw new ExplorerUnavailableError('Explorer API did not return JSON')
        return (await response.json()) as unknown
      } finally {
        clearTimeout(timer)
        signal?.removeEventListener('abort', onAbort)
      }
    },
    {
      retries: 1,
      baseDelayMs: 400,
      maxDelayMs: 1_500,
      shouldRetry: (error) => !(error instanceof ExplorerUnavailableError) && isTransientRpcError(error),
      signal,
    },
  )
}

function withParams(base: string, params: Record<string, string> | null): string {
  if (!params) return base
  return `${base}?${new URLSearchParams(params).toString()}`
}

export interface ExplorerFetchArgs {
  apiBase: string
  me: Address
  nativeSymbol: string
  nativeDecimals: number
  tracked: readonly TrackedToken[]
  cursor: Extract<HistoryCursor, { kind: 'explorer' }> | null
  signal?: AbortSignal
}

export interface ExplorerPage {
  items: HistoryItem[]
  nextCursor: Extract<HistoryCursor, { kind: 'explorer' }> | null
}

export async function fetchExplorerPage(args: ExplorerFetchArgs): Promise<ExplorerPage> {
  const { apiBase, me, cursor, signal } = args
  const txDone = cursor !== null && cursor.tx === null
  const transfersDone = cursor !== null && cursor.transfers === null
  const txUrl = withParams(`${apiBase}/addresses/${me}/transactions`, cursor?.tx ?? null)
  const transferUrl = withParams(`${apiBase}/addresses/${me}/token-transfers`, cursor?.transfers ?? null)

  const [txJson, transferJson] = await Promise.all([
    txDone ? Promise.resolve(null) : getJson(txUrl, signal),
    transfersDone || args.tracked.length === 0 ? Promise.resolve(null) : getJson(transferUrl, signal),
  ])

  const tx = txJson === null ? { items: [], next: null } : parseExplorerTransactions(txJson, me, args.nativeSymbol, args.nativeDecimals)
  const transfers = transferJson === null ? { items: [], next: null } : parseExplorerTokenTransfers(transferJson, me, args.tracked)

  const more = tx.next !== null || transfers.next !== null
  return {
    items: [...tx.items, ...transfers.items],
    nextCursor: more ? { kind: 'explorer', tx: tx.next, transfers: transfers.next } : null,
  }
}
