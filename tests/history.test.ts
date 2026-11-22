import { describe, expect, test } from 'bun:test'
import { parseExplorerTokenTransfers, parseExplorerTransactions } from '@/lib/history/explorer'
import { mergeHistory } from '@/lib/history'
import type { HistoryItem } from '@/lib/history'

const ME = '0x1111111111111111111111111111111111111111'
const OTHER = '0x2222222222222222222222222222222222222222'
const EURC = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1'
const HASH_A = `0x${'a'.repeat(64)}`
const HASH_B = `0x${'b'.repeat(64)}`
const HASH_C = `0x${'c'.repeat(64)}`

const tx = (overrides: Record<string, unknown>) => ({
  hash: HASH_A,
  from: { hash: ME },
  to: { hash: OTHER },
  value: '1500000000000000000',
  status: 'ok',
  timestamp: '2026-11-22T16:49:22.000000Z',
  block_number: 100,
  ...overrides,
})

describe('explorer transaction parsing', () => {
  test('maps sent and received native payments with exact amounts and status', () => {
    const page = parseExplorerTransactions(
      {
        items: [tx({}), tx({ hash: HASH_B, from: { hash: OTHER }, to: { hash: ME }, status: 'error' }), tx({ hash: HASH_C, status: null })],
        next_page_params: { block_number: 99, index: 0 },
      },
      ME,
      'USDC',
      18,
    )
    expect(page.items.map((item) => [item.direction, item.status])).toEqual([
      ['sent', 'confirmed'],
      ['received', 'failed'],
      ['sent', 'pending'],
    ])
    expect(page.items[0].amountRaw).toBe(1_500_000_000_000_000_000n)
    expect(page.items[0].counterparty).toBe('0x2222222222222222222222222222222222222222')
    expect(page.next).toEqual({ block_number: '99', index: '0' })
  })

  test('skips zero-value calls, unrelated transactions and malformed rows', () => {
    const page = parseExplorerTransactions(
      {
        items: [
          tx({ value: '0' }),
          tx({ from: { hash: OTHER }, to: { hash: '0x3333333333333333333333333333333333333333' } }),
          { hash: 'nope' },
          null,
        ],
      },
      ME,
      'USDC',
      18,
    )
    expect(page.items).toHaveLength(0)
  })

  test('rejects a response that is not a transactions page', () => {
    expect(() => parseExplorerTransactions({ message: 'Just a moment' }, ME, 'USDC', 18)).toThrow()
  })

  test('only reads transfers of supported tokens', () => {
    const tracked = [{ symbol: 'EURC', address: EURC, decimals: 6 }] as const
    const transfer = (token: string) => ({
      transaction_hash: HASH_A,
      from: { hash: OTHER },
      to: { hash: ME },
      token: { address_hash: token },
      total: { value: '2500000' },
      timestamp: '2026-11-22T16:49:22.000000Z',
      block_number: 5,
    })
    const page = parseExplorerTokenTransfers({ items: [transfer(EURC), transfer('0x4444444444444444444444444444444444444444')] }, ME, tracked)
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({ symbol: 'EURC', direction: 'received', amountRaw: 2_500_000n, decimals: 6, status: 'confirmed' })
  })
})

describe('mergeHistory', () => {
  const item = (overrides: Partial<HistoryItem>): HistoryItem => ({
    id: `${HASH_A}:USDC:sent`,
    hash: HASH_A,
    direction: 'sent',
    counterparty: OTHER,
    amountRaw: 1n,
    decimals: 18,
    symbol: 'USDC',
    timestamp: 10,
    blockNumber: 10n,
    status: 'confirmed',
    source: 'explorer',
    ...overrides,
  })

  test('prefers indexed data over the local record of the same payment', () => {
    const merged = mergeHistory([item({ source: 'explorer' })], [item({ source: 'local', status: 'pending', blockNumber: null })])
    expect(merged).toHaveLength(1)
    expect(merged[0].source).toBe('explorer')
  })

  test('sorts pending first, then newest block first', () => {
    const merged = mergeHistory([
      item({ id: 'old', blockNumber: 5n }),
      item({ id: 'new', blockNumber: 50n }),
      item({ id: 'pending', blockNumber: null, status: 'pending', source: 'local' }),
    ])
    expect(merged.map((entry) => entry.id)).toEqual(['pending', 'new', 'old'])
  })
})
