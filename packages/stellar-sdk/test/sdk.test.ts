import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import {
  buildDeedLink,
  computeParcelHash,
  decryptAndVerifyDocument,
  encryptDocument,
  newClaimKey,
  parseDeedLink,
  signDeedClaim,
  signDeedRegisterProof,
  STELLAR_NETWORKS,
  unwrapDocKey,
  verifyDeedClaim,
  verifyDeedRegisterProof,
  wrapDocKey,
} from "../src/index.js";

const MOCK_REGISTRY = "CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4";

describe("@viapptoken/stellar-sdk", () => {
  it("encrypts, wraps key, unwraps key, decrypts, and verifies land deed PDF bytes", async () => {
    const samplePdf = new TextEncoder().encode("%PDF-1.7 Certified Land Title Parcel PLOT-42-LEKKI");
    const enc = await encryptDocument(samplePdf);
    expect(enc.docHashHex).toMatch(/^[0-9a-f]{64}$/);
    expect(enc.ciphertext[0]).toBe(0x01);

    const claim = newClaimKey();
    const wrapped = await wrapDocKey(claim.secret, enc.docKey);
    const unwrapped = await unwrapDocKey(claim.secret, wrapped);

    const res = await decryptAndVerifyDocument(enc.ciphertext, unwrapped, enc.docHashHex);
    expect(res.verified).toBe(true);
    expect(new TextDecoder().decode(res.plaintext)).toContain("PLOT-42-LEKKI");

    // Tampered expected hash fails verification
    const bad = await decryptAndVerifyDocument(enc.ciphertext, unwrapped, "0".repeat(64));
    expect(bad.verified).toBe(false);
  });

  it("computes deterministic normalized parcel hashes", async () => {
    const h1 = await computeParcelHash("ng-la", " plot-42 ");
    const h2 = await computeParcelHash("NG-LA", "PLOT-42");
    expect(Buffer.from(h1).toString("hex")).toBe(Buffer.from(h2).toString("hex"));
  });

  it("builds and parses certified deed bearer links without exposing secrets", () => {
    const claim = newClaimKey();
    const link = buildDeedLink("https://web-rust-three-93.vercel.app", 7n, claim.secret);
    expect(link).toBe(`https://web-rust-three-93.vercel.app/d/stellar/7#${claim.secret}`);
    const parsed = parseDeedLink(link);
    expect(parsed.grantId).toBe(7n);
    expect(parsed.claimSecret).toBe(claim.secret);
  });

  it("signs and verifies domain-separated Ed25519 deed register & claim proofs", async () => {
    const claim = newClaimKey();
    const issuer = Keypair.random().publicKey();
    const recipient = Keypair.random().publicKey();
    const pass = STELLAR_NETWORKS.testnet.passphrase;

    const regProof = await signDeedRegisterProof(claim.secret, MOCK_REGISTRY, pass, issuer);
    expect(await verifyDeedRegisterProof(claim.publicKey, MOCK_REGISTRY, pass, issuer, regProof)).toBe(true);
    expect(await verifyDeedRegisterProof(claim.publicKey, MOCK_REGISTRY, pass, recipient, regProof)).toBe(false);

    const claimSig = await signDeedClaim(claim.secret, MOCK_REGISTRY, pass, 3n, recipient);
    expect(await verifyDeedClaim(claim.publicKey, MOCK_REGISTRY, pass, 3n, recipient, claimSig)).toBe(true);
    expect(await verifyDeedClaim(claim.publicKey, MOCK_REGISTRY, pass, 4n, recipient, claimSig)).toBe(false);
  });
});
