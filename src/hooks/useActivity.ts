import { useMemo } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { Address, PublicClient } from 'viem'
import { ACTIVE_CHAIN_ID, NATIVE_DECIMALS } from '@config/arcMainnet'
import { PAYMENT_ASSETS } from '@config/contractAddresses'
import { fetchHistoryPage, mergeHistory } from '@/lib/history'
import type { HistoryCursor, HistoryItem, HistoryPage, TrackedToken } from '@/lib/history'
import { readLocalTxs } from '@/lib/localTxStore'
import { statusForMissingReceipt, statusFromReceipt } from '@/lib/txStatus'

/** Tokens besides native USDC that the history recognises. */
const TRACKED: TrackedToken[] = PAYMENT_ASSETS.filter((asset) => asset.kind === 'erc20' && asset.address).map((asset) => ({
  symbol: asset.symbol,
  address: asset.address as Address,
  decimals: asset.decimals,
}))

/** USDC's ERC-20 transfers are read through the same tracker so explorer rows are recognised. */
const USDC_ASSET = PAYMENT_ASSETS.find((asset) => asset.symbol === 'USDC')
const EXPLORER_TRACKED: TrackedToken[] = [
  ...TRACKED,
  ...(USDC_ASSET?.address ? [{ symbol: 'USDC', address: USDC_ASSET.address, decimals: USDC_ASSET.decimals }] : []),
]

/** A transaction with no receipt and unknown to the node is reported failed after this long. */
const MISSING_RECEIPT_GRACE_MS = 10 * 60 * 1000

/**
 * Payments submitted from this browser, with their status read from the chain. They appear
 * as Pending immediately, then flip to Confirmed or Failed from the receipt.
 */
function useLocalPayments(client: PublicClient | undefined, address: Address | undefined) {
  return useQuery({
    queryKey: ['ainexpay', 'local', ACTIVE_CHAIN_ID, address],
    enabled: Boolean(client && address),
    staleTime: 2_000,
    refetchInterval: (query) => (query.state.data?.some((item) => item.status === 'pending') ? 3_000 : false),
    queryFn: async (): Promise<HistoryItem[]> => {
      if (!client || !address) return []
      const stored = readLocalTxs(ACTIVE_CHAIN_ID, address).slice(0, 20)
      return Promise.all(
        stored.map(async (tx): Promise<HistoryItem> => {
          const receipt = await client.getTransactionReceipt({ hash: tx.hash }).catch(() => null)
          let status = statusFromReceipt(receipt)
          let timestamp: number | null = null
          if (receipt) {
            const block = await client.getBlock({ blockNumber: receipt.blockNumber }).catch(() => null)
            timestamp = block ? Number(block.timestamp) : null
          } else {
            const known = await client
              .getTransaction({ hash: tx.hash })
              .then(() => true)
              .catch(() => false)
            status = statusForMissingReceipt({
              createdAtMs: tx.createdAtMs,
              nowMs: Date.now(),
              knownToNode: known,
              graceMs: MISSING_RECEIPT_GRACE_MS,
            })
          }
          return {
            id: `${tx.hash}:${tx.symbol}:sent`,
            hash: tx.hash,
            direction: 'sent',
            counterparty: tx.to,
            amountRaw: BigInt(tx.amountRaw),
            decimals: tx.decimals,
            symbol: tx.symbol,
            timestamp: timestamp ?? Math.floor(tx.createdAtMs / 1000),
            blockNumber: receipt?.blockNumber ?? null,
            status,
            source: 'local',
          }
        }),
      )
    },
  })
}

export interface Activity {
  items: HistoryItem[]
  source: HistoryPage['source'] | undefined
  isLoading: boolean
  isError: boolean
  hasMore: boolean
  isFetchingMore: boolean
  fetchMore: () => void
  refetch: () => void
  /** For the RPC source: the oldest block scanned so far. */
  scannedFromBlock: bigint | undefined
}

function historyArgs(client: PublicClient, me: Address, cursor: HistoryCursor | null, minItems: number, signal?: AbortSignal) {
  return {
    client,
    me,
    nativeSymbol: 'USDC',
    nativeDecimals: NATIVE_DECIMALS,
    tracked: EXPLORER_TRACKED,
    cursor,
    minItems,
    signal,
  }
}

/** Newest activity for the dashboard (one page, no pagination). */
export function useRecentActivity(client: PublicClient | undefined, address: Address | undefined, limit = 5): Activity {
  const local = useLocalPayments(client, address)
  const remote = useQuery({
    queryKey: ['ainexpay', 'history', 'recent', ACTIVE_CHAIN_ID, address],
    enabled: Boolean(client && address),
    staleTime: 20_000,
    refetchInterval: () => (local.data?.some((item) => item.status === 'pending') ? 5_000 : false),
    queryFn: ({ signal }) => {
      if (!client || !address) throw new Error('Wallet not ready')
      return fetchHistoryPage(historyArgs(client, address, null, limit, signal))
    },
  })
  const items = useMemo(() => mergeHistory(remote.data?.items ?? [], local.data ?? []).slice(0, limit), [remote.data, local.data, limit])
  return {
    items,
    source: remote.data?.source,
    isLoading: remote.isLoading,
    isError: remote.isError && items.length === 0,
    hasMore: false,
    isFetchingMore: false,
    fetchMore: () => undefined,
    refetch: () => void remote.refetch(),
    scannedFromBlock: remote.data?.scannedFromBlock,
  }
}

/** The full, paginated history. */
export function useFullActivity(client: PublicClient | undefined, address: Address | undefined): Activity {
  const local = useLocalPayments(client, address)
  const query = useInfiniteQuery({
    queryKey: ['ainexpay', 'history', 'all', ACTIVE_CHAIN_ID, address],
    enabled: Boolean(client && address),
    staleTime: 20_000,
    initialPageParam: null as HistoryCursor | null,
    maxPages: 6,
    refetchInterval: () => (local.data?.some((item) => item.status === 'pending') ? 5_000 : false),
    queryFn: ({ pageParam, signal }) => {
      if (!client || !address) throw new Error('Wallet not ready')
      return fetchHistoryPage(historyArgs(client, address, pageParam, 20, signal))
    },
    getNextPageParam: (last) => last.nextCursor,
  })
  const pages = query.data?.pages
  const items = useMemo(() => mergeHistory(...(pages ?? []).map((page) => page.items), local.data ?? []), [pages, local.data])
  const last = pages?.[pages.length - 1]
  return {
    items,
    source: pages?.[0]?.source,
    isLoading: query.isLoading,
    isError: query.isError && items.length === 0,
    hasMore: query.hasNextPage,
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
    refetch: () => void query.refetch(),
    scannedFromBlock: last?.scannedFromBlock,
  }
}
