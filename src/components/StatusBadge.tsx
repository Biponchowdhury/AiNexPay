import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { STATUS_LABEL, type TxStatus } from '@/lib/txStatus'

const STYLE: Record<TxStatus, string> = {
  pending: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  confirmed: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  failed: 'border-red-400/30 bg-red-400/10 text-red-300',
}

export function StatusBadge({ status }: { status: TxStatus }) {
  const Icon = status === 'confirmed' ? CheckCircle2 : status === 'failed' ? XCircle : Clock
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${STYLE[status]}`}>
      <Icon size={12} />
      {STATUS_LABEL[status]}
    </span>
  )
}
