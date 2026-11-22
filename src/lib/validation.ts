import { getAddress, isAddress, type Address } from 'viem'
import { Amount, AmountError } from '@/onchain-money'

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string }

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

export interface RecipientRules {
  /** The connected wallet. Sending to yourself is rejected. */
  self?: string
  /** Addresses that must never receive a payment (token contracts, system addresses). */
  blocked?: readonly string[]
}

/**
 * Validates a recipient address. Accepts lowercase or correctly checksummed addresses and
 * rejects mixed-case addresses with a bad checksum, the zero address (Arc reverts value sent
 * to it), the sender's own address, and any address in `blocked`.
 */
export function validateRecipient(input: string, rules: RecipientRules = {}): Validation<Address> {
  const trimmed = input.trim()
  if (trimmed === '') return { ok: false, error: 'Enter a recipient wallet address.' }
  if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) {
    return { ok: false, error: 'This is not a valid wallet address. It should start with 0x and have 42 characters.' }
  }
  if (!isAddress(trimmed, { strict: true })) {
    return { ok: false, error: 'The address checksum does not match. Check for typos or paste it again.' }
  }
  const address = getAddress(trimmed)
  if (address.toLowerCase() === ZERO_ADDRESS) {
    return { ok: false, error: 'The zero address cannot receive payments on Arc.' }
  }
  if (rules.self && address.toLowerCase() === rules.self.toLowerCase()) {
    return { ok: false, error: 'You cannot send a payment to your own wallet.' }
  }
  if (rules.blocked?.some((blocked) => blocked.toLowerCase() === address.toLowerCase())) {
    return { ok: false, error: 'This is a token or system contract address. Funds sent here could be lost.' }
  }
  return { ok: true, value: address }
}

export interface AmountRules {
  decimals: number
  /** Spendable balance in the same decimals, when known. */
  balance?: Amount
  /** Gas reserve that must stay in the wallet in addition to the amount (native sends only). */
  reserve?: Amount
  symbol: string
}

/**
 * Parses and validates a payment amount typed by the user. Never goes through floating point.
 */
export function validateAmount(input: string, rules: AmountRules): Validation<Amount> {
  const trimmed = input.trim()
  if (trimmed === '') return { ok: false, error: 'Enter an amount.' }
  let amount: Amount
  try {
    amount = Amount.parse(trimmed, rules.decimals)
  } catch (error) {
    if (error instanceof AmountError && error.code === 'TOO_MANY_FRACTION_DIGITS') {
      return { ok: false, error: `${rules.symbol} supports up to ${rules.decimals} decimal places.` }
    }
    return { ok: false, error: 'Enter a valid number, for example 12.50.' }
  }
  if (amount.isNegative() || amount.isZero()) return { ok: false, error: 'The amount must be greater than zero.' }
  if (rules.balance) {
    const needed = rules.reserve ? amount.add(rules.reserve) : amount
    if (needed.gt(rules.balance)) {
      return rules.reserve && amount.lte(rules.balance)
        ? { ok: false, error: `Not enough ${rules.symbol} to cover the amount and the network fee.` }
        : { ok: false, error: `Insufficient balance. You have ${rules.balance.toString()} ${rules.symbol}.` }
    }
  }
  return { ok: true, value: amount }
}
