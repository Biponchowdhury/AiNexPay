import { Amount } from '@/onchain-money'

export function shortAddress(address: string, head = 6, tail = 4): string {
  return address.length <= head + tail + 2 ? address : `${address.slice(0, head)}…${address.slice(-tail)}`
}

export function shortHash(hash: string): string {
  return shortAddress(hash, 10, 8)
}

function groupThousands(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/**
 * Formats a raw token amount for display. Truncates (never rounds up) to `maxFraction`
 * digits, so the screen never shows more money than exists, and pads to `minFraction`.
 */
export function formatToken(raw: bigint, decimals: number, minFraction = 2, maxFraction = 6): string {
  const shown = Math.min(decimals, maxFraction)
  const text = Amount.fromRaw(raw, decimals).toDecimals(shown, 'trunc').toString()
  const negative = text.startsWith('-')
  const [whole = '0', fraction = ''] = text.replace('-', '').split('.')
  const padded = fraction.padEnd(Math.min(minFraction, shown), '0')
  return `${negative ? '-' : ''}${groupThousands(whole)}${padded ? `.${padded}` : ''}`
}

/**
 * Converts an 18-decimal native fee to the 6-decimal ERC-20 view, rounding UP so a gas
 * reserve is never understated.
 */
export function feeToUsdcCeil(feeNative: Amount, usdcDecimals: number): Amount {
  const truncated = feeNative.toDecimals(usdcDecimals, 'trunc')
  const back = truncated.toDecimals(feeNative.decimals)
  return back.lt(feeNative) ? Amount.fromRaw(truncated.raw + 1n, usdcDecimals) : truncated
}

export function formatDateTime(timestampSeconds: number | null): string {
  if (timestampSeconds === null) return 'Awaiting block'
  return new Date(timestampSeconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
