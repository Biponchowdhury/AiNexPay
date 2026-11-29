# AiNexPay

A lightweight crypto payment app for Arc. Connect a wallet, see your USDC balance, send and receive payments, and follow every transaction from pending to confirmed. Arc Mainnet is the primary network.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Connect and disconnect MetaMask or any injected wallet, with account and network change detection
- Send USDC (and EURC when configured) with address and amount checks, fee estimate, review screen and live status
- Receive with a QR code and copy-address button
- Transaction history with sent/received, amount, address, hash, date, status and explorer link
- Dark and Light Mode with a toggle in the top bar. Dark is the default, your choice is remembered, and the page loads in the right theme with no flash
- Payment assistant: ask in plain English ("Send 5 USDC to 0x…", "What is my balance?", "Show my last 5 payments"). It prepares payments and answers questions, but never sends anything itself: every payment still goes through the Send review and your wallet confirmation. It runs entirely in the browser, with no AI service and no API key
- Payments are only shown as confirmed after the network returns a successful receipt

## Tech stack

React, Vite, TypeScript, Tailwind CSS, wagmi, viem, ConnectKit. Optional Solidity contracts (Foundry) in `contracts/`.

## Development

Prerequisites: [Bun](https://bun.sh) and, for the contracts, [Foundry](https://getfoundry.sh).

```bash
bun install
cp .env.example .env     # optional, defaults target Arc Mainnet
bun run dev              # start the app
bun run check            # lint and typecheck
bun run test             # unit tests
bun run build            # production build into dist/
bun run contracts:build  # compile the contracts
```

### Environment variables

All optional. Values are public (shipped to the browser), never put secrets in them.

- `VITE_ARC_NETWORK`: `mainnet` (default) or `testnet`
- `VITE_APP_ENV`: `development` or `production`
- `VITE_ARC_RPC_FALLBACKS`: extra RPC URLs, comma separated
- `VITE_ARC_EXPLORER_API_URL`: Blockscout-compatible API for history
- `VITE_ARC_MAINNET_EURC_ADDRESS`, `VITE_ARC_TESTNET_EURC_ADDRESS`: EURC token addresses
- `VITE_AINEXPAY_ADDRESS_MAINNET` / `_TESTNET`, `VITE_CONTRACT_CONFIG_ADDRESS_MAINNET` / `_TESTNET`: deployed contract addresses
- `VITE_AINEXPAY_DEPLOY_BLOCK_*`, `VITE_CONTRACT_CONFIG_DEPLOY_BLOCK_*`: deployment blocks
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: provisioned by Arc Studio, not used by this app

See `.env.example` for the full list and `docs/DEPLOYMENT.md` for deployment steps.

## Configuration

Network, RPC and contract settings live in `config/` (`arcMainnet.ts`, `rpcConfig.ts`, `contractAddresses.ts`, `abis.ts`).

## Mainnet notice

Transactions on mainnet involve real funds and are irreversible. Test on Arc Testnet first, review all addresses and settings, and get an independent audit before deploying contracts to mainnet.
