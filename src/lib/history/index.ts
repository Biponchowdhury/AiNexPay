import type { Address, PublicClient } from 'viem'
import { EXPLORER_API_URL, SYSTEM_TRANSFER_EMITTER } from '@config/arcMainnet'
import { fetchExplorerPage } from './explorer'
import { scanRpcHistory } from './rpcLogs'
import type { HistoryCursor, HistoryItem, HistoryPage, TrackedToken } from './types'

export type { HistoryCursor, HistoryItem, HistoryPage, TrackedToken } from './types'

/** After the explorer API fails, skip it for a while instead of failing on every refresh. */
const EXPLORER_BACKOFF_MS = 5 * 60 * 1000
let explorerDownUntil = 0

export interface FetchHistoryArgs {
  client: PublicClient
  me: Address
  nativeSymbol: string
  nativeDecimals: number
  tracked: readonly TrackedToken[]
  cursor: HistoryCursor | null
  /** How many items the RPC scan should try to collect before stopping. */
  minItems: number
  signal?: AbortSignal
}

const RPC_MAX_CHUNKS_FIRST_PAGE = 24
const RPC_MAX_CHUNKS_NEXT_PAGE = 48

export async function fetchHistoryPage(args: FetchHistoryArgs): Promise<HistoryPage> {
  const rpc = (beforeBlock?: bigint, maxChunks = RPC_MAX_CHUNKS_FIRST_PAGE) =>
    scanRpcHistory({
      client: args.client,
      me: args.me,
      nativeEmitter: SYSTEM_TRANSFER_EMITTER,
      nativeSymbol: args.nativeSymbol,
      nativeDecimals: args.nativeDecimals,
      // USDC's ERC-20 view duplicates the native log, so only other tokens are scanned here.
      tracked: args.tracked.filter((token) => token.symbol !== args.nativeSymbol),
      beforeBlock,
      minItems: args.minItems,
      maxChunks,
      signal: args.signal,
    })

  if (args.cursor?.kind === 'rpc') return rpc(args.cursor.beforeBlock, RPC_MAX_CHUNKS_NEXT_PAGE)

  if (Date.now() >= explorerDownUntil) {
    try {
      const page = await fetchExplorerPage({
        apiBase: EXPLORER_API_URL,
        me: args.me,
        nativeSymbol: args.nativeSymbol,
        nativeDecimals: args.nativeDecimals,
        tracked: args.tracked,
        cursor: args.cursor?.kind === 'explorer' ? args.cursor : null,
        signal: args.signal,
      })
      return { items: page.items, source: 'explorer', nextCursor: page.nextCursor }
    } catch (error) {
      if (args.signal?.aborted) throw error
      // CORS blocks, challenge pages, timeouts and bad payloads all mean the explorer API cannot
      // be relied on right now. Read the chain directly instead (ids match, so lists merge cleanly).
      explorerDownUntil = Date.now() + EXPLORER_BACKOFF_MS
    }
  }
  return rpc()
}

/** Newest first, de-duplicated by id. Native and failed items win over duplicates. */
export function mergeHistory(...lists: HistoryItem[][]): HistoryItem[] {
  const byId = new Map<string, HistoryItem>()
  for (const list of lists) {
    for (const item of list) {
      const existing = byId.get(item.id)
      if (!existing || (existing.source === 'local' && item.source !== 'local')) byId.set(item.id, item)
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const blockA = a.blockNumber ?? BigInt(Number.MAX_SAFE_INTEGER)
    const blockB = b.blockNumber ?? BigInt(Number.MAX_SAFE_INTEGER)
    if (blockA !== blockB) return blockA > blockB ? -1 : 1
    return (b.timestamp ?? Number.MAX_SAFE_INTEGER) - (a.timestamp ?? Number.MAX_SAFE_INTEGER)
  })
}
