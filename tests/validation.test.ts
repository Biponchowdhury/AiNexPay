import { describe, expect, test } from 'bun:test'
import { Amount } from '@/onchain-money'
import { validateAmount, validateRecipient } from '@/lib/validation'

const ME = '0x1111111111111111111111111111111111111111'
const OTHER = '0x2222222222222222222222222222222222222222'
// Valid EIP-55 checksum address (from the EIP-55 specification).
const CHECKSUMMED = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'

describe('validateRecipient', () => {
  test('rejects empty and malformed input', () => {
    expect(validateRecipient('').ok).toBe(false)
    expect(validateRecipient('hello').ok).toBe(false)
    expect(validateRecipient('0x123').ok).toBe(false)
    expect(validateRecipient(`0x${'z'.repeat(40)}`).ok).toBe(false)
  })

  test('accepts lowercase and correctly checksummed addresses', () => {
    expect(validateRecipient(OTHER).ok).toBe(true)
    const result = validateRecipient(CHECKSUMMED)
    expect(result.ok).toBe(true)
    expect(validateRecipient(CHECKSUMMED.toLowerCase()).ok).toBe(true)
  })

  test('rejects a mixed-case address with a bad checksum', () => {
    const bad = CHECKSUMMED.replace('5aAeb', '5AAeb')
    const result = validateRecipient(bad)
    expect(result.ok).toBe(false)
  })

  test('rejects the zero address, self and blocked addresses', () => {
    expect(validateRecipient('0x0000000000000000000000000000000000000000').ok).toBe(false)
    expect(validateRecipient(ME, { self: ME }).ok).toBe(false)
    expect(validateRecipient(OTHER, { blocked: [OTHER] }).ok).toBe(false)
  })
})

describe('validateAmount', () => {
  const usdc = (value: string) => Amount.parse(value, 6)

  test('rejects empty, zero, negative and non-numeric input', () => {
    for (const input of ['', '0', '0.00', '-1', 'abc', '1e3', '1,5']) {
      expect(validateAmount(input, { decimals: 6, symbol: 'USDC' }).ok).toBe(false)
    }
  })

  test('rejects more decimal places than the asset supports', () => {
    const result = validateAmount('1.0000001', { decimals: 6, symbol: 'USDC' })
    expect(result.ok).toBe(false)
  })

  test('parses exactly, without floating point error', () => {
    const result = validateAmount('0.1', { decimals: 6, symbol: 'USDC' })
    expect(result.ok && result.value.raw).toBe(100000n)
    const large = validateAmount('9007199254740993', { decimals: 6, symbol: 'USDC' })
    expect(large.ok && large.value.raw).toBe(9007199254740993000000n)
  })

  test('rejects amounts above the balance', () => {
    expect(validateAmount('10.01', { decimals: 6, symbol: 'USDC', balance: usdc('10') }).ok).toBe(false)
    expect(validateAmount('10', { decimals: 6, symbol: 'USDC', balance: usdc('10') }).ok).toBe(true)
  })

  test('keeps room for the network fee on native sends', () => {
    const rules = { decimals: 6, symbol: 'USDC', balance: usdc('10'), reserve: usdc('0.001') }
    expect(validateAmount('10', rules).ok).toBe(false)
    expect(validateAmount('9.999', rules).ok).toBe(true)
  })
})
