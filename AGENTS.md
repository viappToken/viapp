# AGENTS.md — ViApp Protocol 30 RWA Quick-Start for Judges & AI Agents

> **Live Web App (Stellar Testnet · Protocol 30):** https://web-rust-three-93.vercel.app  
> **One-Command Full Verification:** `npm run verify:all`  
> **CLI Stock Checkout Plugin:** `npx tsx packages/agent/src/cli.ts buy --ticker NVDA --usdc 5`

## 1. What ViApp Does (Two Stellar RWA Pillars)
1. **Holiday Tokenized Stock Gifting & Cross-Chain Execution (`/send`, `/shares`, `/verify`):**
   - Pay from **Stellar Testnet (`XLM` or `USDC`)** via native SDEX swaps and Parallax-ported Circle CCTP V2 cross-chain rails (`Base Sepolia` Domain `6` & `Solana Devnet` Domain `5`).
   - Protected by a **3-Source Multi-Oracle Median Price Guard (`ViAppPriceOracle`)** across Reflector (SEP-40), Pyth Hermes, and RedStone rejecting stale (`>900s`) or diverging (`>2.5%`) quotes.
   - Supports **Protocol 30 CAP-0084 Muxed-Contract Auto-Gift Deposit Addresses (`ViAppDepositRouter`)** (`W...` deterministic addresses per `(owner, ticker, recipient)`).
   - Supports **Delegated Stock-Buying Agent Policies (`ViAppAgentPolicy`)** with hard on-chain daily USD caps, per-tx limits, allowlisted tickers, and instant revocation.
   - Generates maroon-and-gold **Share Certificates** (engraved personal note, Days Claimable, SVG/PDF download, Pinata IPFS pinning) + live **Resend + Supabase** email delivery + **15-second Seedless Passkey Sponsored Testnet Demo** (zero wallet setup).
2. **Digitalized Real Estate on Stellar with GPS Coordinates (`/deeds`, `/deeds/new`):**
   - Client-side AES-256-GCM encrypted title deeds pinned to Pinata IPFS with plaintext SHA-256 + **GPS Latitude & Longitude** anchored on-chain in **`LandDeedVault`**, accredited notary attestation, OpenStreetMap pin verification, and gasless certified-copy claim links.

## 2. Repository Map
- `packages/contracts/stellar/` — `ViAppGiftVault` (`soroban-sdk 30.0.0`, `wasm32v1-none`)
- `packages/contracts/land-registry/` — `ViAppLandDeedVault` (`soroban-sdk 30.0.0`, `wasm32v1-none`)
- `packages/contracts/cctp-entry/` — `ViAppCctpEntry` (`soroban-sdk 30.0.0`, `wasm32v1-none`)
- `packages/contracts/price-oracle/` — `ViAppPriceOracle` (`soroban-sdk 30.0.0`, 3-source median guard)
- `packages/contracts/deposit-router/` — `ViAppDepositRouter` (`soroban-sdk 30.0.0`, Protocol 30 CAP-0084 muxed deposit router)
- `packages/contracts/agent-policy/` — `ViAppAgentPolicy` (`soroban-sdk 30.0.0`, delegated agent daily-cap policy)
- `packages/core/` — Multi-venue quoting, `STELLAR_TESTNET_CCTP`, CAP-0084 `W...` StrKey encoder/decoder (`protocol30.ts`), 3-source oracle guard, Ed25519 claim crypto
- `packages/agent/` — CLI checkout plugin (`buy`, `oracle`, `deposit-address`, `stocks`, `quote`, `stats`, `gift`)
- `packages/stellar-sdk/` — Published `@viapptoken/stellar-sdk` npm SDK
- `packages/web/` — Next.js App Router web app & APIs deployed on Vercel
- `.deployments/testnet.json` & `EVIDENCE.md` — Verified live Stellar Testnet contract IDs, WASM hashes, and transaction receipts

## 3. Fastest Ways for a Judge to Verify (≤ 60 Seconds)
1. **Browser (15-second Zero-Wallet Demo):**
   - Open https://web-rust-three-93.vercel.app/send
   - Click **Connect Wallet → Passkey Sponsored Demo (15s)**
   - Enter any email or `0x...` address, choose a stock (e.g., `NVDA`, `$5`), click **Send**, and open the returned **StellarExpert Testnet tx link**.
2. **Terminal (One-Command Suite):**
   ```bash
   npm run verify:all
   ```
3. **Terminal (CLI Stock Checkout & Muxed Deposit Address):**
   ```bash
   npx tsx packages/agent/src/cli.ts buy --ticker NVDA --usdc 5 --venue base
   npx tsx packages/agent/src/cli.ts oracle --ticker NVDA
   npx tsx packages/agent/src/cli.ts deposit-address --owner GC5RK562K6MDTEJDMT5KLXZBY5C2YJDA3ICPOFGHOCTH3TWQEYN4HSTY --ticker NVDA --recipient 0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1
   ```
4. **Live Production APIs:**
   - `GET https://web-rust-three-93.vercel.app/api/health`
   - `GET https://web-rust-three-93.vercel.app/api/oracle/median?ticker=NVDA`
   - `GET https://web-rust-three-93.vercel.app/api/deposit-address?ticker=NVDA&domain=6`
   - `GET https://web-rust-three-93.vercel.app/api/verified-builds`
   - `GET https://web-rust-three-93.vercel.app/.well-known/stellar.toml`
