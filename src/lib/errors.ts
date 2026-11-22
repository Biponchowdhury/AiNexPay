/**
 * Turns wallet, RPC and viem errors into short messages a person can act on.
 * Raw error text is never shown to the user.
 */

export type TxErrorKind = 'rejected' | 'insufficient-funds' | 'network' | 'reverted' | 'wrong-chain' | 'unknown'

export interface ParsedTxError {
  kind: TxErrorKind
  message: string
}

type Loose = Record<string, unknown>

function isLoose(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null
}

/** Flattens an error and its `cause` chain, newest first, with a hop limit. */
function chain(error: unknown): Loose[] {
  const out: Loose[] = []
  let current: unknown = error
  for (let hop = 0; hop < 8 && isLoose(current); hop += 1) {
    out.push(current)
    current = current.cause
  }
  return out
}

function textOf(entry: Loose): string {
  const parts = [entry.name, entry.shortMessage, entry.message, entry.details, entry.reason]
  return parts.filter((part): part is string => typeof part === 'string').join(' ').toLowerCase()
}

export function parseTxError(error: unknown): ParsedTxError {
  const entries = chain(error)
  const codes = entries.map((entry) => entry.code).filter((code): code is number | string => typeof code === 'number' || typeof code === 'string')
  const text = entries.map(textOf).join(' | ')

  if (codes.includes(4001) || codes.includes('ACTION_REJECTED') || /user rejected|user denied|rejected the request|request rejected|userrejectedrequest/.test(text)) {
    return { kind: 'rejected', message: 'You declined the request in your wallet. Nothing was sent.' }
  }
  if (/insufficient funds|exceeds the balance|exceeds balance|insufficientfunds/.test(text)) {
    return { kind: 'insufficient-funds', message: 'Your balance is too low to cover this payment and the network fee.' }
  }
  if (/chain mismatch|does not match the target chain|unsupported chain|chainnotconfigured|switch.*chain/.test(text) || codes.includes(4902)) {
    return { kind: 'wrong-chain', message: 'Your wallet is on a different network. Switch to the Arc network shown in AiNexPay and try again.' }
  }
  if (/zero address not allowed|blocklist|blocked/.test(text)) {
    return { kind: 'reverted', message: 'Arc rejected this transfer. The recipient may be blocked or not allowed to receive funds.' }
  }
  if (/reverted|execution reverted|revert/.test(text)) {
    return { kind: 'reverted', message: 'The network rejected this transfer. Check the recipient and amount, then try again.' }
  }
  if (/timeout|timed out|network|fetch failed|failed to fetch|http request failed|rate limit|429|503|502|504|socket|econn/.test(text)) {
    return { kind: 'network', message: 'Network issue while talking to Arc. Check your connection and try again.' }
  }
  return { kind: 'unknown', message: 'Something went wrong. Please try again.' }
}

/** True for errors worth retrying: transient RPC failures, never wallet rejections or reverts. */
export function isTransientRpcError(error: unknown): boolean {
  const entries = chain(error)
  const codes = entries.map((entry) => entry.code)
  // -32014: the load-balanced node has not imported the block yet. Safe to retry.
  if (codes.includes(-32014)) return true
  const parsed = parseTxError(error)
  return parsed.kind === 'network'
}

/** True when the node refused an eth_getLogs span as too large (code -32012). */
export function isRangeTooLarge(error: unknown): boolean {
  const entries = chain(error)
  return entries.some((entry) => entry.code === -32012) || /range too large|block range|too many results|query returned more than/.test(entries.map(textOf).join(' | '))
}
