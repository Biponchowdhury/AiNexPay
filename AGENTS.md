# AiNexPay

> Built with Arc Studio - money-powered apps in minutes

## What This App Does

AiNexPay is a simple payment app on Arc. Users connect an injected wallet, see their USDC balance, send and receive payments, and view real transaction history with live status. Arc Mainnet (chain ID 5042) is the primary network; set `VITE_ARC_NETWORK=testnet` for Arc Testnet.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS, framer-motion
- Web3: wagmi v2, viem, ConnectKit (injected wallets only)
- Contracts: Solidity 0.8.28 + Foundry in `contracts/` (`AiNexPay.sol`, `ContractConfig.sol`). Optional, NOT deployed. Basic send/receive uses native transfers.
- Tests: `bun run test` runs `tests/*.test.ts` with bun:test (pure logic: validation, errors, retry, status, fees, history parsing)

## Key Files

- `config/arcMainnet.ts` chains, active network, fee floor, system emitter
- `config/rpcConfig.ts` RPC list (primary, official fallbacks, WebSocket) and tuning
- `config/contractAddresses.ts` all contract/token addresses, read from VITE_ env
- `config/abis.ts` contract ABIs
- `src/config.ts` wagmi config
- `src/hooks/` wallet, balances, fee estimate, send, live updates, activity
- `src/lib/history/` explorer API source and RPC log source (automatic fallback)
- `src/components/` UI

## Payment assistant

- `src/lib/assistant.ts` is a deterministic, rule-based command parser (not an LLM, no network calls, no keys). `respond()` is pure and unit-tested in `tests/assistant.test.ts`.
- It only ever produces a `SendDraft` that prefills `SendSheet`; it must never call the wallet or submit transactions. Keep it that way.
- UI: `src/components/AssistantSheet.tsx`, entry card in `src/App.tsx`.

## Theming

- Dark (default) and Light via CSS variables in `src/index.css` on `<html data-theme>`; Tailwind tokens (`ink`, `fg2`, `fg3`, `base`, `panel`, `inset`, `field`, `accent`, `ok`, `warn`, `bad`) in `tailwind.config.js`. Never hardcode `text-white` or `bg-white/..` in components, use the tokens.
- `src/lib/theme.ts` + `useTheme` own state and the `ainexpay:theme` localStorage key; an inline script in `index.html` applies it before first paint.
- ConnectKit and Sonner follow the theme in `src/main.tsx`.

## Arc rules this app follows

- USDC is the native gas token: one pool, shown once from the 6-decimal ERC-20 view. Native sends use the 18-decimal view via `@/onchain-money`.
- maxFeePerGas is never below 20 gwei (Arc drops lower-fee transactions silently).
- History: Blockscout API first, otherwise `eth_getLogs` on the EIP-7708 system emitter (0xffff...fffE) in bounded chunks. Reverted transactions emit no logs, so failed sends come from the local record plus receipts.
- A payment is "confirmed" only from a successful on-chain receipt.

## Deployments

None. Mainnet deploys are done by the user outside Arc Studio. Record addresses in the user's own `.env`.

## To Run

```bash
bun install
bun run dev
```
