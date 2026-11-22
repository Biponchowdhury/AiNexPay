/**
 * Centralized contract and token addresses.
 *
 * Everything address-shaped lives here. Values are read from environment variables so a
 * new deployment is a config change, never a code change. To add another contract later:
 *   1. add its ABI to `config/abis.ts`,
 *   2. add a name to `ContractName` and an entry to `CONTRACT_REGISTRY` below,
 *   3. set its VITE_ address variables (see `.env.example`).
 *
 * Basic send and receive use plain native transfers and need no contract address.
 */

import { isAddress, getAddress, type Abi, type Address } from 'viem'
import { getUsdc } from '@/onchain-facts'
import { AI_NEX_PAY_ABI, CONTRACT_CONFIG_ABI } from './abis'
import { ACTIVE_NETWORK, type ArcNetworkName } from './arcMainnet'
import { readEnv } from './env'
import { ARC_CHAIN_IDS } from './rpcConfig'

export type ContractName = 'aiNexPay' | 'contractConfig'

interface ContractDefinition {
  abi: Abi
  /** Env variable name per network that holds the deployed address. */
  envKeys: Record<ArcNetworkName, string>
  /** Env variable name per network that holds the deployment block (used to bound log scans). */
  deployBlockEnvKeys: Record<ArcNetworkName, string>
}

export const CONTRACT_REGISTRY: Record<ContractName, ContractDefinition> = {
  aiNexPay: {
    abi: AI_NEX_PAY_ABI,
    envKeys: { mainnet: 'VITE_AINEXPAY_ADDRESS_MAINNET', testnet: 'VITE_AINEXPAY_ADDRESS_TESTNET' },
    deployBlockEnvKeys: {
      mainnet: 'VITE_AINEXPAY_DEPLOY_BLOCK_MAINNET',
      testnet: 'VITE_AINEXPAY_DEPLOY_BLOCK_TESTNET',
    },
  },
  contractConfig: {
    abi: CONTRACT_CONFIG_ABI,
    envKeys: {
      mainnet: 'VITE_CONTRACT_CONFIG_ADDRESS_MAINNET',
      testnet: 'VITE_CONTRACT_CONFIG_ADDRESS_TESTNET',
    },
    deployBlockEnvKeys: {
      mainnet: 'VITE_CONTRACT_CONFIG_DEPLOY_BLOCK_MAINNET',
      testnet: 'VITE_CONTRACT_CONFIG_DEPLOY_BLOCK_TESTNET',
    },
  },
}

export interface ContractDeployment {
  name: ContractName
  abi: Abi
  address: Address | undefined
  deployBlock: bigint | undefined
}

function parseAddress(value: string | undefined): Address | undefined {
  if (!value || !isAddress(value, { strict: false })) return undefined
  return getAddress(value)
}

export function getContractDeployment(name: ContractName, network: ArcNetworkName = ACTIVE_NETWORK): ContractDeployment {
  const definition = CONTRACT_REGISTRY[name]
  const blockRaw = readEnv(definition.deployBlockEnvKeys[network])
  return {
    name,
    abi: definition.abi,
    address: parseAddress(readEnv(definition.envKeys[network])),
    deployBlock: blockRaw && /^\d+$/.test(blockRaw) ? BigInt(blockRaw) : undefined,
  }
}

/** Convenience lookup. Returns undefined until a deployment address is configured. */
export function getContractAddress(name: ContractName): Address | undefined {
  return getContractDeployment(name).address
}

/* ----------------------------------------------------------------------------------------
 * Payment assets
 * ------------------------------------------------------------------------------------- */

export type AssetKind = 'native' | 'erc20'

export interface PaymentAsset {
  symbol: 'USDC' | 'EURC'
  name: string
  kind: AssetKind
  /** Present for ERC-20 assets and the USDC ERC-20 view. */
  address: Address | undefined
  /** Decimals used for display and input (the ERC-20 view for both assets). */
  decimals: number
}

const EURC_ENV_KEYS: Record<ArcNetworkName, string> = {
  mainnet: 'VITE_ARC_MAINNET_EURC_ADDRESS',
  testnet: 'VITE_ARC_TESTNET_EURC_ADDRESS',
}

/**
 * Assets this build can send. USDC is Arc's native asset and is sent as a plain native
 * transfer. EURC is offered only when its address is configured for the active network.
 */
export function getPaymentAssets(network: ArcNetworkName = ACTIVE_NETWORK): PaymentAsset[] {
  const usdc = getUsdc(ARC_CHAIN_IDS[network])
  const assets: PaymentAsset[] = [
    {
      symbol: 'USDC',
      name: 'USDC',
      kind: 'native',
      address: usdc ? parseAddress(usdc.address) : undefined,
      decimals: usdc?.decimals ?? 6,
    },
  ]
  const eurc = parseAddress(readEnv(EURC_ENV_KEYS[network]))
  if (eurc) {
    assets.push({ symbol: 'EURC', name: 'EURC', kind: 'erc20', address: eurc, decimals: 6 })
  }
  return assets
}

export const PAYMENT_ASSETS: PaymentAsset[] = getPaymentAssets()
