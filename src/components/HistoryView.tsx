import { useMemo, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import type { Address, PublicClient } from 'viem'
import { useFullActivity } from '@/hooks/useActivity'
import { ActivityList } from './ActivityList'

type Filter = 'all' | 'sent' | 'received'

interface HistoryViewProps {
  client: PublicClient | undefined
  address: Address
  onBack: () => void
}

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'sent', label: 'Sent' },
  { id: 'received', label: 'Received' },
]

export function HistoryView({ client, address, onBack }: HistoryViewProps) {
  const activity = useFullActivity(client, address)
  const [filter, setFilter] = useState<Filter>('all')
  const items = useMemo(
    () => (filter === 'all' ? activity.items : activity.items.filter((item) => item.direction === filter)),
    [activity.items, filter],
  )

  return (
    <section aria-label="Transaction history">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack} className="btn-ghost -ml-3 min-h-[44px]">
          <ArrowLeft size={18} /> Back
        </button>
        <button type="button" onClick={activity.refetch} className="btn-ghost min-h-[44px]" aria-label="Refresh history">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em]">Transaction history</h1>

      <div className="mt-4 flex gap-2" role="tablist" aria-label="Filter transactions">
        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={filter === option.id}
            onClick={() => setFilter(option.id)}
            className={`min-h-[40px] rounded-full border px-4 text-sm font-medium transition ${
              filter === option.id ? 'border-brand-blue/50 bg-brand-blue/15 text-white' : 'border-white/10 text-white/60 hover:text-white'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="card mt-4 overflow-hidden">
        <ActivityList
          activity={activity}
          items={items}
          detailed
          emptyHint={filter === 'all' ? undefined : `No ${filter} payments found yet.`}
        />
      </div>
    </section>
  )
}
