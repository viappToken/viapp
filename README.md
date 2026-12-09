<p align="center"><img src="packages/web/public/v-mark.svg" alt="ViApp" width="64"></p>

<h1 align="center">ViApp — Real-World Assets &amp; Tokenized Stock Gifting on Stellar</h1>

<p align="center">
  <a href="https://web-rust-three-93.vercel.app"><img alt="Live App" src="https://img.shields.io/badge/Live%20App-Vercel%20Testnet-00B07A?style=for-the-badge"></a>
  <a href="EVIDENCE.md"><img alt="Stellar Smart Contracts" src="https://img.shields.io/badge/Stellar-Soroban%20v27-7D00FF?style=for-the-badge&logo=stellar"></a>
  <a href="https://www.npmjs.com/package/@viapptoken/stellar-sdk"><img alt="npm SDK" src="https://img.shields.io/badge/npm-@viapptoken%2Fstellar--sdk-CB3837?style=for-the-badge&logo=npm"></a>
  <a href="https://github.com/viappToken/viapp/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/viappToken/viapp/ci.yml?style=for-the-badge&label=CI"></a>
  <img alt="custody" src="https://img.shields.io/badge/custody-non--custodial-00B07A?style=for-the-badge">
  <a href="LICENSE"><img alt="license" src="https://img.shields.io/badge/license-MIT-16130E?style=for-the-badge"></a>
</p>

<p align="center">
  <b>Gift real tokenized stocks &amp; anchor GPS-verified real estate title deeds on Stellar.</b><br />
  <b>Non-custodial Soroban v27 contracts, Parallax-ported Circle CCTP V2 cross-chain rails, encrypted Pinata IPFS deeds, and live Resend + Supabase gift email delivery.</b>
</p>

> **Live Web App (Stellar Testnet):** [https://web-rust-three-93.vercel.app](https://web-rust-three-93.vercel.app)  
> **Honest Network Status:** All three Soroban v27 contracts (`ViAppCctpEntry`, `GiftVault`, `LandDeedVault`), cross-chain CCTP burns (`Base Sepolia` & `Solana Devnet`), stock gift vault transactions, and encrypted GPS real estate deed proofs are live and verifiable on **Stellar Testnet** (see [Verified Testnet Evidence](#verified-testnet-evidence) & [`EVIDENCE.md`](EVIDENCE.md)).

---

## Contents

[Verified Testnet Evidence](#verified-testnet-evidence) · [Two RWA Pillars](#two-rwa-pillars) · [How It Works](#how-it-works) · [Direct Stock Ownership on Stellar (Coming Soon)](#direct-stock-ownership-on-stellar-coming-soon) · [SDK Integration](#sdk-integration) · [Workspace Structure](#workspace-structure) · [Local Verification](#local-verification)

---

## Verified Testnet Evidence

Every contract, cross-chain burn, stock gift, and encrypted land deed hop below is live and publicly verifiable on **Stellar Testnet** ([`.deployments/testnet.json`](.deployments/testnet.json) · [`EVIDENCE.md`](EVIDENCE.md)):

| Component / Settlement Hop | Network | Testnet Proof |
| :--- | :--- | :--- |
| **`ViAppCctpEntry` (Soroban v27, ported from [Parallax](https://github.com/parallaxtoken/parallax))** | Stellar Testnet | [`CCJHRLQF4U…F7J7`](https://stellar.expert/explorer/testnet/contract/CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7) (`16,570 B` WASM · Base Sepolia Domain `6` + Solana Devnet Domain `5`) |
| **`GiftVault` (Soroban v27)** | Stellar Testnet | [`CDG2MIJEGL…CBD4`](https://stellar.expert/explorer/testnet/contract/CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4) (`15,149 B` WASM · 9 live Testnet stock SACs `NVDA`–`QQQ`) |
| **`LandDeedVault` (Soroban v27 — GPS Real Estate RWA)** | Stellar Testnet | [`CBHV425VRJ…57MC`](https://stellar.expert/explorer/testnet/contract/CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC) (`19,717 B` WASM · AES-256-GCM Pinata IPFS + GPS coordinates) |
| **Live Native SDEX `XLM → Circle Testnet USDC` Swap** | Stellar Testnet | [`9ecf0aab…50b7036`](https://stellar.expert/explorer/testnet/tx/9ecf0aab17e7524917d36d581aea87a094ca6550c309e368b7cdb9c6f50b7036) (Ledger `6150430` · `50 XLM → 120.66 USDC`) |
| **Live CCTP Burn: `NVDA` → Base Sepolia (Domain `6`)** | Stellar Testnet | [`1647b267…7a94887`](https://stellar.expert/explorer/testnet/tx/1647b267abeee9d997c69b0048d8b0e8b8419cde2c88568a791fd50857a94887) (Ledger `6150441` · `25.0000007 USDC`, 10-stroop canonical rounding, `0` residual principal) |
| **Live CCTP Burn: `AAPL` → Solana Devnet (Domain `5`)** | Stellar Testnet | [`58a5ba7a…fa12d80`](https://stellar.expert/explorer/testnet/tx/58a5ba7af6a8bcf72de09be3f814f1790ea3b260f530b1fef2f7038fbfa12d80) (Ledger `6150442` · `15.0000000 USDC`, zero principal custody verified) |
| **Live Stock Gift Create & Claim (`NVDA`)** | Stellar Testnet | Create [`a45ef1cc…02f5cc`](https://stellar.expert/explorer/testnet/tx/a45ef1cc24c138ccfd2b9e55645247482a4621004816535ec819e45ef902f5cc) · Claim [`abdefd9b…93b109`](https://stellar.expert/explorer/testnet/tx/abdefd9b50f8575178869779022ab3e1171046eefcc460595e1b92dc2c93b109) |
| **Live Encrypted Land Deed #1 + Notary Attestation + Claim** | Stellar Testnet | Register [`8245307f…e7ac418`](https://stellar.expert/explorer/testnet/tx/8245307f704ab0a9d8d31aaa8218ec926e9f1c393e3fd9a1ab92cd38ee7ac418) · Attest [`7412fdc7…223cd6b`](https://stellar.expert/explorer/testnet/tx/7412fdc7bbbe6c54b53fae306b21efe00e2a10391c870f9b23a420f5c223cd6b) · Claim [`0b7f87a6…892a7b19`](https://stellar.expert/explorer/testnet/tx/0b7f87a6adc671c4bab2613792f0aa6b7b5e7895de0d21fa92d302c5892a7b19) |
| **Official TypeScript SDK** | npm | [`@viapptoken/stellar-sdk@0.1.0`](https://www.npmjs.com/package/@viapptoken/stellar-sdk) (`91/91` TS tests · `14/14` Rust tests) |

---

## Two RWA Pillars

1. **Holiday Tokenized Stock Gifting (`/send`, `/shares`, `/verify`):**
   - Pay from **Stellar Testnet (`XLM` or `USDC`)** via native SDEX swaps and Parallax-ported Circle CCTP V2 cross-chain rails (`Base Sepolia` & `Solana Devnet`).
   - Separated **Send to Email** (live editable Supabase templates delivered via **Resend** with 1-click test emailer & 3-step minting guide) and **Send to Wallet** flows with strict chain compatibility enforcement and uncapped custom USD amounts.
   - Verifiable maroon-and-gold **Share Certificates** with engraved personal notes, **Days Claimable** (`7 / 30 / 90` days), 1-click **SVG / PDF** download, **Pinata IPFS** NFT metadata pinning, live account history (`/shares`), and independent audit (`/verify`).

2. **Digitalized Real Estate on Stellar with GPS Coordinates (`/deeds`, `/deeds/new`):**
   - Built for real estate partners bringing physical land documentation onto Stellar without exposing sensitive title PDFs publicly.
   - Captures physical parcel metadata plus **GPS Latitude & Longitude** (manual entry or 1-click browser geolocation with live OpenStreetMap pin verification).
   - Encrypts title deeds client-side with **AES-256-GCM**, pins the ciphertext on **Pinata IPFS**, and anchors the plaintext **SHA-256 hash + GPS coordinates** on-chain inside Soroban **`LandDeedVault`** with accredited notary attestation and gasless certified-copy transfer links.

---

## How It Works

```mermaid
flowchart LR
  U["Stellar Wallet (Freighter: XLM / USDC)"] -->|"1. Native SDEX XLM->USDC"| E["ViAppCctpEntry / GiftVault (Soroban v27)"]
  E -->|"2a. Cross-Chain Burn (CCTP V2)"| C["Base Sepolia (Domain 6) / Solana Devnet (Domain 5)"]
  E -->|"2b. Holiday Gift Claim + Resend Email"| G["Maroon-and-Gold Share Certificate (SVG / PDF / Pinata IPFS)"]
  L["Real Estate Partner / Title Owner"] -->|"3. AES-256-GCM Encrypt + GPS Lat/Lng"| D["LandDeedVault (Soroban v27 + Pinata IPFS)"]
  G & D --> V["Account History (/shares) & Independent Audit (/verify)"]
```

---

## Direct Stock Ownership on Stellar (Coming Soon)

- **Stage 1 (Live on Stellar Testnet):** Pay `XLM` or `USDC` on Stellar Testnet → execute cross-chain stock burns via `ViAppCctpEntry` (`Base Sepolia` & `Solana Devnet`), gift verifiable stock certificates via `GiftVault` + Resend + Supabase + Pinata IPFS, and anchor GPS-verified real estate title deeds on `LandDeedVault`.
- **Stage 2 (Coming Soon — Direct Stock Ownership on Stellar):** Hold and settle 1:1 Proof-of-Reserve backed US equities directly inside a Stellar wallet once Stellar-native regulated equity issuers launch on Mainnet.

---

## SDK Integration

```bash
npm install @viapptoken/stellar-sdk
```

- `LandRegistryClient` — registers, attests, transfers, and verifies GPS-anchored encrypted land deeds on `LandDeedVault`.
- `verifyDeedClaim` & `DEPLOYMENTS` — offline SHA-256 deed verification helpers and live Stellar contract manifests.

---

## Workspace Structure

- `packages/contracts/cctp-entry` — Soroban v27 `ViAppCctpEntry` contract ported from Parallax (`wasm32v1-none`, 10-stroop canonical rounding, zero principal custody).
- `packages/contracts/stellar` — Soroban v27 `viapp-gift-vault` smart contract (`10/10` Rust tests).
- `packages/contracts/land-registry` — Soroban v27 `LandDeedVault` contract for GPS-anchored encrypted Real Estate RWA (`3/3` Rust tests).
- `packages/core` — Multi-venue quoting, `STELLAR_TESTNET_CCTP` & `STELLAR_MAINNET_CCTP` configs, strict recipient/chain validation, Ed25519 claim key crypto (`83/83` Vitest tests).
- `packages/stellar-sdk` — Published [`@viapptoken/stellar-sdk`](https://www.npmjs.com/package/@viapptoken/stellar-sdk) (`4/4` Vitest tests).
- `packages/web` — Next.js App Router web application deployed on Vercel (`https://web-rust-three-93.vercel.app`).
- `supabase/migrations` — SQL schemas for editable `email_templates`, `stock_gifts`, `certificate_nfts`, and GPS `land_deeds`.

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
