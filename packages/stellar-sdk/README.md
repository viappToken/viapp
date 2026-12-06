# `@viapptoken/stellar-sdk`

Official TypeScript SDK for **ViApp RWA on Stellar** — Soroban v27 Certified Land Deed Registry, client-side AES-256-GCM document encryption & SHA-256 ledger verification, and non-custodial Ed25519 bearer-link grants.

## Install

```bash
npm install @viapptoken/stellar-sdk @stellar/stellar-sdk
```

## Quick Start

```ts
import {
  LandRegistryClient,
  encryptDocument,
  decryptAndVerifyDocument,
  wrapDocKey,
  unwrapDocKey,
  newClaimKey,
  buildDeedLink,
  DEPLOYMENTS,
} from "@viapptoken/stellar-sdk";

// 1. Encrypt a land title PDF locally & compute its SHA-256 hash
const pdfBytes = new Uint8Array(/* PDF bytes */);
const encrypted = await encryptDocument(pdfBytes);

// 2. Wrap the document key with an ephemeral Ed25519 claim secret
const claim = newClaimKey();
const sealedDocKey = await wrapDocKey(claim.secret, encrypted.docKey);

// 3. Verify & decrypt on the recipient's browser
const unwrappedKey = await unwrapDocKey(claim.secret, sealedDocKey);
const { verified, actualHashHex } = await decryptAndVerifyDocument(
  encrypted.ciphertext,
  unwrappedKey,
  encrypted.docHashHex,
);
console.log({ verified, actualHashHex, link: buildDeedLink("https://web-rust-three-93.vercel.app", 1n, claim.secret) });
```

## License

MIT
