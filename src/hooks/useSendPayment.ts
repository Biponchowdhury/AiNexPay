import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useConfig, useSendTransaction, useWriteContract } from 'wagmi'
import { waitForTransactionReceipt } from 'wagmi/actions'
import { erc20Abi, type Address, type Hash } from 'viem'
import { ACTIVE_CHAIN_ID } from '@config/arcMainnet'
import type { PaymentAsset } from '@config/contractAddresses'
import { RPC_TUNING } from '@config/rpcConfig'
import { Amount, usdcToGasToken } from '@/onchain-money'
import { isTransientRpcError, parseTxError, type ParsedTxError } from '@/lib/errors'
import { saveLocalTx } from '@/lib/localTxStore'
import { withRetry } from '@/lib/retry'
import { createSingleFlight } from '@/lib/singleFlight'
import { statusFromReceipt } from '@/lib/txStatus'
import type { FeeEstimate } from './useFeeEstimate'

/**
 * idle            nothing submitted (a rejected or failed wallet request returns here with an error)
 * awaiting-wallet the wallet is asking the user to confirm
 * confirming      the transaction was broadcast; waiting for its receipt
 * confirmed       the receipt says the transaction executed successfully
 * failed          the receipt says the transaction reverted, or it was cancelled
 * unconfirmed     no receipt within the wait window; it may still land
 */
export type SendPhase = 'idle' | 'awaiting-wallet' | 'confirming' | 'confirmed' | 'failed' | 'unconfirmed'

export interface SendState {
  phase: SendPhase
  hash: Hash | null
  error: ParsedTxError | null
  blockNumber: bigint | null
}

export interface SendRequest {
  from: Address
  to: Address
  asset: PaymentAsset
  amount: Amount
  fee: FeeEstimate
}

const INITIAL: SendState = { phase: 'idle', hash: null, error: null, blockNumber: null }

export function useSendPayment() {
  const config = useConfig()
  const queryClient = useQueryClient()
  const { sendTransactionAsync } = useSendTransaction()
  const { writeContractAsync } = useWriteContract()
  const [state, setState] = useState<SendState>(INITIAL)
  // A ref, not state: two quick clicks must not both pass the guard before a re-render.
  const busy = useRef(createSingleFlight())

  const track = useCallback(
    async (hash: Hash) => {
      setState((previous) => ({ ...previous, phase: 'confirming', hash, error: null }))
      try {
        const receipt = await withRetry(
          () =>
            waitForTransactionReceipt(config, {
              hash,
              chainId: ACTIVE_CHAIN_ID,
              confirmations: 1,
              pollingInterval: 1_000,
              timeout: RPC_TUNING.receiptTimeoutMs,
            }),
          {
            retries: 2,
            baseDelayMs: RPC_TUNING.retryBaseDelayMs,
            maxDelayMs: 3_000,
            shouldRetry: isTransientRpcError,
          },
        )
        // Only an on-chain receipt with status "success" counts as confirmed.
        const outcome = statusFromReceipt(receipt)
        setState({
          phase: outcome === 'confirmed' ? 'confirmed' : 'failed',
          hash: receipt.transactionHash,
          blockNumber: receipt.blockNumber,
          error:
            outcome === 'confirmed'
              ? null
              : { kind: 'reverted', message: 'The transaction was included in a block but failed. No funds were moved.' },
        })
      } catch (error) {
        const name = error instanceof Error ? error.name : ''
        if (name === 'TransactionReplacedError') {
          setState({
            phase: 'failed',
            hash,
            blockNumber: null,
            error: { kind: 'reverted', message: 'This payment was cancelled or replaced from your wallet.' },
          })
        } else {
          // Timeouts and unreadable receipts never count as success. Keep tracking it as unconfirmed.
          setState((previous) => ({ ...previous, phase: 'unconfirmed', hash, error: null }))
        }
      } finally {
        await queryClient.invalidateQueries({ queryKey: ['ainexpay'] })
      }
    },
    [config, queryClient],
  )

  const submit = useCallback(
    async (request: SendRequest) => {
      if (!busy.current.tryAcquire()) return
      setState({ phase: 'awaiting-wallet', hash: null, error: null, blockNumber: null })
      let hash: Hash
      try {
        const fees = {
          gas: request.fee.gasLimit,
          maxFeePerGas: request.fee.maxFeePerGas,
          maxPriorityFeePerGas: request.fee.maxPriorityFeePerGas,
        }
        if (request.asset.kind === 'native') {
          hash = await sendTransactionAsync({
            chainId: ACTIVE_CHAIN_ID,
            to: request.to,
            value: usdcToGasToken(ACTIVE_CHAIN_ID, request.amount).raw,
            ...fees,
          })
        } else {
          if (!request.asset.address) throw new Error('Asset is not configured')
          hash = await writeContractAsync({
            chainId: ACTIVE_CHAIN_ID,
            address: request.asset.address,
            abi: erc20Abi,
            functionName: 'transfer',
            args: [request.to, request.amount.raw],
            ...fees,
          })
        }
      } catch (error) {
        // Nothing was broadcast, so this is safe to retry. A rejection is not shown as a failure.
        setState({ phase: 'idle', hash: null, error: parseTxError(error), blockNumber: null })
        busy.current.release()
        return
      }

      saveLocalTx(ACTIVE_CHAIN_ID, request.from, {
        hash,
        from: request.from,
        to: request.to,
        amountRaw: request.amount.raw.toString(),
        decimals: request.amount.decimals,
        symbol: request.asset.symbol,
        createdAtMs: Date.now(),
      })
      await queryClient.invalidateQueries({ queryKey: ['ainexpay', 'local'] })
      await track(hash)
      busy.current.release()
    },
    [queryClient, sendTransactionAsync, track, writeContractAsync],
  )

  /** Re-checks the chain for a payment that had no receipt within the wait window. */
  const recheck = useCallback(async () => {
    const hash = state.hash
    if (!hash || !busy.current.tryAcquire()) return
    await track(hash)
    busy.current.release()
  }, [state.hash, track])

  const reset = useCallback(() => {
    if (busy.current.busy) return
    setState(INITIAL)
  }, [])

  return { state, submit, recheck, reset }
}
