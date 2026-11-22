import { AlertTriangle } from 'lucide-react'
import { ACTIVE_CHAIN } from '@config/arcMainnet'

interface NetworkBannerProps {
  walletChainId: number | undefined
  switching: boolean
  error: string | null
  onSwitch: () => void
}

/** Shown when the wallet is connected to any network other than the configured Arc network. */
export function NetworkBanner({ walletChainId, switching, error, onSwitch }: NetworkBannerProps) {
  return (
    <div role="alert" className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-300" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-100">Wrong network</p>
          <p className="mt-0.5 text-sm text-amber-100/80">
            Your wallet is on network {walletChainId ?? 'unknown'}. AiNexPay works on {ACTIVE_CHAIN.name}.
          </p>
          {error && <p className="mt-2 text-sm text-amber-200">{error}</p>}
        </div>
      </div>
      <button type="button" onClick={onSwitch} disabled={switching} className="btn-primary mt-3 w-full">
        {switching ? 'Check your wallet…' : `Switch to ${ACTIVE_CHAIN.name}`}
      </button>
    </div>
  )
}
