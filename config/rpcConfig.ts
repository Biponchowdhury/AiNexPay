/**
 * RPC configuration for Arc.
 *
 * Endpoints come from the official Arc RPC reference (docs.arc.io/arc/references/rpc-endpoints).
 * The primary endpoint is read from the generated onchain facts; the extra endpoints are
 * the keyless providers Arc lists officially and are used only as fallbacks.
 * Add your own provider with VITE_ARC_RPC_FALLBACKS (comma separated). URLs that embed
 * a provider key are secrets for your own deployment, so keep them out of version control.
 */

import { requireChain } from '@/onchain-facts'
import { readEnvList } from './env'

export type ArcNetworkName = 'mainnet' | 'testnet'

export const ARC_CHAIN_IDS: Record<ArcNetworkName, number> = {
  mainnet: 5042,
  testnet: 5042002,
}

/** Official keyless fallbacks listed in the Arc docs. */
const OFFICIAL_HTTP_FALLBACKS: Record<ArcNetworkName, string[]> = {
  mainnet: [
    'https://rpc.blockdaemon.mainnet.arc.io',
    'https://rpc.drpc.mainnet.arc.io',
    'https://rpc.quicknode.mainnet.arc.io',
  ],
  testnet: [
    'https://rpc.blockdaemon.testnet.arc.io',
    'https://rpc.drpc.testnet.arc.io',
    'https://rpc.quicknode.testnet.arc.io',
  ],
}

/** The primary Circle endpoint supports WebSocket subscriptions. */
function primaryWebSocket(network: ArcNetworkName): string {
  const [http] = requireChain(ARC_CHAIN_IDS[network]).rpcUrls
  return http.replace(/^https:/, 'wss:')
}

export interface RpcSettings {
  primaryHttp: string
  /** Ordered list: primary first, then fallbacks. De-duplicated. */
  http: string[]
  webSocket: string
}

export function getRpcSettings(network: ArcNetworkName): RpcSettings {
  const primaryHttp = requireChain(ARC_CHAIN_IDS[network]).rpcUrls[0]
  const extra = readEnvList('VITE_ARC_RPC_FALLBACKS')
  const http = Array.from(new Set([primaryHttp, ...extra, ...OFFICIAL_HTTP_FALLBACKS[network]]))
  return { primaryHttp, http, webSocket: primaryWebSocket(network) }
}

/** Transport and polling tuning. Keep these conservative: the public endpoint is shared. */
export const RPC_TUNING = {
  /** Per-request timeout. */
  requestTimeoutMs: 10_000,
  /** Retries per endpoint before the next fallback is tried (viem backs off exponentially). */
  retryCount: 3,
  retryBaseDelayMs: 250,
  /** Largest eth_getLogs span requested at once. Halved automatically if the node refuses it. */
  maxLogBlockSpan: 5_000,
  /** Poll interval used only when the WebSocket subscription is unavailable. */
  fallbackPollMs: 12_000,
  /** Receipt wait budget before a payment is reported as "still unconfirmed". */
  receiptTimeoutMs: 120_000,
  /** WebSocket reconnect attempts before polling takes over. */
  maxWsReconnects: 3,
} as const
