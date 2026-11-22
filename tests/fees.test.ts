import { describe, expect, test } from 'bun:test'
import type { PublicClient } from 'viem'
import { MIN_MAX_FEE_PER_GAS } from '@config/arcMainnet'
import { PAYMENT_ASSETS } from '@config/contractAddresses'
import { estimateFee } from '@/hooks/useFeeEstimate'
import { feeToUsdcCeil, formatToken } from '@/lib/format'
import { Amount, usdcToGasToken } from '@/onchain-money'

const FROM = '0x1111111111111111111111111111111111111111'
const TO = '0x2222222222222222222222222222222222222222'

function fakeClient(gas: bigint, maxFeePerGas: bigint): PublicClient {
  return {
    estimateGas: () => Promise.resolve(gas),
    estimateFeesPerGas: () => Promise.resolve({ maxFeePerGas, maxPriorityFeePerGas: 1n }),
  } as unknown as PublicClient
}

describe('fee estimation', () => {
  const usdc = PAYMENT_ASSETS[0]

  test('never goes below the 20 gwei floor Arc enforces', async () => {
    const fee = await estimateFee(fakeClient(21_000n, 1_000_000_000n), {
      asset: usdc,
      from: FROM,
      to: TO,
      amount: Amount.parse('1', 6),
    })
    expect(fee.maxFeePerGas).toBe(MIN_MAX_FEE_PER_GAS)
  })

  test('keeps a higher fee from the node and adds gas headroom', async () => {
    const fee = await estimateFee(fakeClient(21_000n, 50_000_000_000n), {
      asset: usdc,
      from: FROM,
      to: TO,
      amount: Amount.parse('1', 6),
    })
    expect(fee.maxFeePerGas).toBe(50_000_000_000n)
    expect(fee.gasLimit).toBe(25_200n)
    expect(fee.maxFeeNative.raw).toBe(25_200n * 50_000_000_000n)
  })

  test('rounds the displayed fee up so a reserve is never understated', async () => {
    const fee = await estimateFee(fakeClient(21_000n, 20_000_000_000n), {
      asset: usdc,
      from: FROM,
      to: TO,
      amount: Amount.parse('1', 6),
    })
    // 25,200 gas * 20 gwei = 0.000504 USDC exactly.
    expect(fee.maxFeeUsdc.toString()).toBe('0.000504')
    const odd = feeToUsdcCeil(Amount.fromRaw(504_000_000_000_001n, 18), 6)
    expect(odd.raw).toBe(505n)
  })
})

describe('amount units', () => {
  test('native sends use the 18-decimal view, display uses 6', () => {
    const amount = Amount.parse('1.5', 6)
    expect(usdcToGasToken(5042, amount).raw).toBe(1_500_000_000_000_000_000n)
    expect(formatToken(1_500_000n, 6)).toBe('1.50')
    expect(formatToken(420n, 6)).toBe('0.00042')
  })
})
