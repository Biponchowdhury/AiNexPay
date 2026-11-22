import { useCallback, useState } from 'react'
import { useAccount, useDisconnect, usePublicClient, useSwitchChain } from 'wagmi'
import type { Address, PublicClient } from 'viem'
import { ACTIVE_CHAIN, ACTIVE_CHAIN_ID } from '@config/arcMainnet'
import { parseTxError } from '@/lib/errors'

export interface ArcWallet {
  address: Address | undefined
  isConnected: boolean
  isConnecting: boolean
  /** The wallet is connected but on a chain other than the configured Arc network. */
  wrongNetwork: boolean
  walletChainId: number | undefined
  switching: boolean
  switchError: string | null
  switchToArc: () => Promise<void>
  disconnect: () => void
  client: PublicClient | undefined
}

/**
 * One place for wallet state: connection, account changes, network changes and switching.
 * wagmi re-renders this hook when the user changes accounts or networks in their wallet,
 * so no extra listeners are needed.
 */
export function useArcWallet(): ArcWallet {
  const { address, chainId, isConnected, isConnecting, isReconnecting } = useAccount()
  const { switchChainAsync, isPending: switching } = useSwitchChain()
  const { disconnect } = useDisconnect()
  const client = usePublicClient({ chainId: ACTIVE_CHAIN_ID })
  const [switchError, setSwitchError] = useState<string | null>(null)

  const switchToArc = useCallback(async () => {
    setSwitchError(null)
    try {
      await switchChainAsync({ chainId: ACTIVE_CHAIN.id })
    } catch (error) {
      const parsed = parseTxError(error)
      setSwitchError(
        parsed.kind === 'rejected'
          ? `Network switch was declined. Switch to ${ACTIVE_CHAIN.name} in your wallet to continue.`
          : `Could not switch networks automatically. Add and select ${ACTIVE_CHAIN.name} in your wallet.`,
      )
    }
  }, [switchChainAsync])

  return {
    address,
    isConnected,
    isConnecting: isConnecting || isReconnecting,
    wrongNetwork: isConnected && chainId !== ACTIVE_CHAIN_ID,
    walletChainId: chainId,
    switching,
    switchError,
    switchToArc,
    disconnect: () => disconnect(),
    client: client,
  }
}
