import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { STATUS_LABEL, type TxStatus } from '@/lib/txStatus'

const STYLE: Record<TxStatus, string> = {
  pending: 'border-warn/30 bg-warn/10 text-warn',
  confirmed: 'border-ok/30 bg-ok/10 text-ok',
  failed: 'border-bad/30 bg-bad/10 text-bad',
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
