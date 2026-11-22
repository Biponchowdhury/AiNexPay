# Deploying AiNexPay

AiNexPay is a static single-page app. The core payment flow (send, receive, history) uses native
transfers and needs no contract. The two Solidity contracts are optional extras.

> Mainnet moves real USDC and transactions are irreversible. Review every address and setting,
> test on Arc Testnet first (`VITE_ARC_NETWORK=testnet`), and get an independent audit before
> deploying contracts to mainnet. You deploy and operate anything on mainnet yourself.

## 1. Configure the app

1. Copy `.env.example` to `.env.production` and adjust it. Keep `VITE_ARC_NETWORK=mainnet` for Arc Mainnet.
2. Optional: add your own RPC provider to `VITE_ARC_RPC_FALLBACKS` for heavy traffic.
3. Never put a private key in any `VITE_` variable. Those values are public.

Network facts used by the app (verified against the Arc docs):

| Setting | Arc Mainnet | Arc Testnet |
| --- | --- | --- |
| Chain ID | 5042 | 5042002 |
| RPC | https://rpc.mainnet.arc.io | https://rpc.testnet.arc.io |
| WebSocket | wss://rpc.mainnet.arc.io | wss://rpc.testnet.arc.io |
| Explorer | https://explorer.arc.io | https://explorer.testnet.arc.io |

Official fallback RPCs (Blockdaemon, dRPC, QuickNode) are listed in `config/rpcConfig.ts`.

## 2. Build and host the frontend

```bash
bun install
bun run check      # lint and typecheck
bun run test       # unit tests
bun run build      # outputs dist/
```

Upload `dist/` to any static host (Netlify, Vercel, Cloudflare Pages, S3). The app has no server.

## 3. Optional: deploy the contracts yourself

Contracts live in `contracts/` (`AiNexPay.sol`, `ContractConfig.sol`). Build with `forge build`.
Deploy with a key you keep outside the repository, using Foundry's encrypted keystore:

```bash
cast wallet import deployer --interactive
forge create contracts/AiNexPay.sol:AiNexPay \
  --rpc-url https://rpc.mainnet.arc.io \
  --account deployer \
  --constructor-args <OWNER_ADDRESS> \
  --broadcast
```

Use a multisig or hardware wallet as `<OWNER_ADDRESS>`. Ownership moves in two steps and cannot be
renounced on AiNexPay. Repeat for `ContractConfig`.

Then set the deployed address (and the block it was deployed in) in your environment:

```
VITE_AINEXPAY_ADDRESS_MAINNET=0x...
VITE_AINEXPAY_DEPLOY_BLOCK_MAINNET=12345678
```

All addresses are read in one place, `config/contractAddresses.ts`.

## 4. Adding more contracts later

1. Put the ABI in `config/abis.ts`.
2. Add the contract name and its environment variable names to `CONTRACT_REGISTRY` in `config/contractAddresses.ts`.
3. Optionally register its address on-chain in `ContractConfig` so clients can discover upgrades.
