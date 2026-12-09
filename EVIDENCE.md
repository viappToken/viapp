# ViApp RWA — Verified On-Chain Evidence

Every contract, IPFS ciphertext pin, and settlement transaction below was executed live and is independently verifiable on-chain.

## 1. Soroban v27 Contracts (Stellar Testnet — Live & Verified)

| Contract | Target / Size | Contract ID | WASM Hash | Explorer |
|---|---|---|---|---|
| **`LandDeedVault` (`viapp-land-registry`)** | `wasm32v1-none` · 19,717 B | `CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC` | `0abc3116…dc0fd3` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC) |
| **`GiftVault` (`viapp-gift-vault`)** | `wasm32v1-none` · 15,149 B | `CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4` | `14e4c5a8…4127b5` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4) |

## 2. Certified Land Document End-to-End Proof (Soroban + Pinata IPFS)

- **Sample Parcel:** `PLOT-42-LEKKI-PHASE-1` (`NG-LA`, 650 m²)
- **Encrypted Ciphertext on Pinata IPFS (AES-256-GCM):** `bafkreighaekgq2wxep4sw2pwu2rxqt7z7h3x2ifrvbz75uvudbuwumwuau`
- **Plaintext Document SHA-256 (Anchored On-Chain):** `3cbc2479894c884a7045a2fa163ae665810744fa580dc869afd8ec2f121b4c54`

| Step | On-Chain Function | Stellar Testnet Tx Hash | Result |
|---|---|---|:---:|
| 1. Deploy `LandDeedVault` | `__constructor(admin, relayer)` | [`e553f30d…838edb6`](https://stellar.expert/explorer/testnet/tx/e553f30d456b9304b809796a3f9c30d5a61a13ffa5beb7d1fadc83c5f838edb6) | **SUCCESS** |
| 2. Register Accredited Notary | `set_notary(notary, true, "NG-LA", ...)` | [`e77fb996…ba2c84a`](https://stellar.expert/explorer/testnet/tx/e77fb99647158591557470ca2e2dbbf30ffef92cb80c586620a2dba3cba2c84a) | **SUCCESS** |
| 3. Register Land Deed #1 | `register_deed(owner, parcel_hash, doc_hash, cid, ...)` | [`8245307f…e7ac418`](https://stellar.expert/explorer/testnet/tx/8245307f704ab0a9d8d31aaa8218ec926e9f1c393e3fd9a1ab92cd38ee7ac418) | **SUCCESS** |
| 4. Notary Co-Sign & Attest | `attest_deed(notary, 1)` | [`7412fdc7…223cd6b`](https://stellar.expert/explorer/testnet/tx/7412fdc7bbbe6c54b53fae306b21efe00e2a10391c870f9b23a420f5c223cd6b) | **ATTESTED** |
| 5. Issue Certified Copy Link | `issue_certified_copy(owner, 1, CertifiedCopy, ...)` | [`02425de5…772b9d4`](https://stellar.expert/explorer/testnet/tx/02425de568d2d99a6c0111ff3b25b323377bb3f4b3dd5bea5c9cabf6e772b9d4) | **OPEN** |
| 6. Gasless Relayer Claim | `claim_certified_copy(1, recipient, ed25519_sig)` | [`0b7f87a6…892a7b19`](https://stellar.expert/explorer/testnet/tx/0b7f87a6adc671c4bab2613792f0aa6b7b5e7895de0d21fa92d302c5892a7b19) | **CLAIMED** |
| 7. Local Decrypt & On-Chain Audit | `verify_document(1, sha256(decrypted_pdf))` | Exact SHA-256 match + `DeedStatus::Attested` | **VERIFIED** |

## 3. Official Published TypeScript SDK

- **npm Package:** [`@viapptoken/stellar-sdk@0.1.0`](https://www.npmjs.com/package/@viapptoken/stellar-sdk)
- **Test Coverage:** `100%` passing (`@viapptoken/stellar-sdk`, `@viapp/core`, `@viapp/agent`, `viapp-gift-vault`, `viapp-land-registry`)

## 4. Mainnet Deployment Status

- `.deployments/mainnet.json` is staged for Stellar Mainnet deployment of both `LandDeedVault` and `GiftVault` (requiring ~25–40 XLM in the Mainnet deployer/relayer accounts).


## Soroban v27 `ViAppCctpEntry` (Parallax-Ported Cross-Chain Testnet Rail)

| Item | Verified Value |
|---|---|
| Contract ID (Stellar Testnet) | [`CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7`](https://stellar.expert/explorer/testnet/contract/CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7) |
| WASM Hash (`wasm32v1-none`, `16,570 bytes`) | `fa53fdfab38cbfd6bd181ad7f02af9de0ad8d8dcd466496a5d6a60e43b6163ea` |
| Enabled Cross-Chain Domains | Domain `6` (Base Sepolia, EVM-style) · Domain `5` (Solana Devnet) |
| Live On-Chain `quote(25 USDC, Base Sepolia)` | `{"amount":"250000000","fee":"3000000","forward_fee":"500000","forwarded":true,"net_burned":"247000000","remainder":"0","wrapper_take":"2500000"}` |
| Manifest | [`.deployments/testnet.json`](.deployments/testnet.json) |
