<p align="center"><img src="packages/web/public/v-mark.svg" alt="ViApp" width="64"></p>

# ViApp — Tokenized Stock Gifting & Verifiable Share Certificates

[![CI - viapp Protocol](https://github.com/viappToken/viapp/actions/workflows/ci.yml/badge.svg)](https://github.com/viappToken/viapp/actions/workflows/ci.yml)
[![Stellar Network](https://img.shields.io/badge/Stellar-Testnet-blue.svg)](https://stellar.expert/explorer/testnet/contract/CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4)
[![Soroban v27](https://img.shields.io/badge/Soroban-v27%20wasm32v1--none-purple.svg)](packages/contracts/stellar)
[![npm](https://img.shields.io/badge/npm-@viapptoken%2Fstellar--sdk-cb3837.svg)](https://www.npmjs.com/package/@viapptoken/stellar-sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

ViApp lets you gift tokenized stocks with verifiable maroon-and-gold Share Certificates. Fund from **XLM or USDC**, pick **Base Mainnet (`*c`)** or **Solana (`xStocks`)** (with native **Stellar** stock settlement coming soon), and deliver via **Send to Email** (with 3-step claim & mint instructions) or **Send to Wallet** with strict chain compatibility enforcement.

> **Honest Status: Stellar Testnet.** The Soroban v27 `viapp-gift-vault` contract (`CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4`) is deployed on **Stellar Testnet**. Pinata IPFS certificate pinning, live Horizon/Soroban account history (`/shares`), and independent certificate auditing (`/verify`) are live in the web app. Mainnet deployment follows audit completion.

---

## How It Works (Architecture)

```mermaid
flowchart LR
  A["Sender connects Freighter (XLM / USDC)"] --> B["Choose Base Mainnet or Solana + Delivery Mode"]
  B --> C{"Strict Chain Check"}
  C -->|"Send to Email"| D["Private Claim Link + 3-Step Minting Guide"]
  C -->|"Send to Wallet"| E["Verified 0x... (Base) or Base58 (Solana) Wallet"]
  D & E --> F["Soroban GiftVault (Stellar Testnet)"]
  F --> G["Recipient Claims Shares + Maroon-and-Gold Certificate (SVG / PDF / Pinata IPFS NFT)"]
  G --> H["Account History (/shares) & Independent Audit (/verify)"]
```

### Key Features Implemented Today
- **Separated Delivery Flows (`/send`):** Distinct **Send to Email** and **Send to Wallet** configurations with strict client + server chain compatibility validation.
- **Uncapped Custom Gift Amounts:** Preset chips plus any custom USD amount (`$1` and up).
- **Maroon-and-Gold Share Certificates:** Personal notes engraved directly onto the certificate, live **Days Claimable** (`7 / 30 / 90` days), 1-click **SVG** and **PDF** download, and **Pinata IPFS** NFT metadata pinning (`/api/certificates/pin`).
- **Account-Based Portfolio (`/shares`):** Live Stellar Horizon balances and Soroban `GiftVault` historical sent/received gifts via `GET /api/portfolio` (zero fake/hardcoded balances).
- **Independent Audit Portal (`/verify`):** Audit any Share Certificate by Gift ID or dropped `.svg` file (local browser SHA-256 + live Soroban RPC check).
- **Official TypeScript SDK:** Published on npm as [`@viapptoken/stellar-sdk`](https://www.npmjs.com/package/@viapptoken/stellar-sdk).

---

## Workspace Structure

- `packages/contracts/stellar` — Soroban v27 `viapp-gift-vault` smart contract (`wasm32v1-none`, 10/10 Rust tests).
- `packages/contracts/land-registry` — Soroban v27 `LandDeedVault` contract staged for Phase 2 Real Estate RWA (3/3 Rust tests).
- `packages/core` — Multi-chain quoting, strict recipient/chain compatibility validation, Ed25519 claim key crypto, Soroban RPC client (`83/83` Vitest tests).
- `packages/stellar-sdk` — Published `@viapptoken/stellar-sdk` package (`4/4` Vitest tests).
- `packages/web` — Next.js web application deployed on Vercel.

---

## Local Verification

```bash
npm install
npm test -w @viapp/core
npm test -w @viapp/agent
npm test -w @viapptoken/stellar-sdk
```

## License

MIT — see [LICENSE](LICENSE).
