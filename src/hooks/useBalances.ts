import { useQuery } from '@tanstack/react-query'
import { erc20Abi, type Address, type PublicClient } from 'viem'
import { ACTIVE_CHAIN_ID } from '@config/arcMainnet'
import { PAYMENT_ASSETS, type PaymentAsset } from '@config/contractAddresses'

export type BalanceMap = Record<string, bigint>

/**
 * Balances in the ERC-20 view (6 decimals). On Arc, USDC's native balance and its ERC-20
 * balance are one pool of funds, so USDC is read once, from the ERC-20 interface, and never
 * added to the native balance. Gas is paid from the same pool.
 */
export async function readBalances(client: PublicClient, owner: Address, assets: readonly PaymentAsset[]): Promise<BalanceMap> {
  const entries = await Promise.all(
    assets.map(async (asset) => {
      if (!asset.address) return [asset.symbol, 0n] as const
      const value = await client.readContract({
        address: asset.address,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [owner],
      })
      return [asset.symbol, value] as const
    }),
  )
  return Object.fromEntries(entries)
}

export function useBalances(client: PublicClient | undefined, owner: Address | undefined) {
  return useQuery({
    queryKey: ['ainexpay', 'balances', ACTIVE_CHAIN_ID, owner],
    enabled: Boolean(client && owner),
    // Refreshed by live events and after payments, not by constant polling.
    staleTime: 15_000,
    queryFn: () => {
      if (!client || !owner) throw new Error('Wallet not ready')
      return readBalances(client, owner, PAYMENT_ASSETS)
    },
  })
}
