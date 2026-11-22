import { erc20Abi, type Address, type PublicClient } from 'viem'
import { ACTIVE_CHAIN_ID, MIN_MAX_FEE_PER_GAS, NATIVE_DECIMALS, USDC_ERC20_DECIMALS } from '@config/arcMainnet'
import type { PaymentAsset } from '@config/contractAddresses'
import { Amount, usdcToGasToken } from '@/onchain-money'
import { feeToUsdcCeil } from '@/lib/format'
import { parseTxError } from '@/lib/errors'

export interface FeeEstimate {
  gasLimit: bigint
  maxFeePerGas: bigint
  maxPriorityFeePerGas: bigint
  /** Upper bound of the fee in the 18-decimal native view, used for the transaction itself. */
  maxFeeNative: Amount
  /** The same bound in the 6-decimal view, rounded up, used for display and balance checks. */
  maxFeeUsdc: Amount
}

export interface FeeInput {
  asset: PaymentAsset
  from: Address
  to: Address
  /** Amount in the asset's 6-decimal ERC-20 view. */
  amount: Amount
}

export class FeeEstimateError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FeeEstimateError'
  }
}

/** Gas limit headroom over the node's estimate. */
const GAS_BUFFER_NUM = 12n
const GAS_BUFFER_DEN = 10n

export async function estimateFee(client: PublicClient, input: FeeInput): Promise<FeeEstimate> {
  let gas: bigint
  try {
    if (input.asset.kind === 'native') {
      gas = await client.estimateGas({
        account: input.from,
        to: input.to,
        value: usdcToGasToken(ACTIVE_CHAIN_ID, input.amount).raw,
      })
    } else {
      if (!input.asset.address) throw new FeeEstimateError('This asset is not configured.')
      gas = await client.estimateContractGas({
        address: input.asset.address,
        abi: erc20Abi,
        functionName: 'transfer',
        args: [input.to, input.amount.raw],
        account: input.from,
      })
    }
  } catch (error) {
    if (error instanceof FeeEstimateError) throw error
    const parsed = parseTxError(error)
    throw new FeeEstimateError(
      parsed.kind === 'network' || parsed.kind === 'unknown'
        ? 'Could not estimate the network fee. Check your connection and try again.'
        : parsed.kind === 'insufficient-funds'
          ? parsed.message
          : 'The network would reject this transfer. The recipient may not be able to receive it.',
    )
  }

  const fees = await client.estimateFeesPerGas()
  // Arc silently drops transactions below a 20 gwei maxFeePerGas, so never go under the floor.
  const maxFeePerGas = fees.maxFeePerGas > MIN_MAX_FEE_PER_GAS ? fees.maxFeePerGas : MIN_MAX_FEE_PER_GAS
  const maxPriorityFeePerGas = fees.maxPriorityFeePerGas < maxFeePerGas ? fees.maxPriorityFeePerGas : maxFeePerGas
  const gasLimit = (gas * GAS_BUFFER_NUM) / GAS_BUFFER_DEN
  const maxFeeNative = Amount.fromRaw(gasLimit * maxFeePerGas, NATIVE_DECIMALS)
  return {
    gasLimit,
    maxFeePerGas,
    maxPriorityFeePerGas,
    maxFeeNative,
    maxFeeUsdc: feeToUsdcCeil(maxFeeNative, USDC_ERC20_DECIMALS),
  }
}
