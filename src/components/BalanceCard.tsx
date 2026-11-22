import { ArrowDownLeft, ArrowUpRight, Check, Copy, ExternalLink, RefreshCw } from 'lucide-react'
import type { Address } from 'viem'
import { TokenUSDC } from '@web3icons/react'
import { ACTIVE_CHAIN, explorerAddressUrl } from '@config/arcMainnet'
import { PAYMENT_ASSETS } from '@config/contractAddresses'
import type { BalanceMap } from '@/hooks/useBalances'
import type { LiveMode } from '@/hooks/useLiveUpdates'
import { useCopy } from '@/hooks/useCopy'
import { formatToken, shortAddress } from '@/lib/format'

interface BalanceCardProps {
  address: Address
  balances: BalanceMap | undefined
  loading: boolean
  failed: boolean
  refreshing: boolean
  live: LiveMode
  canSend: boolean
  onSend: () => void
  onReceive: () => void
  onRefresh: () => void
}

const LIVE_LABEL: Record<LiveMode, string> = {
  live: 'Live updates on',
  connecting: 'Connecting to live updates',
  polling: 'Refreshing automatically',
}

export function BalanceCard({ address, balances, loading, failed, refreshing, live, canSend, onSend, onReceive, onRefresh }: BalanceCardProps) {
  const { copied, copy } = useCopy()
  const usdc = balances?.USDC
  const others = PAYMENT_ASSETS.filter((asset) => asset.symbol !== 'USDC')

  return (
    <section className="card p-6 sm:p-7" aria-label="Wallet balance">
      <div className="flex items-start justify-between">
        <div>
          <p className="label">Your balance</p>
          <div className="mt-3 flex items-end gap-2">
            {loading ? (
              <span className="h-12 w-44 animate-pulse rounded-xl bg-white/10" aria-label="Loading balance" />
            ) : failed || usdc === undefined ? (
              <span className="font-display text-3xl font-semibold text-white/50">Unavailable</span>
            ) : (
              <span className="font-display text-5xl font-semibold leading-none tracking-[-0.03em] tabular-nums">
                {formatToken(usdc, 6)}
              </span>
            )}
            <span className="mb-1 inline-flex items-center gap-1.5 text-base font-medium text-white/70">
              <TokenUSDC variant="branded" size={20} /> USDC
            </span>
          </div>
          {others.map((asset) => (
            <p key={asset.symbol} className="mt-2 text-sm text-white/60 tabular-nums">
              {balances?.[asset.symbol] !== undefined ? formatToken(balances[asset.symbol], asset.decimals) : '—'} {asset.symbol}
            </p>
          ))}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh balance"
          title="Refresh"
          className="flex h-10 w-10 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/50">
        <span className="inline-flex items-center gap-1.5 font-mono text-[13px] text-white/70" title={address}>
          {shortAddress(address, 8, 6)}
          <button
            type="button"
            onClick={() => void copy(address)}
            aria-label="Copy wallet address"
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-white/10"
          >
            {copied ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
          </button>
          <a
            href={explorerAddressUrl(address)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View address on Arc Explorer"
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-white/10"
          >
            <ExternalLink size={14} />
          </a>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${live === 'live' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          {LIVE_LABEL[live]} on {ACTIVE_CHAIN.name}
        </span>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <button type="button" onClick={onSend} disabled={!canSend} className="btn-primary min-h-[52px]">
          <ArrowUpRight size={18} /> Send
        </button>
        <button type="button" onClick={onReceive} className="btn-secondary min-h-[52px]">
          <ArrowDownLeft size={18} /> Receive
        </button>
      </div>
    </section>
  )
}
