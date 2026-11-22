import { CheckCircle2, ExternalLink, Loader2, RefreshCw, XCircle, Clock } from 'lucide-react'
import { explorerTxUrl } from '@config/arcMainnet'
import type { SendState } from '@/hooks/useSendPayment'
import { formatToken, shortAddress } from '@/lib/format'

interface SendStatusProps {
  state: SendState
  symbol: string
  amountRaw: bigint
  decimals: number
  to: string
  onRecheck: () => void
  onDone: () => void
  onNew: () => void
}

/**
 * Live payment status. "Confirmed" is shown only after the chain returns a successful receipt.
 */
export function SendStatus({ state, symbol, amountRaw, decimals, to, onRecheck, onDone, onNew }: SendStatusProps) {
  const amount = `${formatToken(amountRaw, decimals)} ${symbol}`

  const view = {
    'awaiting-wallet': {
      icon: <Loader2 size={34} className="animate-spin text-brand-blue" />,
      title: 'Confirm in your wallet',
      body: `Open your wallet and approve sending ${amount} to ${shortAddress(to)}. Check the amount and address in the wallet before you approve. Keep this window open.`,
    },
    confirming: {
      icon: <Loader2 size={34} className="animate-spin text-brand-violet" />,
      title: 'Waiting for confirmation',
      body: 'Your payment was submitted. It is not complete until Arc confirms it.',
    },
    confirmed: {
      icon: <CheckCircle2 size={38} className="text-emerald-400" />,
      title: 'Payment confirmed',
      body: `${amount} was sent to ${shortAddress(to)} and confirmed on Arc.`,
    },
    failed: {
      icon: <XCircle size={38} className="text-red-400" />,
      title: 'Payment failed',
      body: state.error?.message ?? 'The payment did not go through. No funds were moved.',
    },
    unconfirmed: {
      icon: <Clock size={36} className="text-amber-300" />,
      title: 'Not confirmed yet',
      body: 'Arc has not confirmed this payment yet. It may still go through, so do not send it again. Check again in a moment, or open it in the explorer.',
    },
    idle: { icon: null, title: '', body: '' },
  }[state.phase]

  const terminal = state.phase === 'confirmed' || state.phase === 'failed'

  return (
    <div className="flex flex-col items-center pt-2 text-center" aria-live="polite">
      <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">{view.icon}</div>
      <h3 className="mt-5 font-display text-xl font-semibold">{view.title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/65">{view.body}</p>

      {state.hash && (
        <div className="mt-5 w-full rounded-2xl border border-white/10 bg-navy-950/60 px-4 py-3 text-left">
          <p className="label">Transaction hash</p>
          <p className="mt-1 break-all font-mono text-xs text-white/80" title={state.hash}>
            {state.hash}
          </p>
          <a
            href={explorerTxUrl(state.hash)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-blue hover:underline"
          >
            View on Arc Explorer <ExternalLink size={14} />
          </a>
          {state.blockNumber !== null && (
            <p className="mt-2 text-xs text-white/50">Confirmed in block {state.blockNumber.toLocaleString()}</p>
          )}
        </div>
      )}

      <div className="mt-6 flex w-full flex-col gap-3">
        {state.phase === 'unconfirmed' && (
          <button type="button" onClick={onRecheck} className="btn-primary w-full">
            <RefreshCw size={17} /> Check again
          </button>
        )}
        {terminal && (
          <>
            <button type="button" onClick={onDone} className="btn-primary w-full">
              Done
            </button>
            <button type="button" onClick={onNew} className="btn-ghost w-full">
              Send another payment
            </button>
          </>
        )}
        {state.phase === 'unconfirmed' && (
          <button type="button" onClick={onDone} className="btn-ghost w-full">
            Close and keep tracking in activity
          </button>
        )}
      </div>
    </div>
  )
}
