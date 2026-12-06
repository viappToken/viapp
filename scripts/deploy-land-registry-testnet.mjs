#!/usr/bin/env node
/**
 * End-to-End Stellar Testnet Deployment & Pinata IPFS Proof for ViApp LandDeedVault (Soroban v27).
 * Executes: Friendbot funding -> WASM upload -> __constructor deploy -> set_notary ->
 * AES-256-GCM PDF encryption -> Pinata IPFS pin -> register_deed -> attest_deed ->
 * issue_certified_copy -> gasless claim_certified_copy -> local decrypt & SHA-256 verification.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Keypair, rpc, scValToNative, Transaction, TransactionBuilder, Contract, Address, nativeToScVal, StrKey } from "@stellar/stellar-sdk";
import {
  bytesToHex,
  computeParcelHash,
  decryptAndVerifyDocument,
  encryptDocument,
  hexToBytes,
  LandRegistryClient,
  newClaimKey,
  signDeedClaim,
  signDeedRegisterProof,
  STELLAR_NETWORKS,
  unwrapDocKey,
  wrapDocKey,
} from "../packages/stellar-sdk/dist/index.js";

const ROOT = process.cwd();
const WASM_PATH = path.join(ROOT, "packages/contracts/land-registry/viapp_land_registry.wasm");
const TESTNET_JSON = path.join(ROOT, ".deployments/testnet.json");
const ENV_LOCAL = path.join(ROOT, "packages/web/.env.local");

function loadPinataJwt() {
  if (process.env.PINATA_JWT) return process.env.PINATA_JWT;
  if (fs.existsSync(ENV_LOCAL)) {
    const raw = fs.readFileSync(ENV_LOCAL, "utf8");
    const m = raw.match(/^PINATA_JWT=(.+)$/m);
    if (m) return m[1].trim();
  }
  throw new Error("PINATA_JWT not found in env or packages/web/.env.local");
}

async function fundTestnet(pubKey) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(pubKey)}`);
  if (!res.ok) throw new Error(`Friendbot failed for ${pubKey}: ${res.status}`);
}

async function pinCiphertext(jwt, ciphertext) {
  const form = new FormData();
  form.append("file", new Blob([ciphertext], { type: "application/octet-stream" }), "viapp-demo-land-deed.enc");
  form.append("network", "public");
  const res = await fetch("https://uploads.pinata.cloud/v3/files", {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Pinata upload failed: ${res.status}`);
  const body = await res.json();
  return body.data?.cid ?? body.IpfsHash;
}

async function signAndSend(xdrStr, kp, server) {
  const tx = new Transaction(xdrStr, STELLAR_NETWORKS.testnet.passphrase);
  tx.sign(kp);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(`RPC sendTransaction ERROR: ${JSON.stringify(sent)}`);
  const poll = await server.pollTransaction(sent.hash, { attempts: 35 });
  if (poll.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`Tx ${sent.hash} failed: ${poll.status}`);
  }
  return { txHash: sent.hash, returnValue: poll.returnValue ? scValToNative(poll.returnValue) : undefined };
}

async function main() {
  if (!fs.existsSync(WASM_PATH)) throw new Error(`Missing WASM at ${WASM_PATH}`);
  const pinataJwt = loadPinataJwt();
  const server = new rpc.Server(STELLAR_NETWORKS.testnet.rpcUrl);

  const admin = Keypair.random();
  const relayer = Keypair.random();
  const notary = Keypair.random();
  const owner = Keypair.random();
  const recipient = Keypair.random();

  console.log("1. Funding 5 Stellar Testnet accounts via Friendbot...");
  await Promise.all([
    fundTestnet(admin.publicKey()),
    fundTestnet(relayer.publicKey()),
    fundTestnet(notary.publicKey()),
    fundTestnet(owner.publicKey()),
    fundTestnet(recipient.publicKey()),
  ]);

  console.log("2. Uploading viapp_land_registry.wasm to Stellar Testnet...");
  const wasmHash = execFileSync(
    "stellar",
    ["contract", "upload", "--wasm", WASM_PATH, "--source-account", admin.secret(), "--network", "testnet"],
    { encoding: "utf8" },
  ).trim();
  console.log("   WASM Hash:", wasmHash);

  console.log("3. Deploying LandDeedVault with atomic CAP-0058 __constructor...");
  const contractId = execFileSync(
    "stellar",
    [
      "contract",
      "deploy",
      "--wasm-hash",
      wasmHash,
      "--source-account",
      admin.secret(),
      "--network",
      "testnet",
      "--",
      "--admin",
      admin.publicKey(),
      "--relayer",
      relayer.publicKey(),
    ],
    { encoding: "utf8" },
  ).trim();
  console.log("   LandDeedVault Contract ID:", contractId);

  const client = new LandRegistryClient({
    contractId,
    rpcUrl: STELLAR_NETWORKS.testnet.rpcUrl,
    networkPassphrase: STELLAR_NETWORKS.testnet.passphrase,
  });

  // 4. Admin whitelists Notary
  console.log("4. Registering accredited notary on-chain...");
  const adminAcct = await server.getAccount(admin.publicKey());
  const contract = new Contract(contractId);
  const setNotaryRaw = new TransactionBuilder(adminAcct, {
    fee: "100000",
    networkPassphrase: STELLAR_NETWORKS.testnet.passphrase,
  })
    .addOperation(
      contract.call(
        "set_notary",
        nativeToScVal(new Address(notary.publicKey()), { type: "address" }),
        nativeToScVal(true, { type: "bool" }),
        nativeToScVal("NG-LA", { type: "string" }),
        nativeToScVal("LAGOS-LAND-REG-2026", { type: "string" }),
      ),
    )
    .setTimeout(300)
    .build();
  const setNotaryPrep = await server.prepareTransaction(setNotaryRaw);
  const setNotaryRes = await signAndSend(setNotaryPrep.toXDR(), admin, server);
  console.log("   set_notary tx:", setNotaryRes.txHash);

  // 5. Encrypt sample Land Title PDF locally & pin ciphertext to Pinata IPFS
  console.log("5. Encrypting sample Land Title PDF (AES-256-GCM) & pinning to Pinata IPFS...");
  const samplePdf = new TextEncoder().encode(
    "%PDF-1.4\n% ViApp Certified Land Title Deed\nParcel: PLOT-42-LEKKI-PHASE-1\nJurisdiction: NG-LA\nArea: 650 sqm\nIssued on Stellar Soroban v27\n%%EOF\n",
  );
  const encrypted = await encryptDocument(samplePdf);
  const cid = await pinCiphertext(pinataJwt, encrypted.ciphertext);
  console.log("   Pinata IPFS CID:", cid, "SHA-256:", encrypted.docHashHex);

  // 6. Owner registers land deed on Soroban
  console.log("6. Registering land deed on Soroban...");
  const parcelHash = await computeParcelHash("NG-LA", "PLOT-42-LEKKI-PHASE-1");
  const regXdr = await client.prepareRegisterDeed({
    owner: owner.publicKey(),
    parcelHashHex: bytesToHex(parcelHash),
    docHashHex: encrypted.docHashHex,
    encryptedCid: cid,
    jurisdiction: "NG-LA",
    parcelRef: "PLOT-42-LEKKI-PHASE-1",
    areaSqm: 650n,
    sacToken: null,
  });
  const regRes = await signAndSend(regXdr, owner, server);
  const deedId = BigInt(regRes.returnValue);
  console.log("   register_deed tx:", regRes.txHash, "deedId:", deedId.toString());

  // 7. Notary attests the deed
  console.log("7. Notary attesting deed #1...");
  const attestXdr = await client.prepareAttestDeed(notary.publicKey(), deedId);
  const attestRes = await signAndSend(attestXdr, notary, server);
  console.log("   attest_deed tx:", attestRes.txHash);

  // 8. Owner issues Certified Copy bearer link
  console.log("8. Issuing Certified Copy bearer link on Soroban...");
  const claim = newClaimKey();
  const sealedDocKey = await wrapDocKey(claim.secret, encrypted.docKey);
  const keyProofHex = await signDeedRegisterProof(
    claim.secret,
    contractId,
    STELLAR_NETWORKS.testnet.passphrase,
    owner.publicKey(),
  );
  const expirySec = BigInt(Math.floor(Date.now() / 1000) + 30 * 86400);
  const copyXdr = await client.prepareIssueCertifiedCopy({
    issuer: owner.publicKey(),
    deedId,
    grantKind: "CertifiedCopy",
    claimKeyPublic: claim.publicKey,
    expirySec,
    sealedDocKeyHex: bytesToHex(sealedDocKey),
    sealedNoteHex: bytesToHex(new TextEncoder().encode("Certified land title copy for buyer verification")),
    keyProofHex,
  });
  const copyRes = await signAndSend(copyXdr, owner, server);
  const grantId = BigInt(copyRes.returnValue);
  console.log("   issue_certified_copy tx:", copyRes.txHash, "grantId:", grantId.toString());

  // 9. Relayer executes gasless claim_certified_copy for recipient
  console.log("9. Executing gasless claim_certified_copy via Relayer...");
  const claimSigHex = await signDeedClaim(
    claim.secret,
    contractId,
    STELLAR_NETWORKS.testnet.passphrase,
    grantId,
    recipient.publicKey(),
  );
  const relayerAcct = await server.getAccount(relayer.publicKey());
  const claimRaw = new TransactionBuilder(relayerAcct, {
    fee: "100000",
    networkPassphrase: STELLAR_NETWORKS.testnet.passphrase,
  })
    .addOperation(
      contract.call(
        "claim_certified_copy",
        nativeToScVal(grantId, { type: "u64" }),
        nativeToScVal(new Address(recipient.publicKey()), { type: "address" }),
        nativeToScVal(Buffer.from(hexToBytes(claimSigHex)), { type: "bytes" }),
      ),
    )
    .setTimeout(300)
    .build();
  const claimPrep = await server.prepareTransaction(claimRaw);
  const claimRes = await signAndSend(claimPrep.toXDR(), relayer, server);
  console.log("   claim_certified_copy tx:", claimRes.txHash);

  // 10. Recipient fetches ciphertext from Pinata, unwraps key, decrypts & verifies against Soroban
  console.log("10. Fetching ciphertext from Pinata & verifying SHA-256 against Soroban...");
  const onChainDeed = await client.getDeed(deedId);
  const onChainGrant = await client.getGrant(grantId);
  const unwrappedKey = await unwrapDocKey(claim.secret, hexToBytes(onChainGrant.sealedDocKeyHex));
  const gwRes = await fetch(`https://gateway.pinata.cloud/ipfs/${onChainDeed.encryptedCid}`);
  if (!gwRes.ok) throw new Error(`Pinata gateway fetch failed: ${gwRes.status}`);
  const fetchedCiphertext = new Uint8Array(await gwRes.arrayBuffer());
  const decrypted = await decryptAndVerifyDocument(fetchedCiphertext, unwrappedKey, onChainDeed.docHashHex);
  const onChainVerify = await client.verifyDocumentHash(deedId, decrypted.actualHashHex);
  if (!decrypted.verified || !onChainVerify?.matches) {
    throw new Error("End-to-end cryptographic verification FAILED!");
  }
  console.log("   E2E CRYPTOGRAPHIC VERIFICATION PASSED! Status:", onChainVerify.status);

  // Persist to .deployments/testnet.json
  const manifest = JSON.parse(fs.readFileSync(TESTNET_JSON, "utf8"));
  manifest.contracts.landRegistry = contractId;
  manifest.landRegistry = {
    contractId,
    wasmHash,
    deployedAt: new Date().toISOString(),
    accounts: {
      admin: admin.publicKey(),
      relayer: relayer.publicKey(),
      notary: notary.publicKey(),
      owner: owner.publicKey(),
      recipient: recipient.publicKey(),
    },
    transactions: {
      setNotary: setNotaryRes.txHash,
      registerDeed1: regRes.txHash,
      attestDeed1: attestRes.txHash,
      issueCertifiedCopy1: copyRes.txHash,
      claimCertifiedCopy1: claimRes.txHash,
    },
    sampleDeed: {
      deedId: deedId.toString(),
      grantId: grantId.toString(),
      parcelRef: "PLOT-42-LEKKI-PHASE-1",
      jurisdiction: "NG-LA",
      docHashHex: encrypted.docHashHex,
      encryptedCid: cid,
    },
  };
  fs.writeFileSync(TESTNET_JSON, JSON.stringify(manifest, null, 2) + "\n");
  console.log("\nUpdated .deployments/testnet.json successfully!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
