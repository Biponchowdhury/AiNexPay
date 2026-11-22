/**
 * wagmi configuration for AiNexPay.
 * Chain, RPC endpoints and tuning live in /config (arcMainnet.ts, rpcConfig.ts).
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig, fallback } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { ACTIVE_CHAIN, ACTIVE_NETWORK } from '@config/arcMainnet'
import { RPC_TUNING, getRpcSettings } from '@config/rpcConfig'
import { registerChain } from './tracing'

const rpc = getRpcSettings(ACTIVE_NETWORK)

// Pre-register the chain RPC URL so trace events show the right chain name immediately
registerChain(ACTIVE_CHAIN.id, rpc.primaryHttp)

/**
 * The primary Arc endpoint first, then the officially listed fallbacks. Each endpoint retries
 * transient failures with exponential backoff; a fallback is used only after those retries fail.
 * Requests made in the same moment are batched into one HTTP call to stay light on the RPC.
 */
const transport = fallback(
  rpc.http.map((url) =>
    http(url, {
      timeout: RPC_TUNING.requestTimeoutMs,
      retryCount: RPC_TUNING.retryCount,
      retryDelay: RPC_TUNING.retryBaseDelayMs,
      batch: { wait: 20, batchSize: 25 },
    }),
  ),
  { rank: false, retryCount: 1 },
)

export const config = createConfig({
  chains: [ACTIVE_CHAIN],
  connectors: [injected()],
  transports: { [ACTIVE_CHAIN.id]: transport },
})
