<p align="center"><img src="packages/web/public/v-mark.svg" alt="ViApp" width="64"></p>

<h1 align="center">ViApp — Protocol 30 Real-World Assets &amp; Tokenized Stock Gifting on Stellar</h1>

<p align="center">
  <a href="https://web-rust-three-93.vercel.app"><img alt="Live App" src="https://img.shields.io/badge/Live%20App-Vercel%20Testnet-00B07A?style=for-the-badge"></a>
  <a href="EVIDENCE.md"><img alt="Stellar Protocol 30" src="https://img.shields.io/badge/Stellar-Protocol%2030%20%7C%20SDK%2030.0.0-7D00FF?style=for-the-badge&logo=stellar"></a>
  <a href="https://www.npmjs.com/package/@viapptoken/stellar-sdk"><img alt="npm SDK" src="https://img.shields.io/badge/npm-@viapptoken%2Fstellar--sdk-CB3837?style=for-the-badge&logo=npm"></a>
  <a href="https://github.com/viappToken/viapp/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/viappToken/viapp/ci.yml?style=for-the-badge&label=CI"></a>
  <img alt="custody" src="https://img.shields.io/badge/custody-non--custodial-00B07A?style=for-the-badge">
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-MIT-16130E?style=for-the-badge"></a>
</p>

<p align="center">
  <b>Gift real tokenized stocks, auto-route via Protocol 30 CAP-0084 muxed deposit addresses, enforce 3-source multi-oracle price guards, delegate AI stock-buying policies, and anchor GPS-verified real estate title deeds on Stellar.</b>
</p>

> **Live Web App (Stellar Testnet · Protocol 30):** [https://web-rust-three-93.vercel.app](https://web-rust-three-93.vercel.app)  
> **Judge Quick-Start:** See [`AGENTS.md`](AGENTS.md) or run **`npm run verify:all`** (one command verifies all 6 Protocol 30 contracts, 96 TypeScript tests, CLI checkout, and Testnet manifest).  
> **15-Second Zero-Wallet Demo:** Open [`/send`](https://web-rust-three-93.vercel.app/send) → **Connect Stellar Wallet → Passkey Sponsored Demo (15s)** to execute a real Stellar Testnet transaction with zero browser extension setup.

---

## Contents

[How to Run (One Command)](#how-to-run-one-command) · [Built During Full Orbit (Delta Changelog)](#built-during-full-orbit-delta-changelog) · [Verified Protocol 30 Testnet Evidence](#verified-protocol-30-testnet-evidence) · [Two RWA Pillars](#two-rwa-pillars) · [How It Works](#how-it-works) · [Direct Stock Ownership on Stellar (Coming Soon)](#direct-stock-ownership-on-stellar-coming-soon) · [Workspace Structure](#workspace-structure)

---

## How to Run (One Command)

```bash
# 1. Install dependencies & run full Protocol 30 verification (6 Rust suites + 96 TS tests + CLI checkout)
npm install && npm run verify:all

# 2. Terminal Stock Checkout Plugin (multi-oracle guarded + CAP-0084 muxed deposit address)
npx tsx packages/agent/src/cli.ts buy --ticker NVDA --usdc 5 --venue base
npx tsx packages/agent/src/cli.ts oracle --ticker NVDA
npx tsx packages/agent/src/cli.ts deposit-address --owner GC5RK562K6MDTEJDMT5KLXZBY5C2YJDA3ICPOFGHOCTH3TWQEYN4HSTY --ticker NVDA --recipient 0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1
```

---

## Built During Full Orbit (Delta Changelog)

To keep judging 100% transparent, here is the explicit separation between prior baseline work and fresh **Full Orbit Protocol 30** deliverables:

### Prior Baseline (Before Full Orbit)
- Soroban v27 `GiftVault` (`CDG2MIJE…CBD4`) + 9 Testnet stock SACs (`AAPL`–`QQQ`), `LandDeedVault` (`CBHV425V…57MC`) + encrypted Pinata IPFS Deed #1, `ViAppCctpEntry` (`CCJHRLQF…F7J7`) ported from Parallax with live SDEX + Base Sepolia / Solana Devnet burns, Supabase + Resend live emailer, and `@viapptoken/stellar-sdk@0.1.0`.

### Fresh Full Orbit Protocol 30 Upgrades (New)
1. **Protocol 30 (`soroban-sdk 30.0.0` + `stellar 30.0.1`) Upgrade & Reproducible Build Registry:** Upgraded all contracts to `soroban-sdk 30.0.0` (`wasm32v1-none` with Spec-Shaking v2, all `8.9 KB – 17.2 KB`), exposed `/api/verified-builds`, and surfaced verified-build badges on `/send` and `/verify`.
2. **Protocol 30 CAP-0084 Muxed-Contract Auto-Gift Deposit Addresses (`ViAppDepositRouter`):** Deployed `CAHGO22X…2WBU` ("one contract, a million deposit addresses") + full SEP-23 / CAP-0084 `W...` StrKey encoder/decoder (`0xB0` version byte + CRC16-XModem) + `/api/deposit-address` + live copyable `W...` deposit card on `/send`.
3. **3-Source Multi-Oracle Median Price Guard (`ViAppPriceOracle`):** Deployed `CCKKKNN5…FA4WN` aggregating Reflector (SEP-40) + Pyth Hermes + RedStone with on-chain stale (`>900s`) and divergence (`>2.5%` / `250 bps`) rejection + live `/api/oracle/median` guard readout on `/send`.
4. **Delegated Stock-Buying Agent Policy (`ViAppAgentPolicy`) + CLI Checkout Plugin:** Deployed `CDLFVITE…NXLY` enforcing hard on-chain daily USD caps, per-tx caps, allowlisted tickers, and instant revocation; paired with `viapp buy --ticker NVDA --usdc 5`, `viapp oracle`, and `viapp deposit-address`.
5. **Multi-Wallet Upgrade (Varial / Freighter + MetaMask Stellar + xBull) + 15-Second Seedless Passkey Sponsored Testnet Demo:** Upgraded `WalletModal` + added `POST /api/sponsor/demo-checkout` so any judge can trigger a live Stellar Testnet tx in 15 seconds with zero wallet setup.
6. **Judge-First `AGENTS.md`, SEP-1 `/.well-known/stellar.toml`, & One-Command Runner (`npm run verify:all`).**

---

## Verified Protocol 30 Testnet Evidence

Every contract and settlement hop below is live and publicly verifiable on **Stellar Testnet (Protocol 30)** ([`.deployments/testnet.json`](.deployments/testnet.json) · [`EVIDENCE.md`](EVIDENCE.md)):

| Component / Settlement Hop | Network | Testnet Proof |
| :--- | :--- | :--- |
| **`ViAppPriceOracle` (3-Source Median Guard, `11,058 B`)** | Stellar Testnet (P30) | [`CCKKKNN5QW…FA4WN`](https://stellar.expert/explorer/testnet/contract/CCKKKNN5QWKIICSQX5IYJASQHNCELAMHXZLVR4TDFTNT2PWUNWCFA4WN) · Live `push_trio(NVDA)` [`2132c931…37c3ad9e`](https://stellar.expert/explorer/testnet/tx/2132c93151207ed6d33edc3c6418db4b8ad900ed4524711a85709c0037c3ad9e) |
| **`ViAppDepositRouter` (CAP-0084 Muxed Router, `10,430 B`)** | Stellar Testnet (P30) | [`CAHGO22XJ5…2WBU`](https://stellar.expert/explorer/testnet/contract/CAHGO22XJ5JZYLCD3P6KA7FZZCV5PFIRN6Y7KWTO24SFYKQSXXCF2WBU) · Route [`f0c9b26a…`](https://stellar.expert/explorer/testnet/tx/f0c9b26a72aec9183340b79d7925e4c7866102e7d5994257c7c017862f66b7a8) · Deposit [`f91796bf…`](https://stellar.expert/explorer/testnet/tx/f91796bf2c91f8e205e460b0e352b7c14823e6552c0b9870be929a835058ce2d) · Settle [`bb30f1ed…`](https://stellar.expert/explorer/testnet/tx/bb30f1ed66e30a5f23c8aa7a226edad22b3cb1093f09c554592a14a01ad244c5) |
| **`ViAppAgentPolicy` (Delegated Daily Cap, `8,996 B`)** | Stellar Testnet (P30) | [`CDLFVITESV…NXLY`](https://stellar.expert/explorer/testnet/contract/CDLFVITESVOWQWELRHPNPZ6RZYQZHCQ3CW5RJ4I7MMWSYBZJFOEJNXLY) · Policy [`4ae51533…`](https://stellar.expert/explorer/testnet/tx/4ae51533e0eff58b54de1147ab90739aaa18839a8f57631d86f7767e522c9ed6) · Exec [`106d4e7a…`](https://stellar.expert/explorer/testnet/tx/106d4e7ac64b8c38f12f2f42b000f0a6d4e7b74905c9f3d3482080a5b5dc253b) |
| **`ViAppCctpEntry` (Parallax-Ported CCTP V2, `13,816 B`)** | Stellar Testnet (P30) | [`CCJHRLQF4U…F7J7`](https://stellar.expert/explorer/testnet/contract/CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7) · SDEX [`9ecf0aab…`](https://stellar.expert/explorer/testnet/tx/9ecf0aab17e7524917d36d581aea87a094ca6550c309e368b7cdb9c6f50b7036) · Base [`1647b267…`](https://stellar.expert/explorer/testnet/tx/1647b267abeee9d997c69b0048d8b0e8b8419cde2c88568a791fd50857a94887) · Solana [`58a5ba7a…`](https://stellar.expert/explorer/testnet/tx/58a5ba7af6a8bcf72de09be3f814f1790ea3b260f530b1fef2f7038fbfa12d80) |
| **`ViAppGiftVault` (Stock Gifting Vault, `12,795 B`)** | Stellar Testnet (P30) | [`CDG2MIJEGL…CBD4`](https://stellar.expert/explorer/testnet/contract/CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4) · Create [`a45ef1cc…`](https://stellar.expert/explorer/testnet/tx/a45ef1cc24c138ccfd2b9e55645247482a4621004816535ec819e45ef902f5cc) · Claim [`abdefd9b…`](https://stellar.expert/explorer/testnet/tx/abdefd9b50f8575178869779022ab3e1171046eefcc460595e1b92dc2c93b109) |
| **`ViAppLandDeedVault` (GPS Real Estate, `17,167 B`)** | Stellar Testnet (P30) | [`CBHV425VRJ…57MC`](https://stellar.expert/explorer/testnet/contract/CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC) · Register [`8245307f…`](https://stellar.expert/explorer/testnet/tx/8245307f704ab0a9d8d31aaa8218ec926e9f1c393e3fd9a1ab92cd38ee7ac418) · Attest [`7412fdc7…`](https://stellar.expert/explorer/testnet/tx/7412fdc7bbbe6c54b53fae306b21efe00e2a10391c870f9b23a420f5c223cd6b) · Claim [`0b7f87a6…`](https://stellar.expert/explorer/testnet/tx/0b7f87a6adc671c4bab2613792f0aa6b7b5e7895de0d21fa92d302c5892a7b19) |
| **Official TypeScript SDK** | npm | [`@viapptoken/stellar-sdk@0.1.0`](https://www.npmjs.com/package/@viapptoken/stellar-sdk) (`96/96` TS tests · `17/17` Rust tests) |

---

## Two RWA Pillars

1. **Holiday Tokenized Stock Gifting & Cross-Chain Execution (`/send`, `/shares`, `/verify`):** Pay in `XLM`/`USDC` via Varial (Freighter), MetaMask Stellar, xBull, or the 15-second Seedless Passkey Sponsored Demo; guard quotes with 3-source oracle medians; auto-route deposits via CAP-0084 `W...` muxed addresses; issue engraved maroon-and-gold Share Certificates (SVG/PDF/Pinata IPFS) with live Resend + Supabase email delivery.
2. **Digitalized Real Estate on Stellar with GPS Coordinates (`/deeds`, `/deeds/new`):** Client-side AES-256-GCM encrypted land title deeds pinned on Pinata IPFS with SHA-256 + **GPS Latitude & Longitude** anchored on-chain in `LandDeedVault`, OpenStreetMap pin verification, accredited notary attestation, and gasless certified-copy claim links.

---

## How It Works

```mermaid
flowchart LR
  U["Stellar Wallet (Varial / MetaMask / Passkey Demo)"] -->|"1. Oracle Median Guard (<=2.5%)"| O["ViAppPriceOracle (3-Source Median)"]
  U -->|"2a. CAP-0084 W... Muxed Deposit"| R["ViAppDepositRouter"]
  U -->|"2b. Delegated Agent Policy"| P["ViAppAgentPolicy"]
  O & R & P -->|"3. SDEX XLM->USDC + CCTP V2 / GiftVault"| C["Base Sepolia (Domain 6) / Solana Devnet (Domain 5)"]
  C --> G["Share Certificate (SVG / PDF / IPFS) + Resend Email"]
  L["Real Estate Partner"] -->|"AES-256-GCM + GPS Lat/Lng"| D["LandDeedVault + Pinata IPFS"]
```

---

## Direct Stock Ownership on Stellar (Coming Soon)

- **Stage 1 (Live on Stellar Testnet Protocol 30):** Full 6-contract Protocol 30 suite (`ViAppPriceOracle`, `ViAppDepositRouter`, `ViAppAgentPolicy`, `ViAppCctpEntry`, `GiftVault`, `LandDeedVault`) + cross-chain stock execution (`Base Sepolia` & `Solana Devnet`) + GPS-verified Real Estate deeds.
- **Stage 2 (Coming Soon — Direct Stock Ownership on Stellar):** Hold 1:1 Proof-of-Reserve backed US equities directly inside a Stellar wallet once regulated Stellar-native equity issuers launch on Mainnet.

---

## Workspace Structure

- `packages/contracts/{stellar,land-registry,cctp-entry,price-oracle,deposit-router,agent-policy}` — 6 Soroban Protocol 30 (`soroban-sdk 30.0.0`, `wasm32v1-none` ≤ 18 KB) smart contracts (`17/17` Rust tests).
- `packages/core` — CAP-0084 `W...` StrKey encoder/decoder, 3-source multi-oracle median guard, `STELLAR_TESTNET_CCTP` & `STELLAR_MAINNET_CCTP`, Ed25519 claim crypto (`86/86` tests).
- `packages/agent` — CLI stock checkout plugin (`buy`, `oracle`, `deposit-address`, `stocks`, `quote`, `stats`, `gift`) (`6/6` tests).
- `packages/stellar-sdk` — Published `@viapptoken/stellar-sdk` (`4/4` tests).
- `packages/web` — Next.js App Router web app & APIs deployed on Vercel.

## License

MIT — see [LICENSE](LICENSE).
