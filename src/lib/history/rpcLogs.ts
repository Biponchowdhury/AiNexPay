import { parseAbiItem, type Address, type Log, type PublicClient } from 'viem'
import { RPC_TUNING } from '@config/rpcConfig'
import { isRangeTooLarge, isTransientRpcError } from '../errors'
import { withRetry } from '../retry'
import type { HistoryItem, HistoryPage, TrackedToken } from './types'

/**
 * Transaction history straight from the chain, used when the explorer API is unavailable.
 *
 * Arc logs every native USDC movement as an EIP-7708 Transfer from a system emitter, and
 * ERC-20 tokens (EURC) log their own Transfer. Reading those logs for the wallet gives a
 * trustworthy record of completed payments. Reverted transactions emit no logs, so failed
 * payments sent from this browser come from the local record instead.
 *
 * eth_getLogs is limited to a bounded block span, so the scan walks backwards from the chain
 * head in chunks and stops once it has enough items. "Load older" continues from where it stopped.
 */

const TRANSFER_EVENT = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)')
const MIN_SPAN = 500n
const PARALLEL_CHUNKS = 4

const blockTimeCache = new Map<bigint, number>()

type TransferLog = Log<bigint, number, false, typeof TRANSFER_EVENT, true>

export interface RpcScanArgs {
  client: PublicClient
  me: Address
  nativeEmitter: Address
  nativeSymbol: string
  nativeDecimals: number
  tracked: readonly TrackedToken[]
  beforeBlock?: bigint
  minItems: number
  maxChunks: number
  span?: number
  signal?: AbortSignal
}

async function getLogsOnce(args: RpcScanArgs, emitters: Address[], from: bigint, to: bigint): Promise<TransferLog[]> {
  const run = (filter: { from: Address } | { to: Address }) =>
    withRetry(
      () =>
        args.client.getLogs({
          address: emitters,
          event: TRANSFER_EVENT,
          args: filter,
          fromBlock: from,
          toBlock: to,
          strict: true,
        }),
      {
        retries: RPC_TUNING.retryCount,
        baseDelayMs: RPC_TUNING.retryBaseDelayMs,
        maxDelayMs: 4_000,
        shouldRetry: isTransientRpcError,
        signal: args.signal,
      },
    )
  const [sent, received] = await Promise.all([run({ from: args.me }), run({ to: args.me })])
  return [...sent, ...received]
}

/** Splits the span in half when the node reports it as too large. */
async function getLogsAdaptive(args: RpcScanArgs, emitters: Address[], from: bigint, to: bigint): Promise<TransferLog[]> {
  try {
    return await getLogsOnce(args, emitters, from, to)
  } catch (error) {
    if (isRangeTooLarge(error) && to - from + 1n > MIN_SPAN) {
      const mid = from + (to - from) / 2n
      const [low, high] = await Promise.all([
        getLogsAdaptive(args, emitters, from, mid),
        getLogsAdaptive(args, emitters, mid + 1n, to),
      ])
      return [...low, ...high]
    }
    throw error
  }
}

async function blockTimestamps(client: PublicClient, blocks: bigint[]): Promise<Map<bigint, number>> {
  const missing = Array.from(new Set(blocks)).filter((block) => !blockTimeCache.has(block))
  await Promise.all(
    missing.map(async (blockNumber) => {
      const block = await withRetry(() => client.getBlock({ blockNumber }), {
        retries: 2,
        baseDelayMs: RPC_TUNING.retryBaseDelayMs,
        maxDelayMs: 2_000,
        shouldRetry: isTransientRpcError,
      })
      blockTimeCache.set(blockNumber, Number(block.timestamp))
    }),
  )
  return blockTimeCache
}

function toItem(log: TransferLog, args: RpcScanArgs, timestamps: Map<bigint, number>): HistoryItem | null {
  const { from, to, value } = log.args
  if (log.transactionHash === null || log.blockNumber === null || value === 0n) return null
  const isNative = log.address.toLowerCase() === args.nativeEmitter.toLowerCase()
  const token = isNative ? undefined : args.tracked.find((candidate) => candidate.address.toLowerCase() === log.address.toLowerCase())
  if (!isNative && !token) return null
  const symbol = isNative ? args.nativeSymbol : (token?.symbol ?? '')
  const sent = from.toLowerCase() === args.me.toLowerCase()
  return {
    id: `${log.transactionHash}:${symbol}:${sent ? 'sent' : 'received'}`,
    hash: log.transactionHash,
    direction: sent ? 'sent' : 'received',
    counterparty: sent ? to : from,
    amountRaw: value,
    decimals: isNative ? args.nativeDecimals : (token?.decimals ?? 6),
    symbol,
    timestamp: timestamps.get(log.blockNumber) ?? null,
    blockNumber: log.blockNumber,
    // A log only exists for a transaction that executed successfully.
    status: 'confirmed',
    source: 'rpc',
  }
}

export async function scanRpcHistory(args: RpcScanArgs): Promise<HistoryPage> {
  const span = BigInt(args.span ?? RPC_TUNING.maxLogBlockSpan)
  const head = args.beforeBlock ?? (await args.client.getBlockNumber())
  // The ERC-20 USDC contract mirrors native transfers, so only the system emitter is read for USDC.
  const emitters: Address[] = [args.nativeEmitter, ...args.tracked.map((token) => token.address)]
  const logs: TransferLog[] = []
  let cursorTop = head
  let chunks = 0
  let lowest = head + 1n

  while (cursorTop >= 0n && chunks < args.maxChunks) {
    if (args.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const group: Array<{ from: bigint; to: bigint }> = []
    for (let i = 0; i < PARALLEL_CHUNKS && chunks + i < args.maxChunks && cursorTop >= 0n; i += 1) {
      const from = cursorTop - span + 1n > 0n ? cursorTop - span + 1n : 0n
      group.push({ from, to: cursorTop })
      cursorTop = from - 1n
    }
    chunks += group.length
    const results = await Promise.all(group.map((range) => getLogsAdaptive(args, emitters, range.from, range.to)))
    for (const result of results) logs.push(...result)
    lowest = group[group.length - 1].from
    if (logs.length >= args.minItems) break
  }

  const timestamps = await blockTimestamps(
    args.client,
    logs.map((log) => log.blockNumber).filter((block): block is bigint => block !== null),
  )
  const items = logs.map((log) => toItem(log, args, timestamps)).filter((item): item is HistoryItem => item !== null)
  const exhausted = lowest === 0n
  return {
    items,
    source: 'rpc',
    nextCursor: exhausted ? null : { kind: 'rpc', beforeBlock: lowest - 1n },
    scannedFromBlock: lowest,
  }
}
