import { ConnectKitButton } from 'connectkit'
import { LogOut, Wallet } from 'lucide-react'
import { ACTIVE_CHAIN, IS_MAINNET } from '@config/arcMainnet'
import { shortAddress } from '@/lib/format'

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ainex-logo" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5B8CFF" />
          <stop offset="1" stopColor="#8B6CFF" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill="url(#ainex-logo)" />
      <path d="M9 21.5 16 9l7 12.5M12.2 17.5h7.6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface HeaderProps {
  onDisconnect: () => void
}

export function Header({ onDisconnect }: HeaderProps) {
  return (
    <header className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 pt-5 sm:pt-8">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="font-display text-lg font-semibold tracking-tight">AiNexPay</span>
        <span
          className="ml-1 hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white/70 sm:inline-flex"
          title={ACTIVE_CHAIN.name}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${IS_MAINNET ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          {ACTIVE_CHAIN.name}
        </span>
      </div>

      <ConnectKitButton.Custom>
        {({ isConnected, isConnecting, show, address }) =>
          isConnected && address ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={show}
                className="btn-secondary min-h-[44px] px-4 font-mono text-[13px]"
                title={address}
              >
                <Wallet size={16} className="text-brand-blue" />
                {shortAddress(address)}
              </button>
              <button
                type="button"
                onClick={onDisconnect}
                aria-label="Disconnect wallet"
                title="Disconnect"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut size={17} />
              </button>
            </div>
          ) : (
            <button type="button" onClick={show} disabled={isConnecting} className="btn-primary min-h-[44px]">
              {isConnecting ? 'Connecting…' : 'Connect wallet'}
            </button>
          )
        }
      </ConnectKitButton.Custom>
    </header>
  )
}
