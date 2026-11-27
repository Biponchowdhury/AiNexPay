import { ArrowDownLeft, ArrowUpRight, Check, Copy, ExternalLink } from 'lucide-react'
import { explorerTxUrl } from '@config/arcMainnet'
import { useCopy } from '@/hooks/useCopy'
import { formatDateTime, formatToken, shortAddress, shortHash } from '@/lib/format'
import type { HistoryItem } from '@/lib/history'
import { StatusBadge } from './StatusBadge'

interface TxRowProps {
  item: HistoryItem
  /** Show the transaction hash and explorer link on the row. */
  detailed?: boolean
}

export function TxRow({ item, detailed = false }: TxRowProps) {
  const { copied, copy } = useCopy()
  const sent = item.direction === 'sent'
  const Icon = sent ? ArrowUpRight : ArrowDownLeft
  const amount = formatToken(item.amountRaw, item.decimals)

  return (
    <li className="px-4 py-3.5 sm:px-5">
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            sent ? 'bg-brand-violet/15 text-accent2' : 'bg-brand-blue/15 text-accent'
          }`}
        >
          <Icon size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[15px] font-semibold">{sent ? 'Sent' : 'Received'}</span>
            <StatusBadge status={item.status} />
          </div>
          <p className="mt-0.5 truncate font-mono text-xs text-fg3" title={item.counterparty}>
            {sent ? 'To' : 'From'} {shortAddress(item.counterparty)}
          </p>
        </div>
        <div className="text-right">
          <p
            className={`font-display text-[15px] font-semibold tabular-nums ${
              item.status === 'failed' ? 'text-fg3 line-through' : sent ? 'text-ink' : 'text-ok'
            }`}
          >
            {sent ? '-' : '+'}
            {amount}
          </p>
          <p className="text-xs text-fg3">{item.symbol}</p>
        </div>
      </div>

      {detailed && (
        <div className="mt-3 grid gap-1.5 pl-[52px] text-xs text-fg3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-mono" title={item.hash}>
              {shortHash(item.hash)}
            </span>
            <button
              type="button"
              onClick={() => void copy(item.hash)}
              aria-label="Copy transaction hash"
              className="flex h-7 w-7 items-center justify-center rounded-full text-fg3 transition hover:bg-ink/10 hover:text-ink"
            >
              {copied ? <Check size={14} className="text-ok" /> : <Copy size={14} />}
            </button>
            <a
              href={explorerTxUrl(item.hash)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-accent transition hover:bg-ink/10"
            >
              View on Arc Explorer <ExternalLink size={12} />
            </a>
          </div>
          <time className="tabular-nums sm:text-right">{formatDateTime(item.timestamp)}</time>
        </div>
      )}
    </li>
  )
}
