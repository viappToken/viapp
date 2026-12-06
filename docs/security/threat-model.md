# ViApp Threat Model (Stellar Smart Contracts / Soroban)

This document defines the trust boundaries, attacker capabilities, and enforced security invariants for **ViApp** on the **Stellar network**.

## 1. System Architecture & Trust Boundaries

ViApp consists of four security boundaries:
1. **Browser Client (`/send`, `/g/stellar/:id`):** Generates ephemeral Ed25519 claim keypairs (`S...`), derives AES-256-GCM note keys via HKDF-SHA256, signs Soroban `create_gift` transactions in **Freighter** (non-custodial), and signs domain-separated claim digests in the browser. The claim secret (`#S...`) never leaves the URL fragment or `sessionStorage`.
2. **Soroban `GiftVault` Contract (`packages/contracts/stellar/src/lib.rs`):** Holds SEP-0041 Stellar Asset Contract (SAC) tokens in non-custodial escrow, tracks per-token `DataKey::Liabilities(Address)` in `persistent()` storage, verifies domain-separated SHA-256 + Ed25519 proofs via `env.crypto().ed25519_verify()`, and enforces CEI (Checks-Effects-Interactions).
3. **Gasless Relayer (`OpenZeppelin Relayer` / `STELLAR_RELAYER_SECRET`):** Sponsors network fees for `claim(gift_id, recipient, signature)`. Even a compromised relayer **cannot redirect funds**, because `signature` is cryptographically bound to `(network_id, contract_id, gift_id, recipient)`.
4. **Stellar RPC & Price Feeds:** Read-only simulation (`next_gift_id`, `get_gift`) and transaction submission (`prepareTransaction` / `sendTransaction` / `pollTransaction`).

## 2. Threat Matrix & Enforced Invariants

| Threat | Mitigation & Code Reference |
|---|---|
| **Unauthorized token pull / middleware auth replay** | `create_gift()` enforces outer-layer `sender.require_auth()` before nested `token::Client::transfer(&sender, &contract_addr, &amount)` and verifies exact post-transfer balance delta (`balance_after - balance_before`). Verified by `env.auths()` assertions in `tests/test_vault.rs`. |
| **Front-runnable initialization** | Atomic CAP-0058 `pub fn __constructor(...)` sets `Admin`, `Relayer`, `NextGiftId`, and `IsPaused` at deployment; `initialize()` additionally enforces `admin.require_auth()` and `AlreadyInitialized`. |
| **Cross-network / cross-contract signature replay** | Both `viapp:register:` and `viapp:claim:` digests hash `env.ledger().network_id()` and `env.current_contract_address()` plus `sender` or `(gift_id, recipient)`. |
| **Claim key reuse / double claim** | `DataKey::ClaimKeyUsed(BytesN<32>)` in `persistent()` storage rejects duplicate claim keys (`ClaimKeyAlreadyUsed`). `gift.state` transitions to `State::Claimed` **before** `client.transfer()` (CEI). |
| **Admin draining escrowed user gifts** | `rescue_surplus()` strictly caps withdrawals to `balance - DataKey::Liabilities(token)`. `refund()` is strictly **unpausable** after `gift.expiry`. |
| **64 KB `instance()` storage bloat / TTL archival** | Only 4 scalar keys live in `instance()`. Per-gift and per-token keys live in `persistent()` storage with `extend_ttl(30d, 95d)` exceeding `MAX_LIFETIME = 90d`. TTL expiry is never used as a security deadline (expiry is checked against `env.ledger().timestamp()`). |
| **Leaked server secrets / fabricated receipts** | No deterministic private keys exist in source code. `executeStellarRelayerClaim()` requires `OPENZEPPELIN_RELAYER_*` or `STELLAR_RELAYER_SECRET` from server env and fails closed (`503 relayer_not_configured`) rather than fabricating offline hashes. |
| **URL fragment secret leakage** | `takeClaimKey()` strips `window.location.hash` immediately via `history.replaceState` before any network request and erases `sessionStorage` once claimed. |
| **Classic SAC Issuer Governance (Mainnet Checklist)** | Before Mainnet launch of any custom-admin SAC, `sac.set_admin(&contract)` MUST execute before locking the classic issuer (`masterWeight: 0`). For regulated assets, SEP-0008 compliance flags (`AUTH_REQUIRED`, `AUTH_REVOCABLE`) are enforced at the issuer level. |
