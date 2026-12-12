# ViApp RWA — Verified On-Chain Protocol 30 Testnet Evidence

Every contract, WASM hash, IPFS ciphertext pin, cross-chain CCTP burn, 3-source oracle guard push, CAP-0084 muxed deposit route, delegated agent policy execution, and land deed transaction below was executed live on **Stellar Testnet (Protocol 30 · `stellar-core 30.0.0`)** and is independently verifiable on-chain (manifest: [`.deployments/testnet.json`](.deployments/testnet.json)).

## 1. All 6 Protocol 30 Soroban Contracts (`soroban-sdk 30.0.0` · `stellar 30.0.1` · `wasm32v1-none`)

| Contract | Optimized WASM Size (Max 128 KB) | Contract ID (Stellar Testnet) | Reproducible WASM SHA-256 | Explorer |
|---|---:|---|---|---|
| **`ViAppPriceOracle` (3-Source Median Guard)** | `11,058 B` | `CCKKKNN5QWKIICSQX5IYJASQHNCELAMHXZLVR4TDFTNT2PWUNWCFA4WN` | `941fab13…054111` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CCKKKNN5QWKIICSQX5IYJASQHNCELAMHXZLVR4TDFTNT2PWUNWCFA4WN) |
| **`ViAppDepositRouter` (CAP-0084 Muxed Router)** | `10,430 B` | `CAHGO22XJ5JZYLCD3P6KA7FZZCV5PFIRN6Y7KWTO24SFYKQSXXCF2WBU` | `9fbab6e5…d2ca6c` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CAHGO22XJ5JZYLCD3P6KA7FZZCV5PFIRN6Y7KWTO24SFYKQSXXCF2WBU) |
| **`ViAppAgentPolicy` (Delegated Agent Policy)** | `8,996 B` | `CDLFVITESVOWQWELRHPNPZ6RZYQZHCQ3CW5RJ4I7MMWSYBZJFOEJNXLY` | `cd6a0327…7d8d7b` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CDLFVITESVOWQWELRHPNPZ6RZYQZHCQ3CW5RJ4I7MMWSYBZJFOEJNXLY) |
| **`ViAppCctpEntry` (Parallax-Ported CCTP V2)** | `13,816 B` | `CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7` | `6417405a…ac5d7` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7) |
| **`ViAppGiftVault` (`viapp-gift-vault`)** | `12,795 B` | `CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4` | `aa54a8ec…6736c` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4) |
| **`ViAppLandDeedVault` (GPS Real Estate)** | `17,167 B` | `CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC` | `a01b6b82…a23e6` | [StellarExpert](https://stellar.expert/explorer/testnet/contract/CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC) |

## 2. Protocol 30 Full Orbit Live On-Chain Proofs (Oracle Guard, CAP-0084 Muxed Router, Delegated Agent)

| Step | On-Chain Action | Stellar Testnet Tx Hash | Ledger | Result |
|---|---|---|---:|:---:|
| 1. 3-Source Oracle Median Push (`NVDA`) | `ViAppPriceOracle.push_trio(Reflector, Pyth, RedStone)` | [`2132c931…37c3ad9e`](https://stellar.expert/explorer/testnet/tx/2132c93151207ed6d33edc3c6418db4b8ad900ed4524711a85709c0037c3ad9e) | `6212462` | **MEDIAN OK** |
| 2. Register CAP-0084 Muxed Route (`NVDA`) | `ViAppDepositRouter.register_route` (`muxedId = 3713052485437006016`) | [`f0c9b26a…2f66b7a8`](https://stellar.expert/explorer/testnet/tx/f0c9b26a72aec9183340b79d7925e4c7866102e7d5994257c7c017862f66b7a8) | `6212468` | **REGISTERED** |
| 3. Route `$5` USDC to Muxed Deposit | `ViAppDepositRouter.route_deposit(5 USDC)` | [`f91796bf…5058ce2d`](https://stellar.expert/explorer/testnet/tx/f91796bf2c91f8e205e460b0e352b7c14823e6552c0b9870be929a835058ce2d) | `6212469` | **ROUTED** |
| 4. Settle Routed Deposit (`$5` USDC) | `ViAppDepositRouter.settle_routed(5 USDC)` | [`bb30f1ed…1ad244c5`](https://stellar.expert/explorer/testnet/tx/bb30f1ed66e30a5f23c8aa7a226edad22b3cb1093f09c554592a14a01ad244c5) | `6212470` | **SETTLED** |
| 5. Set Delegated Agent Policy | `ViAppAgentPolicy.set_policy($50/day, $25/tx, [NVDA,AAPL,TSLA])` | [`4ae51533…522c9ed6`](https://stellar.expert/explorer/testnet/tx/4ae51533e0eff58b54de1147ab90739aaa18839a8f57631d86f7767e522c9ed6) | `6212473` | **ACTIVE** |
| 6. Delegated Agent Buy Approval (`$5 NVDA`) | `ViAppAgentPolicy.authorize_execution($5 NVDA, Domain 6)` | [`106d4e7a…5dc253b`](https://stellar.expert/explorer/testnet/tx/106d4e7ac64b8c38f12f2f42b000f0a6d4e7b74905c9f3d3482080a5b5dc253b) | `6212474` | **APPROVED** |

## 3. Parallax-Ported Cross-Chain CCTP V2 Proof (`XLM` / `USDC` → Base Sepolia & Solana Devnet)

- **Zero Principal Custody Invariant:** `usdc.balance(ViAppCctpEntry) === accrued_fees() === 5,000,000` stroops (`0` stroops residual user principal, exact 10-stroop canonical rounding).

| Step | On-Chain Action | Stellar Testnet Tx Hash | Ledger | Result |
|---|---|---|---:|:---:|
| 1. Native SDEX `XLM → USDC` | `changeTrust` + `pathPaymentStrictSend` (`50 XLM → 120.66 USDC`) | [`9ecf0aab…50b7036`](https://stellar.expert/explorer/testnet/tx/9ecf0aab17e7524917d36d581aea87a094ca6550c309e368b7cdb9c6f50b7036) | `6150430` | **SUCCESS** |
| 2. `NVDA` → Base Sepolia (Domain `6`) | `buy_stock_cross_chain(25.0000007 USDC, Domain 6, NVDA)` | [`1647b267…7a94887`](https://stellar.expert/explorer/testnet/tx/1647b267abeee9d997c69b0048d8b0e8b8419cde2c88568a791fd50857a94887) | `6150441` | **BURNED** |
| 3. `AAPL` → Solana Devnet (Domain `5`) | `buy_stock_cross_chain(15.0000000 USDC, Domain 5, AAPL)` | [`58a5ba7a…fa12d80`](https://stellar.expert/explorer/testnet/tx/58a5ba7af6a8bcf72de09be3f814f1790ea3b260f530b1fef2f7038fbfa12d80) | `6150442` | **BURNED** |

## 4. Stock Gifting Vault & GPS Real Estate Proof

- **GiftVault:** Create Gift #1 (`NVDA`) [`a45ef1cc…02f5cc`](https://stellar.expert/explorer/testnet/tx/a45ef1cc24c138ccfd2b9e55645247482a4621004816535ec819e45ef902f5cc) · Claim Gift #1 [`abdefd9b…93b109`](https://stellar.expert/explorer/testnet/tx/abdefd9b50f8575178869779022ab3e1171046eefcc460595e1b92dc2c93b109)
- **LandDeedVault (Deed #1 `PLOT-42-LEKKI-PHASE-1`, Pinata IPFS `bafkreighaek…`, SHA-256 `3cbc2479…`):**
  Register [`8245307f…e7ac418`](https://stellar.expert/explorer/testnet/tx/8245307f704ab0a9d8d31aaa8218ec926e9f1c393e3fd9a1ab92cd38ee7ac418) · Attest [`7412fdc7…223cd6b`](https://stellar.expert/explorer/testnet/tx/7412fdc7bbbe6c54b53fae306b21efe00e2a10391c870f9b23a420f5c223cd6b) · Claim [`0b7f87a6…892a7b19`](https://stellar.expert/explorer/testnet/tx/0b7f87a6adc671c4bab2613792f0aa6b7b5e7895de0d21fa92d302c5892a7b19)
- **Automated Verification:** `96/96` TypeScript tests + `17/17` Protocol 30 Rust tests passing + `@viapptoken/stellar-sdk@0.1.0` on npm.
