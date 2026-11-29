import { useCallback, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, Info, ShieldCheck } from 'lucide-react'
import type { Address, PublicClient } from 'viem'
import { toast } from 'sonner'
import { ACTIVE_CHAIN, ACTIVE_CHAIN_ID, SYSTEM_TRANSFER_EMITTER, USDC_ERC20_DECIMALS } from '@config/arcMainnet'
import { PAYMENT_ASSETS } from '@config/contractAddresses'
import { Amount } from '@/onchain-money'
import type { BalanceMap } from '@/hooks/useBalances'
import { estimateFee, type FeeEstimate, type FeeInput } from '@/hooks/useFeeEstimate'
import { useSendPayment } from '@/hooks/useSendPayment'
import type { SendDraft } from '@/lib/assistant'
import { formatToken, shortAddress } from '@/lib/format'
import { validateAmount, validateRecipient } from '@/lib/validation'
import { SendStatus } from './SendStatus'
import { Sheet } from './Sheet'

/** Used for "Max" only until a real fee estimate exists. Always conservative. */
const FALLBACK_FEE_RESERVE = Amount.parse('0.01', USDC_ERC20_DECIMALS)

interface SendSheetProps {
  open: boolean
  address: Address | undefined
  client: PublicClient | undefined
  balances: BalanceMap | undefined
  wrongNetwork: boolean
  /** Optional prefill from the payment assistant. The user still reviews and confirms everything. */
  draft?: SendDraft | null
  onSwitchNetwork: () => void
  onClose: () => void
}

export function SendSheet({ open, address, client, balances, wrongNetwork, draft, onSwitchNetwork, onClose }: SendSheetProps) {
  return (
    <Sheet open={open} title="Send payment" onClose={onClose}>
      {address && (
        <SendForm
          address={address}
          client={client}
          balances={balances}
          wrongNetwork={wrongNetwork}
          draft={draft}
          onSwitchNetwork={onSwitchNetwork}
          onClose={onClose}
        />
      )}
    </Sheet>
  )
}

interface SendFormProps extends Omit<SendSheetProps, 'open' | 'address'> {
  address: Address
}

function SendForm({ address, client, balances, wrongNetwork, draft, onSwitchNetwork, onClose }: SendFormProps) {
  const draftAsset = draft ? PAYMENT_ASSETS.find((candidate) => candidate.symbol === draft.symbol) : undefined
  const [symbol, setSymbol] = useState(draftAsset?.symbol ?? PAYMENT_ASSETS[0].symbol)
  const [recipient, setRecipient] = useState(draftAsset && draft ? draft.recipient : '')
  const [typedAmount, setTypedAmount] = useState(draftAsset && draft?.amount ? draft.amount : '')
  const [useMax, setUseMax] = useState(Boolean(draftAsset && draft?.max))
  const [step, setStep] = useState<'form' | 'review'>('form')
  const [touched, setTouched] = useState({ recipient: Boolean(draftAsset), amount: Boolean(draftAsset) })
  const { state, submit, recheck, reset } = useSendPayment()
  // The submitted payment is frozen here so the status screen never changes when balances do.
  const [submitted, setSubmitted] = useState<{ to: Address; raw: bigint; decimals: number; symbol: string } | null>(null)

  const asset = PAYMENT_ASSETS.find((candidate) => candidate.symbol === symbol) ?? PAYMENT_ASSETS[0]
  const balanceRaw = balances?.[asset.symbol]
  const usdcRaw = balances?.USDC
  const balance = balanceRaw === undefined ? undefined : Amount.fromRaw(balanceRaw, asset.decimals)
  const usdcBalance = usdcRaw === undefined ? undefined : Amount.fromRaw(usdcRaw, USDC_ERC20_DECIMALS)

  const blocked = useMemo(
    () => [SYSTEM_TRANSFER_EMITTER, ...PAYMENT_ASSETS.flatMap((candidate) => (candidate.address ? [candidate.address] : []))],
    [],
  )
  const recipientCheck = validateRecipient(recipient, { self: address, blocked })

  // Fee estimation needs a plausible amount first. It is re-run when the amount changes.
  const feeInputAmount = useMemo(() => {
    // For "Max" the fee is probed with the balance minus a safe reserve, since gas comes from the same pool.
    const probeBalance = balance && asset.kind === 'native' ? balance.sub(FALLBACK_FEE_RESERVE) : balance
    const probe = useMax ? (probeBalance && probeBalance.isPositive() ? probeBalance.toString() : '') : typedAmount
    const rough = validateAmount(probe, { decimals: asset.decimals, symbol: asset.symbol, balance })
    return rough.ok ? rough.value : null
  }, [useMax, typedAmount, balance, asset.decimals, asset.symbol, asset.kind])

  const feeInput: FeeInput | null =
    wrongNetwork || !recipientCheck.ok || !feeInputAmount ? null : { asset, from: address, to: recipientCheck.value, amount: feeInputAmount }

  const feeQuery = useQuery({
    queryKey: ['ainexpay', 'fee', ACTIVE_CHAIN_ID, feeInput?.asset.symbol, feeInput?.from, feeInput?.to, feeInput?.amount.raw.toString()],
    enabled: Boolean(client && feeInput),
    staleTime: 15_000,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: () => {
      if (!client || !feeInput) throw new Error('Not ready')
      return estimateFee(client, feeInput)
    },
  })
  const fee: FeeEstimate | undefined = feeInput ? feeQuery.data : undefined
  const feeError = feeInput && feeQuery.isError ? feeQuery.error.message : null

  // "Max" for USDC leaves room for the network fee, because gas is paid from the same pool.
  const maxText = useMemo(() => {
    if (!balance) return ''
    if (asset.kind !== 'native') return balance.toString()
    const reserve = fee?.maxFeeUsdc ?? FALLBACK_FEE_RESERVE
    const remaining = balance.sub(reserve)
    return remaining.isPositive() ? remaining.toString() : '0'
  }, [balance, asset.kind, fee])

  const amountText = useMax ? maxText : typedAmount
  const reserve = asset.kind === 'native' ? fee?.maxFeeUsdc : undefined
  const amountCheck = validateAmount(amountText, { decimals: asset.decimals, symbol: asset.symbol, balance, reserve })
  const gasShort =
    asset.kind === 'erc20' && fee && usdcBalance && fee.maxFeeUsdc.gt(usdcBalance)
      ? 'You need a little USDC in your wallet to pay the network fee.'
      : null

  const showRecipientError = touched.recipient && !recipientCheck.ok
  const showAmountError = touched.amount && !amountCheck.ok
  const canReview = !wrongNetwork && recipientCheck.ok && amountCheck.ok && Boolean(fee) && !feeError && !gasShort && !feeQuery.isFetching

  const handleClose = useCallback(() => {
    if (state.phase === 'awaiting-wallet') {
      toast.info('Approve or reject the request in your wallet first.')
      return
    }
    onClose()
  }, [state.phase, onClose])

  const onConfirm = () => {
    if (!canReview || !recipientCheck.ok || !amountCheck.ok || !fee) return
    setSubmitted({ to: recipientCheck.value, raw: amountCheck.value.raw, decimals: asset.decimals, symbol: asset.symbol })
    void submit({ from: address, to: recipientCheck.value, asset, amount: amountCheck.value, fee })
  }

  const startNew = () => {
    reset()
    setSubmitted(null)
    setRecipient('')
    setTypedAmount('')
    setUseMax(false)
    setTouched({ recipient: false, amount: false })
    setStep('form')
  }

  if (state.phase !== 'idle' && submitted) {
    return (
      <SendStatus
        state={state}
        symbol={submitted.symbol}
        amountRaw={submitted.raw}
        decimals={submitted.decimals}
        to={submitted.to}
        onRecheck={() => void recheck()}
        onDone={handleClose}
        onNew={startNew}
      />
    )
  }

  if (step === 'review' && recipientCheck.ok && amountCheck.ok && fee) {
    const total = asset.kind === 'native' ? amountCheck.value.add(fee.maxFeeUsdc) : null
    return (
      <div>
        <button type="button" onClick={() => setStep('form')} className="mb-4 inline-flex items-center gap-1.5 text-sm text-fg2 hover:text-ink">
          <ArrowLeft size={16} /> Edit
        </button>
        <p className="label">You are sending</p>
        <p className="mt-2 font-display text-4xl font-semibold tracking-[-0.03em] tabular-nums">
          {formatToken(amountCheck.value.raw, asset.decimals)} <span className="text-xl text-fg2">{asset.symbol}</span>
        </p>

        <dl className="mt-6 divide-y divide-ink/5 rounded-2xl border border-ink/10 bg-inset/50 text-sm">
          <Row label="To">
            <span className="break-all font-mono text-xs text-ink/90">{recipientCheck.value}</span>
          </Row>
          <Row label="Network">{ACTIVE_CHAIN.name}</Row>
          <Row label="Network fee (max)">
            {formatToken(fee.maxFeeUsdc.raw, fee.maxFeeUsdc.decimals, 2, 6)} USDC
          </Row>
          {total && (
            <Row label="Total (max)">
              <span className="font-semibold">{formatToken(total.raw, total.decimals, 2, 6)} USDC</span>
            </Row>
          )}
        </dl>

        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-fg2">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-accent" />
          Payments on Arc are final and cannot be reversed. Check the address carefully. Your wallet will ask you to confirm.
        </p>

        {state.error && (
          <p
            role="alert"
            className={`mt-4 rounded-2xl border px-4 py-3 text-sm ${
              state.error.kind === 'rejected' ? 'border-warn/30 bg-warn/10 text-warn' : 'border-bad/30 bg-bad/10 text-bad'
            }`}
          >
            {state.error.message}
          </p>
        )}

        <button type="button" onClick={onConfirm} className="btn-primary mt-5 w-full min-h-[52px]">
          Confirm in wallet
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        setTouched({ recipient: true, amount: true })
        if (canReview) setStep('review')
      }}
      noValidate
    >
      {wrongNetwork && (
        <div role="alert" className="mb-4 rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn">
          Your wallet is on the wrong network.{' '}
          <button type="button" onClick={onSwitchNetwork} className="font-semibold underline">
            Switch to {ACTIVE_CHAIN.name}
          </button>
        </div>
      )}

      {PAYMENT_ASSETS.length > 1 && (
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-full border border-ink/10 bg-inset/50 p-1" role="radiogroup" aria-label="Asset">
          {PAYMENT_ASSETS.map((candidate) => (
            <button
              key={candidate.symbol}
              type="button"
              role="radio"
              aria-checked={candidate.symbol === symbol}
              onClick={() => {
                setSymbol(candidate.symbol)
                setUseMax(false)
                setTypedAmount('')
              }}
              className={`min-h-[40px] rounded-full text-sm font-semibold transition ${
                candidate.symbol === symbol ? 'bg-ink/10 text-ink' : 'text-fg3 hover:text-ink'
              }`}
            >
              {candidate.symbol}
            </button>
          ))}
        </div>
      )}

      <label htmlFor="recipient" className="label">
        Recipient address
      </label>
      <input
        id="recipient"
        value={recipient}
        onChange={(event) => setRecipient(event.target.value)}
        onBlur={() => setTouched((previous) => ({ ...previous, recipient: true }))}
        placeholder="0x…"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        inputMode="text"
        aria-invalid={showRecipientError}
        className="field mt-2 font-mono text-sm"
      />
      {showRecipientError && !recipientCheck.ok && <FieldError>{recipientCheck.error}</FieldError>}

      <div className="mt-5 flex items-end justify-between">
        <label htmlFor="amount" className="label">
          Amount
        </label>
        <button
          type="button"
          onClick={() => {
            setUseMax(true)
            setTouched((previous) => ({ ...previous, amount: true }))
          }}
          className="text-xs text-fg2 hover:text-ink"
        >
          Balance{' '}
          <span className="tabular-nums text-ink/80">{balance ? formatToken(balance.raw, asset.decimals) : '—'}</span> ·{' '}
          <span className="font-semibold text-accent">Max</span>
        </button>
      </div>
      <div className="relative mt-2">
        <input
          id="amount"
          value={amountText}
          onChange={(event) => {
            setUseMax(false)
            setTypedAmount(event.target.value.replace(',', '.'))
          }}
          onBlur={() => setTouched((previous) => ({ ...previous, amount: true }))}
          placeholder="0.00"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={showAmountError}
          className="field pr-20 font-display text-2xl font-semibold tabular-nums"
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-fg2">{asset.symbol}</span>
      </div>
      {showAmountError && !amountCheck.ok && <FieldError>{amountCheck.error}</FieldError>}
      {gasShort && <FieldError>{gasShort}</FieldError>}

      <div className="mt-5 rounded-2xl border border-ink/10 bg-inset/50 px-4 py-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-fg2">
            <Info size={14} /> Network fee (max)
          </span>
          <span className="tabular-nums text-ink/90">
            {fee
              ? `${formatToken(fee.maxFeeUsdc.raw, fee.maxFeeUsdc.decimals, 2, 6)} USDC`
              : feeQuery.isFetching
                ? 'Estimating…'
                : 'Enter details to estimate'}
          </span>
        </div>
        {feeError && (
          <p role="alert" className="mt-2 flex items-start gap-1.5 text-bad">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            {feeError}
          </p>
        )}
      </div>

      <button type="submit" disabled={!canReview} className="btn-primary mt-5 w-full min-h-[52px]">
        Review payment
      </button>
      {recipientCheck.ok && (
        <p className="mt-3 text-center text-xs text-fg3">Sending to {shortAddress(recipientCheck.value, 8, 6)}</p>
      )}
    </form>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="shrink-0 text-fg2">{label}</dt>
      <dd className="min-w-0 text-right tabular-nums text-ink/90">{children}</dd>
    </div>
  )
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-bad">
      <AlertCircle size={15} className="mt-0.5 shrink-0" />
      {children}
    </p>
  )
}
