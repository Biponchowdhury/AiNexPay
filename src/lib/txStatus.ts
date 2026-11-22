export type TxStatus = 'pending' | 'confirmed' | 'failed'

/** Minimal receipt shape needed to decide a status. */
export interface ReceiptLike {
  status: 'success' | 'reverted'
}

/**
 * The only place a payment becomes "confirmed". A missing receipt is pending, never success,
 * and a reverted receipt is failed. The status comes from the chain's receipt, not from the UI.
 */
export function statusFromReceipt(receipt: ReceiptLike | null | undefined): TxStatus {
  if (!receipt) return 'pending'
  return receipt.status === 'success' ? 'confirmed' : 'failed'
}

/**
 * A submitted transaction with no receipt and no mempool entry long after submission was
 * dropped or never included. It is reported as failed so it is never shown as pending forever.
 */
export function statusForMissingReceipt(args: {
  createdAtMs: number
  nowMs: number
  knownToNode: boolean
  graceMs: number
}): TxStatus {
  if (args.knownToNode) return 'pending'
  return args.nowMs - args.createdAtMs > args.graceMs ? 'failed' : 'pending'
}

export const STATUS_LABEL: Record<TxStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  failed: 'Failed',
}
