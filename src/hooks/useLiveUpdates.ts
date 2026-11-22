import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { pad, type Address } from 'viem'
import { ACTIVE_NETWORK, SYSTEM_TRANSFER_EMITTER, TRANSFER_TOPIC } from '@config/arcMainnet'
import { PAYMENT_ASSETS } from '@config/contractAddresses'
import { RPC_TUNING, getRpcSettings } from '@config/rpcConfig'

/**
 * live        a WebSocket subscription is delivering transfer events for the wallet
 * connecting  opening or reopening the subscription
 * polling     the WebSocket is unavailable; balances and history refresh on a slow timer
 */
export type LiveMode = 'connecting' | 'live' | 'polling'

const SUBSCRIPTION_IDS = { incoming: 1, outgoing: 2 } as const

/**
 * Watches the wallet for incoming and outgoing transfers over Arc's WebSocket endpoint and
 * refreshes balances and history when something happens, so the app never has to poll.
 * If the socket cannot be kept open after a few reconnect attempts, it degrades to a slow
 * visibility-aware poll. Events only trigger a refresh; the numbers always come from the chain.
 */
export function useLiveUpdates(address: Address | undefined): LiveMode {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<LiveMode>('connecting')

  useEffect(() => {
    if (!address) return
    const { webSocket } = getRpcSettings(ACTIVE_NETWORK)
    const emitters = [SYSTEM_TRANSFER_EMITTER, ...PAYMENT_ASSETS.filter((a) => a.kind === 'erc20' && a.address).map((a) => a.address as Address)]
    const walletTopic = pad(address, { size: 32 }).toLowerCase()

    let socket: WebSocket | null = null
    let disposed = false
    let attempts = 0
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined
    let debounceTimer: ReturnType<typeof setTimeout> | undefined
    let pollTimer: ReturnType<typeof setInterval> | undefined

    const refresh = () => {
      clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ['ainexpay'] })
      }, 400)
    }

    const startPolling = () => {
      if (pollTimer || disposed) return
      setMode('polling')
      pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') refresh()
      }, RPC_TUNING.fallbackPollMs)
    }

    const connect = () => {
      if (disposed) return
      const ws = new WebSocket(webSocket)
      socket = ws
      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            jsonrpc: '2.0',
            id: SUBSCRIPTION_IDS.incoming,
            method: 'eth_subscribe',
            params: ['logs', { address: emitters, topics: [TRANSFER_TOPIC, null, walletTopic] }],
          }),
        )
        ws.send(
          JSON.stringify({
            jsonrpc: '2.0',
            id: SUBSCRIPTION_IDS.outgoing,
            method: 'eth_subscribe',
            params: ['logs', { address: emitters, topics: [TRANSFER_TOPIC, walletTopic] }],
          }),
        )
      }
      ws.onmessage = (event: MessageEvent<unknown>) => {
        if (typeof event.data !== 'string') return
        let message: unknown
        try {
          message = JSON.parse(event.data)
        } catch {
          return
        }
        if (typeof message !== 'object' || message === null) return
        const record = message as Record<string, unknown>
        if (record.error) {
          // The node refused the subscription. Do not loop on it; poll instead.
          ws.close()
          startPolling()
          return
        }
        if (typeof record.id === 'number' && typeof record.result === 'string') {
          attempts = 0
          setMode('live')
          return
        }
        if (record.method === 'eth_subscription') refresh()
      }
      ws.onclose = () => {
        if (disposed || pollTimer) return
        attempts += 1
        if (attempts > RPC_TUNING.maxWsReconnects) {
          startPolling()
          return
        }
        setMode('connecting')
        reconnectTimer = setTimeout(connect, Math.min(10_000, 500 * 2 ** attempts))
      }
      ws.onerror = () => {
        ws.close()
      }
    }

    connect()

    return () => {
      disposed = true
      clearTimeout(reconnectTimer)
      clearTimeout(debounceTimer)
      clearInterval(pollTimer)
      if (socket) {
        socket.onclose = null
        socket.onerror = null
        socket.onmessage = null
        socket.close()
      }
    }
  }, [address, queryClient])

  return mode
}
