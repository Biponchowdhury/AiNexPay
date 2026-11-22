import type { Address, Hash } from 'viem'
import type { TxStatus } from '../txStatus'

export type TxDirection = 'sent' | 'received'
export type HistorySource = 'explorer' | 'rpc' | 'local'

export interface HistoryItem {
  /** Unique within one list: hash plus asset, so one transaction can show two assets. */
  id: string
  hash: Hash
  direction: TxDirection
  counterparty: Address
  amountRaw: bigint
  decimals: number
  symbol: string
  /** Unix seconds, or null while the transaction is not yet in a block. */
  timestamp: number | null
  blockNumber: bigint | null
  status: TxStatus
  source: HistorySource
}

/** A token the history can recognise besides native USDC. */
export interface TrackedToken {
  symbol: string
  address: Address
  decimals: number
}

export interface HistoryPage {
  items: HistoryItem[]
  source: 'explorer' | 'rpc'
  /** Opaque cursor for the next page, or null when there is nothing older. */
  nextCursor: HistoryCursor | null
  /** For the RPC source: the lowest block scanned so far. */
  scannedFromBlock?: bigint
}

export type HistoryCursor =
  | { kind: 'explorer'; tx: Record<string, string> | null; transfers: Record<string, string> | null }
  | { kind: 'rpc'; beforeBlock: bigint }
