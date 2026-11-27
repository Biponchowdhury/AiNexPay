import { Check, Copy } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import type { Address } from 'viem'
import { ACTIVE_CHAIN } from '@config/arcMainnet'
import { useCopy } from '@/hooks/useCopy'
import { Sheet } from './Sheet'

interface ReceiveSheetProps {
  open: boolean
  address: Address | undefined
  onClose: () => void
}

export function ReceiveSheet({ open, address, onClose }: ReceiveSheetProps) {
  const { copied, copy } = useCopy()

  return (
    <Sheet open={open} title="Receive" onClose={onClose}>
      {address && (
        <div className="flex flex-col items-center">
          <div className="rounded-3xl bg-white p-4 shadow-lg shadow-brand-blue/10 ring-1 ring-ink/10">
            <QRCodeSVG value={address} size={208} level="M" marginSize={0} bgColor="#ffffff" fgColor="#060A1C" title="Wallet address QR code" />
          </div>

          <p className="label mt-6">Your wallet address</p>
          <p className="mt-2 w-full break-all rounded-2xl border border-ink/10 bg-inset/60 px-4 py-3 text-center font-mono text-[13px] leading-relaxed text-ink/90">
            {address}
          </p>

          <button type="button" onClick={() => void copy(address)} className="btn-primary mt-4 w-full">
            {copied ? <Check size={18} /> : <Copy size={18} />}
            {copied ? 'Address copied' : 'Copy address'}
          </button>

          <ol className="mt-6 w-full list-decimal space-y-2 pl-5 text-sm text-ink/65">
            <li>Share this address or let the sender scan the QR code.</li>
            <li>
              The sender must send on <span className="font-medium text-ink">{ACTIVE_CHAIN.name}</span>. Funds sent on another network
              will not arrive here.
            </li>
            <li>Arc confirms in about a second. The payment then shows up in your balance and activity.</li>
          </ol>
        </div>
      )}
    </Sheet>
  )
}
