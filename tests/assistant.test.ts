import { describe, expect, test } from 'bun:test'
import type { PaymentAsset } from '@config/contractAddresses'
import { extractSendFields, parseIntent, respond, type AssistantContext } from '@/lib/assistant'
import type { HistoryItem } from '@/lib/history'

const ME = '0x1111111111111111111111111111111111111111'
const FRIEND = '0x2222222222222222222222222222222222222222'
const STRANGER = '0x3333333333333333333333333333333333333333'
const TOKEN = '0x3600000000000000000000000000000000000000'

const assets: PaymentAsset[] = [
  { symbol: 'USDC', name: 'USDC', kind: 'native', address: TOKEN, decimals: 6 },
  { symbol: 'EURC', name: 'EURC', kind: 'erc20', address: '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1', decimals: 6 },
]

const past: HistoryItem = {
  id: 'a',
  hash: `0x${'a'.repeat(64)}`,
  direction: 'sent',
  counterparty: FRIEND,
  amountRaw: 5_000_000_000_000_000_000n,
  decimals: 18,
  symbol: 'USDC',
  timestamp: 1_795_000_000,
  blockNumber: 1n,
  status: 'confirmed',
  source: 'explorer',
}

const ctx = (overrides: Partial<AssistantContext> = {}): AssistantContext => ({
  self: ME,
  balances: { USDC: 12_500_000n, EURC: 0n },
  assets,
  recent: [past],
  blocked: [TOKEN],
  ...overrides,
})

describe('intent parsing', () => {
  test('recognises payment requests, questions and history queries', () => {
    expect(parseIntent(`Send 5 USDC to ${FRIEND}`).kind).toBe('send')
    expect(parseIntent('please pay 12.5 usdc').kind).toBe('send')
    expect(parseIntent('send').kind).toBe('send')
    expect(parseIntent('What is my balance?').kind).toBe('balance')
    expect(parseIntent('how do I receive money').kind).toBe('receive')
    expect(parseIntent('what are the fees').kind).toBe('fees')
    expect(parseIntent('help').kind).toBe('help')
    expect(parseIntent('cancel').kind).toBe('cancel')
    expect(parseIntent('blah blah').kind).toBe('unknown')
  })

  test('questions about the past are history, not payments', () => {
    expect(parseIntent('how much did I send last week')).toMatchObject({ kind: 'history', filter: 'sent' })
    expect(parseIntent('what did I receive?')).toMatchObject({ kind: 'history', filter: 'received' })
    expect(parseIntent('show my last 3 payments')).toMatchObject({ kind: 'history', count: 3 })
    expect(parseIntent('last 99 payments')).toMatchObject({ count: 10 })
  })

  test('extracts exact amounts, symbols and addresses', () => {
    const fields = extractSendFields(`send 1,250.50 euros to ${FRIEND}`)
    expect(fields).toMatchObject({ amount: '1250.50', symbol: 'EURC', recipient: FRIEND, addressCount: 1 })
    expect(extractSendFields('send all my usdc').max).toBe(true)
    expect(extractSendFields(`pay ${FRIEND} and ${STRANGER}`).addressCount).toBe(2)
  })
})

describe('payment drafts', () => {
  test('a complete request becomes a draft and never a transaction', () => {
    const reply = respond(`Send 5 USDC to ${FRIEND}`, ctx(), null)
    expect(reply.draft).toEqual({ symbol: 'USDC', recipient: FRIEND, amount: '5', max: false })
    expect(reply.text).toContain('Nothing is sent yet')
    expect(reply.notes?.[0]).toContain('before')
  })

  test('warns when the address is new to the user', () => {
    const reply = respond(`send 1 usdc to ${STRANGER}`, ctx(), null)
    expect(reply.draft?.recipient).toBe(STRANGER)
    expect(reply.notes?.[0]).toContain('new address')
  })

  test('asks for missing details and completes the draft from follow-ups', () => {
    const first = respond('send 3 usdc', ctx(), null)
    expect(first.draft).toBeUndefined()
    expect(first.text).toContain('recipient address')
    expect(first.pending).toEqual({ amount: '3', max: undefined, symbol: 'USDC' })

    const second = respond(FRIEND, ctx(), first.pending)
    expect(second.draft).toMatchObject({ recipient: FRIEND, amount: '3', symbol: 'USDC' })
    expect(second.pending).toBeNull()
  })

  test('refuses invalid addresses, self, token contracts and zero amounts', () => {
    expect(respond('send 5 usdc to 0x1234', ctx(), null).draft).toBeUndefined()
    expect(respond(`send 5 usdc to ${ME}`, ctx(), null).text).toContain('your own wallet')
    expect(respond(`send 5 usdc to ${TOKEN}`, ctx(), null).draft).toBeUndefined()
    expect(respond(`send 0 usdc to ${FRIEND}`, ctx(), null).draft).toBeUndefined()
  })

  test('refuses amounts above the balance and too many decimals', () => {
    expect(respond(`send 50 usdc to ${FRIEND}`, ctx(), null).text).toContain('Insufficient balance')
    expect(respond(`send 1.1234567 usdc to ${FRIEND}`, ctx(), null).draft).toBeUndefined()
  })

  test('does not guess when decimals use a comma or two addresses are given', () => {
    expect(respond(`send 1,5 usdc to ${FRIEND}`, ctx(), null).draft).toBeUndefined()
    expect(respond(`send 1 usdc to ${FRIEND} and ${STRANGER}`, ctx(), null).draft).toBeUndefined()
  })

  test('send-all drafts carry max instead of a number', () => {
    const reply = respond(`send all my usdc to ${FRIEND}`, ctx(), null)
    expect(reply.draft).toEqual({ symbol: 'USDC', recipient: FRIEND, amount: null, max: true })
  })

  test('cancel clears a pending draft', () => {
    const reply = respond('cancel', ctx(), { amount: '3' })
    expect(reply.pending).toBeNull()
  })
})

describe('read-only answers', () => {
  test('reports balances from the loaded data and admits when it has none', () => {
    expect(respond('my balance', ctx(), null).text).toContain('12.50 USDC')
    expect(respond('my balance', ctx({ balances: undefined }), null).text).toContain("couldn't read")
  })

  test('summarises recent payments only from provided activity', () => {
    const reply = respond('show my last payments', ctx(), null)
    expect(reply.text).toContain('Sent 5.00 USDC')
    expect(reply.action).toBe('history')
    expect(respond('what did I receive', ctx(), null).text).toContain('did not find')
  })
})
