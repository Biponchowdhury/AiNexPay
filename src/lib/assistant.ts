import type { Address } from 'viem'
import type { PaymentAsset } from '@config/contractAddresses'
import { Amount } from '@/onchain-money'
import { formatToken, shortAddress } from './format'
import type { HistoryItem } from './history'
import { STATUS_LABEL } from './txStatus'
import { validateAmount, validateRecipient } from './validation'

/**
 * The AiNexPay payment assistant.
 *
 * It is a deterministic command assistant, not a language model: it reads plain-English
 * requests with fixed rules, so it needs no API key, sends no data anywhere, and cannot be
 * talked into anything. It never moves money. A payment request becomes a draft that opens
 * the normal Send screen, where the fee, review and wallet confirmation still apply.
 */

export interface SendDraft {
  symbol: string
  recipient: Address
  /** Decimal string exactly as the user wrote it, or null when `max` is set. */
  amount: string | null
  max: boolean
}

export interface PartialSend {
  symbol?: string
  recipient?: string
  amount?: string
  max?: boolean
}

export type Intent =
  | { kind: 'send' }
  | { kind: 'balance' }
  | { kind: 'history'; filter: 'all' | 'sent' | 'received'; count: number }
  | { kind: 'receive' }
  | { kind: 'fees' }
  | { kind: 'cancel' }
  | { kind: 'help' }
  | { kind: 'unknown' }

export interface AssistantContext {
  self: Address
  balances: Record<string, bigint> | undefined
  assets: readonly PaymentAsset[]
  recent: readonly HistoryItem[]
  /** Addresses a payment must never be drafted to (token and system contracts). */
  blocked: readonly string[]
}

export interface AssistantReply {
  text: string
  draft?: SendDraft
  notes?: string[]
  /** Details still needed to finish a payment draft, kept for the next message. */
  pending: PartialSend | null
  action?: 'receive' | 'history'
}

const ADDRESS_LIKE = /0x[0-9a-fA-F]+/g
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+/
const SEND_VERB = /\b(send|pay|transfer|wire|give|tip)\b/i
const MAX_WORDS = /\b(all|everything|max|maximum|entire|whole)\b/i
const COMMA_DECIMAL = /\d,\d{1,2}(?!\d)/

const SYMBOLS: Array<[RegExp, string]> = [
  [/\b(usdc|usd|dollars?|bucks)\b|\$/i, 'USDC'],
  [/\b(eurc|eur|euros?)\b|€/i, 'EURC'],
]

export interface ExtractedFields extends PartialSend {
  addressCount: number
  commaDecimal: boolean
}

/** Pulls payment details out of a message. Nothing is validated here. */
export function extractSendFields(text: string): ExtractedFields {
  const addresses = Array.from(new Set((text.match(ADDRESS_LIKE) ?? [])))
  const withoutAddresses = text.replace(ADDRESS_LIKE, ' ')
  const numberMatch = NUMBER.exec(withoutAddresses)
  const symbol = SYMBOLS.find(([pattern]) => pattern.test(withoutAddresses))?.[1]
  const fields: ExtractedFields = {
    addressCount: addresses.length,
    commaDecimal: COMMA_DECIMAL.test(withoutAddresses),
  }
  if (addresses.length > 0) fields.recipient = addresses[0]
  if (numberMatch) fields.amount = numberMatch[0].replace(/,/g, '')
  if (symbol) fields.symbol = symbol
  if (MAX_WORDS.test(withoutAddresses)) fields.max = true
  return fields
}

export function parseIntent(text: string): Intent {
  const message = text.trim()
  if (message === '') return { kind: 'help' }
  if (/\b(cancel|never ?mind|forget it|reset|start over)\b/i.test(message)) return { kind: 'cancel' }

  const fields = extractSendFields(message)
  const hasDetail = fields.recipient !== undefined || fields.amount !== undefined || fields.max === true
  const startsWithVerb = /^\s*(please\s+)?(can you\s+|could you\s+|i want to\s+|i'd like to\s+|let'?s\s+)?(send|pay|transfer|wire|give|tip)\b/i.test(message)
  if (SEND_VERB.test(message) && (hasDetail || startsWithVerb) && !/\b(did|have|how much|what)\b/i.test(message)) {
    return { kind: 'send' }
  }

  const askingAboutPast = /\b(did i|have i|what (did|have) i)\b/i.test(message) && /\b(receive|received|get|got|send|sent|pay|paid)\b/i.test(message)
  if (!askingAboutPast) {
    if (/\b(help|what can you do|commands?|how do you work)\b/i.test(message)) return { kind: 'help' }
    if (/\b(receive|my address|qr|deposit|get paid|payment request|request (a )?payment)\b/i.test(message)) return { kind: 'receive' }
    if (/\b(fees?|gas|cost|charge)\b/i.test(message)) return { kind: 'fees' }
    if (/\b(balance|how much (do i have|money|usdc|eurc)|funds|wallet total)\b/i.test(message)) return { kind: 'balance' }
  }
  if (askingAboutPast || /\b(history|transactions?|payments?|activity|sent|received|incoming|outgoing|recent|last)\b/i.test(message)) {
    const filter = /\b(received|receive|incoming|got paid|got|came in)\b/i.test(message)
      ? 'received'
      : /\b(sent|send|outgoing|paid|pay)\b/i.test(message)
        ? 'sent'
        : 'all'
    const requested = /\blast\s+(\d{1,2})\b/i.exec(message) ?? /\b(\d{1,2})\s+(?:recent|latest|last)\b/i.exec(message)
    const count = Math.min(10, Math.max(1, requested ? Number(requested[1]) : 5))
    return { kind: 'history', filter, count }
  }
  return { kind: 'unknown' }
}

export const HELP_TEXT =
  'I can help with payments in plain English. Try:\n' +
  '• "Send 5 USDC to 0x…" to prepare a payment\n' +
  '• "What is my balance?"\n' +
  '• "Show my last 5 payments" or "What did I receive?"\n' +
  '• "How do I receive money?"\n' +
  '• "What are the fees?"\n' +
  'I never send money myself. Every payment opens the Send screen where you check the details and confirm in your wallet.'

function mergePending(previous: PartialSend | null, next: ExtractedFields): PartialSend {
  const merged: PartialSend = { ...(previous ?? {}) }
  if (next.recipient !== undefined) merged.recipient = next.recipient
  if (next.amount !== undefined) {
    merged.amount = next.amount
    merged.max = undefined
  }
  if (next.max) {
    merged.max = true
    merged.amount = undefined
  }
  if (next.symbol !== undefined) merged.symbol = next.symbol
  return merged
}

function respondToSend(fields: ExtractedFields, pending: PartialSend | null, ctx: AssistantContext): AssistantReply {
  if (fields.commaDecimal) {
    return { text: 'Please write decimals with a dot, for example 1.50, so there is no mix-up with thousands.', pending }
  }
  if (fields.addressCount > 1) {
    return { text: 'I found more than one address. Please send to one recipient at a time.', pending }
  }
  const partial = mergePending(pending, fields)
  const symbol = partial.symbol ?? 'USDC'
  const asset = ctx.assets.find((candidate) => candidate.symbol === symbol)
  if (!asset) {
    return { text: `${symbol} is not available for payments on this network. You can send ${ctx.assets.map((a) => a.symbol).join(' or ')}.`, pending: null }
  }

  const missing: string[] = []
  if (!partial.recipient) missing.push('the recipient address')
  if (partial.amount === undefined && !partial.max) missing.push('the amount')
  if (missing.length > 0) {
    return { text: `Almost there. I still need ${missing.join(' and ')}.`, pending: partial }
  }

  const recipient = validateRecipient(partial.recipient ?? '', { self: ctx.self, blocked: ctx.blocked })
  if (!recipient.ok) return { text: `I can't use that address. ${recipient.error}`, pending: { ...partial, recipient: undefined } }

  const balanceRaw = ctx.balances?.[asset.symbol]
  const balance = balanceRaw === undefined ? undefined : Amount.fromRaw(balanceRaw, asset.decimals)
  if (!partial.max) {
    const amount = validateAmount(partial.amount ?? '', { decimals: asset.decimals, symbol: asset.symbol, balance })
    if (!amount.ok) return { text: `I can't prepare that payment. ${amount.error}`, pending: { ...partial, amount: undefined } }
  } else if (balance && !balance.isPositive()) {
    return { text: `Your ${asset.symbol} balance is empty, so there is nothing to send.`, pending: null }
  }

  const known = ctx.recent.some((item) => item.counterparty.toLowerCase() === recipient.value.toLowerCase())
  const notes = [
    known
      ? 'You have paid or received from this address before.'
      : 'This is a new address for you. Payments on Arc are final, so double-check every character.',
  ]
  if (asset.kind === 'native') notes.push('The network fee is paid in USDC from the same balance.')
  const amountText = partial.max ? `all your ${asset.symbol}` : `${partial.amount} ${asset.symbol}`
  return {
    text: `Ready: send ${amountText} to ${shortAddress(recipient.value, 8, 6)}. Nothing is sent yet. Open the Send screen to see the fee and confirm in your wallet.`,
    draft: { symbol: asset.symbol, recipient: recipient.value, amount: partial.max ? null : (partial.amount ?? null), max: partial.max === true },
    notes,
    pending: null,
  }
}

function describe(item: HistoryItem): string {
  const sent = item.direction === 'sent'
  const when = item.timestamp === null ? 'just now' : new Date(item.timestamp * 1000).toLocaleDateString()
  return `${sent ? 'Sent' : 'Received'} ${formatToken(item.amountRaw, item.decimals)} ${item.symbol} ${sent ? 'to' : 'from'} ${shortAddress(item.counterparty)} · ${STATUS_LABEL[item.status]} · ${when}`
}

/** Turns one user message into one reply. Pure: all inputs are passed in. */
export function respond(text: string, ctx: AssistantContext, pending: PartialSend | null): AssistantReply {
  const intent = parseIntent(text)
  const fields = extractSendFields(text)

  // A short follow-up such as an address or an amount continues an unfinished payment.
  const continuesDraft =
    pending !== null && intent.kind === 'unknown' && (fields.recipient !== undefined || fields.amount !== undefined || fields.max === true)
  if (intent.kind === 'send' || continuesDraft) return respondToSend(fields, pending, ctx)

  switch (intent.kind) {
    case 'cancel':
      return { text: pending ? 'Okay, I dropped that payment.' : 'Nothing to cancel.', pending: null }
    case 'help':
      return { text: HELP_TEXT, pending }
    case 'balance': {
      if (!ctx.balances) return { text: "I couldn't read your balance just now. Try again in a moment.", pending }
      const lines = ctx.assets.map((asset) => `${formatToken(ctx.balances?.[asset.symbol] ?? 0n, asset.decimals)} ${asset.symbol}`)
      return { text: `Your balance: ${lines.join(' · ')}.\nUSDC is also what pays the network fee.`, pending }
    }
    case 'receive':
      return { text: 'Open Receive to see your address and QR code. Senders must use the same Arc network.', pending, action: 'receive' }
    case 'fees':
      return {
        text: 'Network fees on Arc are paid in USDC from the same balance. The Send screen shows the maximum fee for your exact payment before you confirm.',
        pending,
      }
    case 'history': {
      const rows = ctx.recent.filter((item) => intent.filter === 'all' || item.direction === intent.filter).slice(0, intent.count)
      if (rows.length === 0) {
        return { text: 'I did not find matching payments in your recent activity. Open the full history to search older blocks.', pending, action: 'history' }
      }
      return { text: `${rows.map(describe).join('\n')}\nThis covers your most recent activity. The full history has the rest.`, pending, action: 'history' }
    }
    default:
      return { text: `I didn't catch that. ${HELP_TEXT}`, pending }
  }
}
