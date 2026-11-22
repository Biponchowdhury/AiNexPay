/**
 * Arc network configuration: chain definitions, active network selection, and fee rules.
 *
 * Chain IDs, explorers and USDC details come from `@/onchain-facts`, which Arc Studio
 * generates from its registry. Arc mainnet is the default. Set VITE_ARC_NETWORK=testnet
 * (for example in `.env.development`) to develop against Arc Testnet.
 */

import { defineChain, type Chain } from 'viem'
import { getUsdc, requireChain } from '@/onchain-facts'
import { readEnv } from './env'
import { ARC_CHAIN_IDS, getRpcSettings, type ArcNetworkName } from './rpcConfig'

export type { ArcNetworkName } from './rpcConfig'
export type AppEnvironment = 'development' | 'production'

function buildChain(network: ArcNetworkName): Chain {
  const facts = requireChain(ARC_CHAIN_IDS[network])
  const rpc = getRpcSettings(network)
  return defineChain({
    id: facts.chainId,
    name: facts.isTestnet ? 'Arc Testnet' : 'Arc Mainnet',
    nativeCurrency: {
      name: facts.nativeCurrency.symbol,
      symbol: facts.nativeCurrency.symbol,
      decimals: facts.nativeCurrency.decimals,
    },
    rpcUrls: {
      default: { http: rpc.http, webSocket: [rpc.webSocket] },
    },
    blockExplorers: {
      default: { name: 'Arc Explorer', url: facts.explorerBase },
    },
    testnet: facts.isTestnet,
  })
}

export const arcMainnet: Chain = buildChain('mainnet')
export const arcTestnet: Chain = buildChain('testnet')

export const CHAINS: Record<ArcNetworkName, Chain> = {
  mainnet: arcMainnet,
  testnet: arcTestnet,
}

function readNetwork(): ArcNetworkName {
  return readEnv('VITE_ARC_NETWORK')?.toLowerCase() === 'testnet' ? 'testnet' : 'mainnet'
}

function readAppEnvironment(): AppEnvironment {
  const explicit = readEnv('VITE_APP_ENV')?.toLowerCase()
  if (explicit === 'production' || explicit === 'development') return explicit
  return import.meta.env.PROD ? 'production' : 'development'
}

/** The network this build talks to. */
export const ACTIVE_NETWORK: ArcNetworkName = readNetwork()
export const APP_ENVIRONMENT: AppEnvironment = readAppEnvironment()
export const ACTIVE_CHAIN: Chain = CHAINS[ACTIVE_NETWORK]
export const ACTIVE_CHAIN_ID: number = ACTIVE_CHAIN.id
export const IS_MAINNET: boolean = ACTIVE_NETWORK === 'mainnet'

/** Explorer base URL without a trailing slash. */
export const EXPLORER_BASE: string = requireChain(ACTIVE_CHAIN_ID).explorerBase.replace(/\/+$/, '')

/**
 * Blockscout-compatible REST API used for transaction history. Override with
 * VITE_ARC_EXPLORER_API_URL. If it is unreachable the app falls back to scanning RPC logs.
 */
export const EXPLORER_API_URL: string = (readEnv('VITE_ARC_EXPLORER_API_URL') ?? `${EXPLORER_BASE}/api/v2`).replace(
  /\/+$/,
  '',
)

export const explorerTxUrl = (hash: string): string => `${EXPLORER_BASE}/tx/${hash}`
export const explorerAddressUrl = (address: string): string => `${EXPLORER_BASE}/address/${address}`

/** Native USDC is 18 decimals (gas and msg.value), the ERC-20 view is 6. */
export const NATIVE_DECIMALS: number = requireChain(ACTIVE_CHAIN_ID).nativeCurrency.decimals
export const USDC_ERC20_DECIMALS: number = getUsdc(ACTIVE_CHAIN_ID)?.decimals ?? 6

/**
 * Arc's mempool silently drops transactions whose maxFeePerGas is below 20 gwei, so every
 * transaction this app builds sets a fee at or above this floor.
 * Source: docs.arc.io/arc/references/evm-differences
 */
export const MIN_MAX_FEE_PER_GAS = 20_000_000_000n

/**
 * System emitter that logs every native USDC Transfer (EIP-7708, 18 decimals).
 * Source: docs.arc.io/arc/references/usdc-system-events
 */
export const SYSTEM_TRANSFER_EMITTER = '0xffffFFFfFFffffffffffffffFfFFFfffFFFfFFfE' as const

/** keccak256("Transfer(address,address,uint256)") */
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef' as const
