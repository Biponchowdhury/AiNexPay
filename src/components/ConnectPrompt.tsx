import { ConnectKitButton } from 'connectkit'
import { ArrowDownLeft, ArrowUpRight, History, ShieldCheck } from 'lucide-react'
import { ACTIVE_CHAIN } from '@config/arcMainnet'
import { Logo } from './Header'

const POINTS = [
  { icon: ArrowUpRight, title: 'Send', text: 'Pay any wallet address in a few taps.' },
  { icon: ArrowDownLeft, title: 'Receive', text: 'Share your address or QR code.' },
  { icon: History, title: 'Track', text: 'Every payment, with its live status.' },
]

export function ConnectPrompt() {
  return (
    <section className="card mt-6 p-7 text-center sm:p-10" aria-label="Connect your wallet">
      <div className="mx-auto flex w-fit rounded-2xl bg-white/5 p-3">
        <Logo size={44} />
      </div>
      <h1 className="mt-6 text-balance font-display text-3xl font-semibold leading-tight tracking-[-0.03em] sm:text-4xl">
        Simple USDC payments on {ACTIVE_CHAIN.name}
      </h1>
      <p className="mx-auto mt-3 max-w-sm text-pretty text-white/60">
        Connect your wallet to see your balance, send payments and follow every transaction.
      </p>

      <ConnectKitButton.Custom>
        {({ show, isConnecting }) => (
          <button type="button" onClick={show} disabled={isConnecting} className="btn-primary mt-7 min-h-[52px] w-full sm:w-auto sm:min-w-[220px]">
            {isConnecting ? 'Connecting…' : 'Connect wallet'}
          </button>
        )}
      </ConnectKitButton.Custom>

      <ul className="mt-9 grid gap-3 text-left sm:grid-cols-3">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <Icon size={18} className="text-brand-blue" />
            <p className="mt-2 text-sm font-semibold">{title}</p>
            <p className="mt-0.5 text-xs text-white/55">{text}</p>
          </li>
        ))}
      </ul>

      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-white/45">
        <ShieldCheck size={14} /> AiNexPay never asks for your seed phrase and never holds your keys.
      </p>
    </section>
  )
}
