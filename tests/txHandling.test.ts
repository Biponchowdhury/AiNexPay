import { describe, expect, test } from 'bun:test'
import { isRangeTooLarge, isTransientRpcError, parseTxError } from '@/lib/errors'
import { withRetry } from '@/lib/retry'
import { createSingleFlight } from '@/lib/singleFlight'
import { statusForMissingReceipt, statusFromReceipt } from '@/lib/txStatus'

describe('transaction status', () => {
  test('a missing receipt is never confirmed', () => {
    expect(statusFromReceipt(null)).toBe('pending')
    expect(statusFromReceipt(undefined)).toBe('pending')
  })

  test('only a successful receipt confirms, a reverted one fails', () => {
    expect(statusFromReceipt({ status: 'success' })).toBe('confirmed')
    expect(statusFromReceipt({ status: 'reverted' })).toBe('failed')
  })

  test('a transaction the node no longer knows becomes failed only after the grace period', () => {
    const base = { createdAtMs: 0, graceMs: 600_000 }
    expect(statusForMissingReceipt({ ...base, nowMs: 60_000, knownToNode: false })).toBe('pending')
    expect(statusForMissingReceipt({ ...base, nowMs: 700_000, knownToNode: false })).toBe('failed')
    expect(statusForMissingReceipt({ ...base, nowMs: 700_000, knownToNode: true })).toBe('pending')
  })
})

describe('wallet and RPC errors', () => {
  test('a wallet rejection is recognised by code and by message', () => {
    expect(parseTxError({ code: 4001, message: 'x' }).kind).toBe('rejected')
    expect(parseTxError(new Error('User rejected the request.')).kind).toBe('rejected')
    expect(parseTxError({ message: 'outer', cause: { code: 4001 } }).kind).toBe('rejected')
  })

  test('maps common failures to readable messages without leaking raw text', () => {
    const insufficient = parseTxError(new Error('insufficient funds for gas * price + value'))
    expect(insufficient.kind).toBe('insufficient-funds')
    const reverted = parseTxError(new Error('execution reverted: 0xdeadbeef'))
    expect(reverted.kind).toBe('reverted')
    expect(reverted.message).not.toContain('0xdeadbeef')
    expect(parseTxError(new Error('Failed to fetch')).kind).toBe('network')
    expect(parseTxError('???').kind).toBe('unknown')
  })

  test('only transient RPC failures are retried, never rejections or reverts', () => {
    expect(isTransientRpcError({ code: -32014, message: 'block not found' })).toBe(true)
    expect(isTransientRpcError(new Error('HTTP request failed: 503'))).toBe(true)
    expect(isTransientRpcError({ code: 4001 })).toBe(false)
    expect(isTransientRpcError(new Error('execution reverted'))).toBe(false)
  })

  test('detects an oversized eth_getLogs range', () => {
    expect(isRangeTooLarge({ code: -32012, message: 'requested range too large' })).toBe(true)
    expect(isRangeTooLarge(new Error('boom'))).toBe(false)
  })
})

describe('withRetry', () => {
  const fast = { baseDelayMs: 1, maxDelayMs: 4, sleep: () => Promise.resolve() }

  test('retries transient failures a bounded number of times', async () => {
    let calls = 0
    const result = await withRetry(
      () => {
        calls += 1
        return calls < 3 ? Promise.reject(new Error('timeout')) : Promise.resolve('ok')
      },
      { ...fast, retries: 3, shouldRetry: () => true },
    )
    expect(result).toBe('ok')
    expect(calls).toBe(3)
  })

  test('gives up after the retry limit and throws the last error', async () => {
    let calls = 0
    const attempt = withRetry(
      () => {
        calls += 1
        return Promise.reject(new Error(`fail ${calls}`))
      },
      { ...fast, retries: 2, shouldRetry: () => true },
    )
    await expect(attempt).rejects.toThrow('fail 3')
    expect(calls).toBe(3)
  })

  test('does not retry errors that are not transient', async () => {
    let calls = 0
    const attempt = withRetry(
      () => {
        calls += 1
        return Promise.reject(new Error('user rejected'))
      },
      { ...fast, retries: 5, shouldRetry: isTransientRpcError },
    )
    await expect(attempt).rejects.toThrow()
    expect(calls).toBe(1)
  })

  test('backs off exponentially up to the cap', async () => {
    const delays: number[] = []
    const attempt = withRetry(() => Promise.reject(new Error('timeout')), {
      retries: 4,
      baseDelayMs: 100,
      maxDelayMs: 500,
      shouldRetry: () => true,
      sleep: (ms) => {
        delays.push(ms)
        return Promise.resolve()
      },
    })
    await expect(attempt).rejects.toThrow()
    // 100, 200, 400, 500 (capped), each with up to 25% jitter.
    const bases = [100, 200, 400, 500]
    delays.forEach((delay, index) => {
      expect(delay).toBeGreaterThanOrEqual(bases[index])
      expect(delay).toBeLessThanOrEqual(bases[index] * 1.25)
    })
  })
})

describe('duplicate submission guard', () => {
  test('only one submission can be in flight at a time', () => {
    const guard = createSingleFlight()
    expect(guard.tryAcquire()).toBe(true)
    expect(guard.tryAcquire()).toBe(false)
    expect(guard.busy).toBe(true)
    guard.release()
    expect(guard.tryAcquire()).toBe(true)
  })
})
