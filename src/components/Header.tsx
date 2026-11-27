import { ConnectKitButton } from 'connectkit'
import { LogOut, Wallet } from 'lucide-react'
import { ACTIVE_CHAIN, IS_MAINNET } from '@config/arcMainnet'
import { shortAddress } from '@/lib/format'
import { ThemeToggle } from './ThemeToggle'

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
    <header className="mx-auto flex w-full max-w-xl items-center justify-between gap-2 px-4 pt-5 sm:pt-8">
      <div className="flex min-w-0 items-center gap-2.5">
        <Logo />
        <span className="font-display text-lg font-semibold tracking-tight max-[399px]:hidden">AiNexPay</span>
        <span
          className="ml-1 hidden items-center gap-1.5 rounded-full border border-ink/10 bg-ink/5 px-2.5 py-1 text-xs text-ink/70 sm:inline-flex"
          title={ACTIVE_CHAIN.name}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${IS_MAINNET ? 'bg-ok' : 'bg-warn'}`} />
          {ACTIVE_CHAIN.name}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
      <ThemeToggle />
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
                <Wallet size={16} className="text-accent" />
                {shortAddress(address)}
              </button>
              <button
                type="button"
                onClick={onDisconnect}
                aria-label="Disconnect wallet"
                title="Disconnect"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/10 text-fg2 transition hover:bg-ink/10 hover:text-ink"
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
      </div>
    </header>
  )
}
