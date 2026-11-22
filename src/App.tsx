import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ActivityList } from './components/ActivityList'
import { BalanceCard } from './components/BalanceCard'
import { ConnectPrompt } from './components/ConnectPrompt'
import { Header } from './components/Header'
import { HistoryView } from './components/HistoryView'
import { NetworkBanner } from './components/NetworkBanner'
import { ReceiveSheet } from './components/ReceiveSheet'
import { SendSheet } from './components/SendSheet'
import { useRecentActivity } from './hooks/useActivity'
import { useArcWallet } from './hooks/useArcWallet'
import { useBalances } from './hooks/useBalances'
import { useLiveUpdates } from './hooks/useLiveUpdates'

type View = 'home' | 'history'
type SheetName = 'send' | 'receive' | null

export default function App() {
  const wallet = useArcWallet()
  const queryClient = useQueryClient()
  const [view, setView] = useState<View>('home')
  const [sheet, setSheet] = useState<SheetName>(null)

  const balances = useBalances(wallet.client, wallet.address)
  const recent = useRecentActivity(wallet.client, wallet.address, 5)
  const live = useLiveUpdates(wallet.address)

  const closeSheet = useCallback(() => setSheet(null), [])
  const refresh = useCallback(() => void queryClient.invalidateQueries({ queryKey: ['ainexpay'] }), [queryClient])
  const connected = wallet.isConnected && wallet.address !== undefined

  return (
    <div className="min-h-dvh pb-28">
      <Header onDisconnect={wallet.disconnect} />

      <main className="mx-auto w-full max-w-xl space-y-4 px-4 pt-6">
        {!connected || !wallet.address ? (
          <ConnectPrompt />
        ) : view === 'history' ? (
          <HistoryView client={wallet.client} address={wallet.address} onBack={() => setView('home')} />
        ) : (
          <>
            {wallet.wrongNetwork && (
              <NetworkBanner
                walletChainId={wallet.walletChainId}
                switching={wallet.switching}
                error={wallet.switchError}
                onSwitch={() => void wallet.switchToArc()}
              />
            )}

            <BalanceCard
              address={wallet.address}
              balances={balances.data}
              loading={balances.isLoading}
              failed={balances.isError}
              refreshing={balances.isFetching}
              live={live}
              canSend={!wallet.wrongNetwork}
              onSend={() => setSheet('send')}
              onReceive={() => setSheet('receive')}
              onRefresh={refresh}
            />

            <section className="card overflow-hidden" aria-label="Recent transactions">
              <div className="flex items-center justify-between px-5 pb-1 pt-5">
                <h2 className="font-display text-lg font-semibold tracking-tight">Recent activity</h2>
                <button type="button" onClick={() => setView('history')} className="btn-ghost min-h-[40px] px-3 text-sm text-brand-blue">
                  View all
                </button>
              </div>
              <ActivityList activity={recent} />
            </section>
          </>
        )}
      </main>

      <SendSheet
        open={sheet === 'send'}
        address={wallet.address}
        client={wallet.client}
        balances={balances.data}
        wrongNetwork={wallet.wrongNetwork}
        onSwitchNetwork={() => void wallet.switchToArc()}
        onClose={closeSheet}
      />
      <ReceiveSheet open={sheet === 'receive'} address={wallet.address} onClose={closeSheet} />
    </div>
  )
}
