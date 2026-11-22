import { RefreshCw } from 'lucide-react'
import type { Activity } from '@/hooks/useActivity'
import { TxRow } from './TxRow'
import type { HistoryItem } from '@/lib/history'

interface ActivityListProps {
  activity: Activity
  items?: HistoryItem[]
  detailed?: boolean
  emptyHint?: string
}

function Skeleton() {
  return (
    <ul aria-busy="true" aria-label="Loading transactions" className="divide-y divide-white/5">
      {[0, 1, 2].map((key) => (
        <li key={key} className="flex items-center gap-3 px-5 py-4">
          <span className="h-10 w-10 animate-pulse rounded-full bg-white/10" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-24 animate-pulse rounded bg-white/10" />
            <span className="block h-3 w-36 animate-pulse rounded bg-white/5" />
          </span>
          <span className="h-4 w-16 animate-pulse rounded bg-white/10" />
        </li>
      ))}
    </ul>
  )
}

/** Honest provenance line: where the rows came from and how far back they reach. */
function SourceNote({ activity }: { activity: Activity }) {
  if (!activity.source) return null
  const text =
    activity.source === 'explorer'
      ? 'Data from the Arc explorer index.'
      : activity.scannedFromBlock !== undefined
        ? `Read directly from Arc RPC logs (blocks ${activity.scannedFromBlock.toLocaleString()} and newer). Older activity loads on request.`
        : 'Read directly from Arc RPC logs.'
  return <p className="px-5 pb-4 pt-2 text-xs text-white/40">{text}</p>
}

export function ActivityList({ activity, items, detailed = false, emptyHint }: ActivityListProps) {
  const rows = items ?? activity.items

  if (activity.isLoading) return <Skeleton />

  if (activity.isError) {
    return (
      <div className="px-5 py-8 text-center">
        <p className="text-sm text-white/70">We could not load your transactions from Arc right now.</p>
        <button type="button" onClick={activity.refetch} className="btn-secondary mt-4 min-h-[44px]">
          <RefreshCw size={16} /> Try again
        </button>
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <div className="px-5 py-10 text-center">
        <p className="font-display text-base font-medium">No transactions found</p>
        <p className="mx-auto mt-1 max-w-xs text-sm text-white/50">
          {emptyHint ?? 'Payments you send or receive will appear here once they are on Arc.'}
        </p>
        {activity.hasMore && (
          <button type="button" onClick={activity.fetchMore} disabled={activity.isFetchingMore} className="btn-secondary mt-4 min-h-[44px]">
            {activity.isFetchingMore ? 'Searching…' : 'Search older blocks'}
          </button>
        )}
        <SourceNote activity={activity} />
      </div>
    )
  }

  return (
    <>
      <ul className="divide-y divide-white/5">
        {rows.map((item) => (
          <TxRow key={item.id} item={item} detailed={detailed} />
        ))}
      </ul>
      {activity.hasMore && (
        <div className="px-5 pb-2 pt-3 text-center">
          <button type="button" onClick={activity.fetchMore} disabled={activity.isFetchingMore} className="btn-secondary min-h-[44px]">
            {activity.isFetchingMore ? 'Loading…' : 'Load older'}
          </button>
        </div>
      )}
      <SourceNote activity={activity} />
    </>
  )
}
