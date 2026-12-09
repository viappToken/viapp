# ViApp RWA — Verified On-Chain Testnet Evidence

Every contract, IPFS ciphertext pin, cross-chain CCTP burn, and settlement transaction below was executed live on **Stellar Testnet** and is independently verifiable on-chain (manifest: [`.deployments/testnet.json`](.deployments/testnet.json)).

## 1. Soroban v27 Contracts (Stellar Testnet — Live & Verified)

| Contract | Target / Size | Contract ID | WASM Hash | Explorer |
|---|---|---|---|---|
| **`ViAppCctpEntry` (Parallax-ported CCTP V2 rail)** | `wasm32v1-none` · 16,570 B | `CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7` | `fa53fdfa…6163ea` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7) |
| **`GiftVault` (`viapp-gift-vault`)** | `wasm32v1-none` · 15,149 B | `CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4` | `14e4c5a8…4127b5` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4) |
| **`LandDeedVault` (`viapp-land-registry`)** | `wasm32v1-none` · 19,717 B | `CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC` | `0abc3116…dc0fd3` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC) |

## 2. Parallax-Ported Cross-Chain CCTP V2 Proof (`XLM` / `USDC` → Base Sepolia & Solana Devnet)

- **Buyer Account:** `GC5RK562K6MDTEJDMT5KLXZBY5C2YJDA3ICPOFGHOCTH3TWQEYN4HSTY`
- **Circle Testnet USDC SAC:** `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` (Issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`)
- **Testnet CCTP Messenger:** `CBNVUPC44B2JWP3MUSC2VIGRLT2WA6EM4L657HCTXISVFIQ33XMURETI`
- **Zero Principal Custody Invariant:** `usdc.balance(ViAppCctpEntry) === accrued_fees() === 5,000,000` stroops (`$0.50` total fees; **`0` stroops residual user principal**, including exact 10-stroop canonical rounding refund on `25.0000007 USDC`).

| Step | On-Chain Action | Stellar Testnet Tx Hash | Ledger | Result |
|---|---|---|---:|:---:|
| 1. Native SDEX `XLM → USDC` | `changeTrust` + `pathPaymentStrictSend` (`50 XLM → 120.66 USDC`) | [`9ecf0aab…50b7036`](https://stellar.expert/explorer/testnet/tx/9ecf0aab17e7524917d36d581aea87a094ca6550c309e368b7cdb9c6f50b7036) | `6150430` | **SUCCESS** |
| 2. Flow 1: `NVDA` → Base Sepolia (Domain `6`) | `buy_stock_cross_chain(25.0000007 USDC, Domain 6, NVDA)` | [`1647b267…7a94887`](https://stellar.expert/explorer/testnet/tx/1647b267abeee9d997c69b0048d8b0e8b8419cde2c88568a791fd50857a94887) | `6150441` | **BURNED** |
| 3. Flow 2: `AAPL` → Solana Devnet (Domain `5`) | `buy_stock_cross_chain(15.0000000 USDC, Domain 5, AAPL)` | [`58a5ba7a…fa12d80`](https://stellar.expert/explorer/testnet/tx/58a5ba7af6a8bcf72de09be3f814f1790ea3b260f530b1fef2f7038fbfa12d80) | `6150442` | **BURNED** |

## 3. Stock Gifting Vault Proof (`GiftVault` — 9 Testnet Stock SACs)

| Step | On-Chain Function | Stellar Testnet Tx Hash | Result |
|---|---|---|:---:|
| 1. Create Gift #1 (`NVDA`) | `create_gift(...)` | [`a45ef1cc…02f5cc`](https://stellar.expert/explorer/testnet/tx/a45ef1cc24c138ccfd2b9e55645247482a4621004816535ec819e45ef902f5cc) | **SUCCESS** |
| 2. Claim Gift #1 (`NVDA`) | `claim_gift(...)` | [`abdefd9b…93b109`](https://stellar.expert/explorer/testnet/tx/abdefd9b50f8575178869779022ab3e1171046eefcc460595e1b92dc2c93b109) | **CLAIMED** |
| 3. Create Gift #2 (`AAPL`) | `create_gift(...)` | [`5b8b7809…dfe251`](https://stellar.expert/explorer/testnet/tx/5b8b7809ae715c90e2259c21b46d2c90982ab7a1ddd0437e7a97df4119dfe251) | **OPEN** |
| 4. Create Gift #3 (`NVDA`) | `create_gift(...)` | [`1b6661dc…af9bfc`](https://stellar.expert/explorer/testnet/tx/1b6661dcccc7dd4e76de910354c384f18ae19f89f21a5b8f5ebdfa85d0af9bfc) | **OPEN** |

## 4. Digitalized Real Estate & GPS Land Deed Proof (`LandDeedVault` + Pinata IPFS)

- **Sample Parcel:** `PLOT-42-LEKKI-PHASE-1` (`NG-LA`, 650 m²)
- **Encrypted Ciphertext on Pinata IPFS (AES-256-GCM):** `bafkreighaekgq2wxep4sw2pwu2rxqt7z7h3x2ifrvbz75uvudbuwumwuau`
- **Plaintext Document SHA-256 (Anchored On-Chain):** `3cbc2479894c884a7045a2fa163ae665810744fa580dc869afd8ec2f121b4c54`
- **GPS Coordinates Support:** `/deeds/new` captures **Latitude & Longitude** (manual or browser geolocation + OpenStreetMap verification) and anchors `GPS: <lat>, <lng>` directly into `LandDeedVault`'s on-chain jurisdiction metadata.

| Step | On-Chain Function | Stellar Testnet Tx Hash | Result |
|---|---|---|:---:|
| 1. Deploy `LandDeedVault` | `__constructor(admin, relayer)` | [`e553f30d…838edb6`](https://stellar.expert/explorer/testnet/tx/e553f30d456b9304b809796a3f9c30d5a61a13ffa5beb7d1fadc83c5f838edb6) | **SUCCESS** |
| 2. Register Accredited Notary | `set_notary(notary, true, "NG-LA", ...)` | [`e77fb996…ba2c84a`](https://stellar.expert/explorer/testnet/tx/e77fb99647158591557470ca2e2dbbf30ffef92cb80c586620a2dba3cba2c84a) | **SUCCESS** |
| 3. Register Land Deed #1 | `register_deed(owner, parcel_hash, doc_hash, cid, ...)` | [`8245307f…e7ac418`](https://stellar.expert/explorer/testnet/tx/8245307f704ab0a9d8d31aaa8218ec926e9f1c393e3fd9a1ab92cd38ee7ac418) | **SUCCESS** |
| 4. Notary Co-Sign & Attest | `attest_deed(notary, 1)` | [`7412fdc7…223cd6b`](https://stellar.expert/explorer/testnet/tx/7412fdc7bbbe6c54b53fae306b21efe00e2a10391c870f9b23a420f5c223cd6b) | **ATTESTED** |
| 5. Issue Certified Copy Link | `issue_certified_copy(owner, 1, CertifiedCopy, ...)` | [`02425de5…772b9d4`](https://stellar.expert/explorer/testnet/tx/02425de568d2d99a6c0111ff3b25b323377bb3f4b3dd5bea5c9cabf6e772b9d4) | **OPEN** |
| 6. Gasless Relayer Claim | `claim_certified_copy(1, recipient, ed25519_sig)` | [`0b7f87a6…892a7b19`](https://stellar.expert/explorer/testnet/tx/0b7f87a6adc671c4bab2613792f0aa6b7b5e7895de0d21fa92d302c5892a7b19) | **CLAIMED** |
| 7. Local Decrypt & On-Chain Audit | `verify_document(1, sha256(decrypted_pdf))` | Exact SHA-256 match + `DeedStatus::Attested` | **VERIFIED** |

## 5. Official Published TypeScript SDK

- **npm Package:** [`@viapptoken/stellar-sdk@0.1.0`](https://www.npmjs.com/package/@viapptoken/stellar-sdk)
- **Automated Tests:** `91/91` TypeScript tests + `14/14` Soroban Rust tests passing (`GiftVault`, `LandDeedVault`, `ViAppCctpEntry`).
