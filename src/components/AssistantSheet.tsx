import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Info, Sparkles } from 'lucide-react'
import type { Address } from 'viem'
import { SYSTEM_TRANSFER_EMITTER } from '@config/arcMainnet'
import { PAYMENT_ASSETS } from '@config/contractAddresses'
import type { BalanceMap } from '@/hooks/useBalances'
import { HELP_TEXT, respond, type PartialSend, type SendDraft } from '@/lib/assistant'
import type { HistoryItem } from '@/lib/history'
import { Sheet } from './Sheet'

interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  text: string
  draft?: SendDraft
  notes?: string[]
  action?: 'receive' | 'history'
}

interface AssistantSheetProps {
  open: boolean
  address: Address | undefined
  balances: BalanceMap | undefined
  recent: readonly HistoryItem[]
  onClose: () => void
  onReviewSend: (draft: SendDraft) => void
  onOpenReceive: () => void
  onOpenHistory: () => void
}

const SUGGESTIONS = ['What is my balance?', 'Show my last 5 payments', 'How do I receive money?']
const BLOCKED = [SYSTEM_TRANSFER_EMITTER, ...PAYMENT_ASSETS.flatMap((asset) => (asset.address ? [asset.address] : []))]

export function AssistantSheet(props: AssistantSheetProps) {
  return (
    <Sheet open={props.open} title="Payment assistant" onClose={props.onClose}>
      {props.address && <AssistantChat {...props} address={props.address} />}
    </Sheet>
  )
}

function AssistantChat({ address, balances, recent, onReviewSend, onOpenReceive, onOpenHistory }: AssistantSheetProps & { address: Address }) {
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: 0, role: 'assistant', text: HELP_TEXT }])
  const [pending, setPending] = useState<PartialSend | null>(null)
  const [input, setInput] = useState('')
  const nextId = useRef(1)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  const ask = (raw: string) => {
    const text = raw.trim()
    if (text === '' || text.length > 400) return
    const reply = respond(text, { self: address, balances, assets: PAYMENT_ASSETS, recent, blocked: BLOCKED }, pending)
    setPending(reply.pending)
    const userId = nextId.current++
    const assistantId = nextId.current++
    setMessages((previous) => [
      ...previous,
      { id: userId, role: 'user', text },
      { id: assistantId, role: 'assistant', text: reply.text, draft: reply.draft, notes: reply.notes, action: reply.action },
    ])
    setInput('')
  }

  return (
    <div className="flex flex-col">
      <div className="max-h-[46dvh] min-h-[200px] space-y-3 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="Conversation">
        {messages.map((message) => (
          <div key={message.id} className={message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={`max-w-[88%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                message.role === 'user' ? 'bg-gradient-to-r from-[#3A66E6] to-[#7048E8] text-white' : 'border border-ink/10 bg-inset text-ink/90'
              }`}
            >
              {message.text}
              {message.notes && message.notes.length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-ink/10 pt-2 text-xs text-fg2">
                  {message.notes.map((note) => (
                    <li key={note} className="flex gap-1.5">
                      <Info size={13} className="mt-0.5 shrink-0 text-accent" />
                      {note}
                    </li>
                  ))}
                </ul>
              )}
              {message.draft && (
                <button type="button" onClick={() => message.draft && onReviewSend(message.draft)} className="btn-primary mt-3 min-h-[44px] w-full">
                  Review in Send
                </button>
              )}
              {message.action === 'receive' && (
                <button type="button" onClick={onOpenReceive} className="btn-secondary mt-3 min-h-[44px] w-full">
                  Open Receive
                </button>
              )}
              {message.action === 'history' && (
                <button type="button" onClick={onOpenHistory} className="btn-secondary mt-3 min-h-[44px] w-full">
                  Open full history
                </button>
              )}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => ask(suggestion)}
            className="min-h-[36px] rounded-full border border-ink/15 px-3 text-xs text-fg2 transition hover:bg-ink/10 hover:text-ink"
          >
            {suggestion}
          </button>
        ))}
      </div>

      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          ask(input)
        }}
      >
        <label htmlFor="assistant-input" className="sr-only">
          Ask the payment assistant
        </label>
        <input
          id="assistant-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Send 5 USDC to 0x…"
          autoComplete="off"
          maxLength={400}
          className="field min-w-0 flex-1 py-3 text-[15px]"
        />
        <button type="submit" disabled={input.trim() === ''} aria-label="Send message" className="btn-primary h-12 w-12 shrink-0 !min-h-0 !px-0">
          <ArrowUp size={20} />
        </button>
      </form>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-fg3">
        <Sparkles size={13} /> Runs in your browser. It prepares payments but never sends them for you.
      </p>
    </div>
  )
}
