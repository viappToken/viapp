"use client";

import { getAddress, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import {
  buildDeedLink,
  bytesToHex,
  computeParcelHash,
  DEPLOYMENTS,
  encryptDocument,
  newClaimKey,
  signDeedRegisterProof,
  STELLAR_NETWORKS,
  wrapDocKey,
} from "@viapptoken/stellar-sdk";
import Link from "next/link";
import { useState } from "react";
import { SiteNav } from "@/components/nav/SiteNav";
import { shortHex, txUrl } from "@/lib/proof";

export default function NewLandDeedPage() {
  const [wallet, setWallet] = useState<string | null>(null);
  const [parcelRef, setParcelRef] = useState("PLOT-42-LEKKI-PHASE-1");
  const [jurisdiction, setJurisdiction] = useState("NG-LA");
  const [areaSqm, setAreaSqm] = useState("650");
  const [sacToken, setSacToken] = useState("");
  const [grantKind, setGrantKind] = useState<"CertifiedCopy" | "TitleTransfer">("CertifiedCopy");
  const [note, setNote] = useState("Certified copy of land title deed");
  const [file, setFile] = useState<File | null>(null);

  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [result, setResult] = useState<{
    deedId: string;
    grantId: string;
    docHashHex: string;
    cid: string;
    registerTx: string;
    copyTx: string;
    shareLink: string;
  } | null>(null);

  const connectFreighter = async () => {
    setError(null);
    const conn = await isConnected();
    if (!conn.isConnected) {
      setError("Freighter wallet not detected. Install from freighter.app.");
      return;
    }
    const access = await requestAccess();
    const addr = access.address || (await getAddress()).address;
    if (addr && addr.startsWith("G")) setWallet(addr);
    else setError(access.error ?? "Could not read Stellar public key.");
  };

  const registerAndIssue = async () => {
    if (!wallet || !file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      // 1. Encrypt PDF locally in browser & compute SHA-256
      setStatus("1/5 Encrypting land document locally (AES-256-GCM + SHA-256)…");
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const encrypted = await encryptDocument(rawBytes);
      const parcelHash = await computeParcelHash(jurisdiction, parcelRef);

      // 2. Upload ciphertext-only blob to Pinata IPFS
      setStatus("2/5 Pinning encrypted ciphertext to Pinata IPFS…");
      const b64 = Buffer.from(encrypted.ciphertext).toString("base64");
      const upRes = await fetch("/api/documents/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ciphertextBase64: b64, filename: `${parcelRef.replace(/[^a-zA-Z0-9._-]/g, "_")}.enc` }),
      });
      const up = (await upRes.json()) as { ok?: boolean; cid?: string; error?: string };
      if (!upRes.ok || !up.ok || !up.cid) throw new Error(`IPFS upload failed: ${up.error ?? "unknown"}`);

      // 3. Prepare & sign register_deed in Freighter
      setStatus("3/5 Preparing Soroban register_deed transaction…");
      const prepRegRes = await fetch("/api/deeds/prepare-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: wallet,
          parcelHashHex: bytesToHex(parcelHash),
          docHashHex: encrypted.docHashHex,
          encryptedCid: up.cid,
          jurisdiction,
          parcelRef,
          areaSqm,
          sacToken: sacToken.trim() || null,
        }),
      });
      const prepReg = (await prepRegRes.json()) as { ok?: boolean; unsignedXdr?: string; networkPassphrase?: string; error?: string };
      if (!prepRegRes.ok || !prepReg.ok || !prepReg.unsignedXdr) {
        throw new Error(`Simulation failed: ${prepReg.error ?? "rpc_error"}`);
      }

      const signedReg = await signTransaction(prepReg.unsignedXdr, {
        networkPassphrase: prepReg.networkPassphrase ?? STELLAR_NETWORKS.testnet.passphrase,
        address: wallet,
      });
      if (signedReg.error || !signedReg.signedTxXdr) throw new Error(signedReg.error ?? "Freighter declined.");

      const subRegRes = await fetch("/api/deeds/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedXdr: signedReg.signedTxXdr }),
      });
      const subReg = (await subRegRes.json()) as { ok?: boolean; txHash?: string; returnValue?: string; error?: string };
      if (!subRegRes.ok || !subReg.ok || !subReg.returnValue || !subReg.txHash) {
        throw new Error(`register_deed failed: ${subReg.error ?? "chain_error"}`);
      }
      const deedId = subReg.returnValue;

      // 4. Issue Certified Copy / Title Transfer bearer link
      setStatus("4/5 Wrapping AES key & preparing Certified Copy bearer link…");
      const health = (await (await fetch("/api/health")).json()) as { landRegistryContractId?: string };
      const registryId = health.landRegistryContractId ?? DEPLOYMENTS.testnet.landRegistry;
      const passphrase = prepReg.networkPassphrase ?? STELLAR_NETWORKS.testnet.passphrase;

      const claim = newClaimKey();
      const sealedDocKey = await wrapDocKey(claim.secret, encrypted.docKey);
      const keyProofHex = await signDeedRegisterProof(claim.secret, registryId, passphrase, wallet);
      const sealedNoteHex = bytesToHex(new TextEncoder().encode(note));

      const prepCopyRes = await fetch("/api/deeds/prepare-copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issuer: wallet,
          deedId,
          grantKind,
          claimKeyPublic: claim.publicKey,
          expiryDays: 30,
          sealedDocKeyHex: bytesToHex(sealedDocKey),
          sealedNoteHex,
          keyProofHex,
        }),
      });
      const prepCopy = (await prepCopyRes.json()) as { ok?: boolean; unsignedXdr?: string; networkPassphrase?: string; error?: string };
      if (!prepCopyRes.ok || !prepCopy.ok || !prepCopy.unsignedXdr) {
        throw new Error(`issue_certified_copy simulation failed: ${prepCopy.error ?? "rpc_error"}`);
      }

      setStatus("5/5 Signing Certified Copy grant in Freighter…");
      const signedCopy = await signTransaction(prepCopy.unsignedXdr, {
        networkPassphrase: prepCopy.networkPassphrase ?? passphrase,
        address: wallet,
      });
      if (signedCopy.error || !signedCopy.signedTxXdr) throw new Error(signedCopy.error ?? "Freighter declined.");

      const subCopyRes = await fetch("/api/deeds/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedXdr: signedCopy.signedTxXdr }),
      });
      const subCopy = (await subCopyRes.json()) as { ok?: boolean; txHash?: string; returnValue?: string; error?: string };
      if (!subCopyRes.ok || !subCopy.ok || !subCopy.returnValue || !subCopy.txHash) {
        throw new Error(`issue_certified_copy failed: ${subCopy.error ?? "chain_error"}`);
      }

      const shareLink = buildDeedLink(window.location.origin, subCopy.returnValue, claim.secret);
      setResult({
        deedId,
        grantId: subCopy.returnValue,
        docHashHex: encrypted.docHashHex,
        cid: up.cid,
        registerTx: subReg.txHash,
        copyTx: subCopy.txHash,
        shareLink,
      });
      setStatus("Done — Certified Land Deed is live on Stellar Soroban!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed.");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    width: "100%",
    padding: "10px 12px",
    background: "#13110e",
    border: "1px solid #2e2820",
    borderRadius: 6,
    color: "#f5efe6",
    marginTop: 6,
  } as const;

  return (
    <div style={{ minHeight: "100vh", background: "#0b0a09", color: "#f5efe6" }}>
      <SiteNav page="send" />
      <main style={{ maxWidth: 740, margin: "0 auto", padding: "96px 24px 80px" }}>
        <Link href="/deeds" style={{ color: "#c9a86a", fontSize: 13, textDecoration: "none" }}>
          ← Back to Land Registry
        </Link>
        <h1 style={{ fontSize: 36, fontFamily: "Georgia, serif", marginTop: 12 }}>
          Register &amp; Send Certified Land Document
        </h1>
        <p style={{ color: "#b5aca0", marginBottom: 24 }}>
          Your PDF is encrypted 100% locally in your browser (AES-256-GCM). Only ciphertext goes to IPFS, and only the
          SHA-256 proof + wrapped key goes on Stellar Soroban.
        </p>

        <div style={{ marginBottom: 20 }}>
          {wallet ? (
            <p style={{ color: "#6ee7b7", fontSize: 14 }}>Connected Freighter: {shortHex(wallet)}</p>
          ) : (
            <button
              type="button"
              onClick={() => void connectFreighter()}
              style={{
                padding: "10px 18px",
                background: "#c9a86a",
                color: "#0b0a09",
                fontWeight: 600,
                borderRadius: 6,
                border: "none",
                cursor: "pointer",
              }}
            >
              Connect Freighter Wallet
            </button>
          )}
        </div>

        <div style={{ display: "grid", gap: 16, border: "1px solid #2a241d", padding: 24, borderRadius: 10 }}>
          <label>
            <span style={{ fontSize: 13, color: "#b5aca0" }}>Parcel / Title Reference</span>
            <input style={inputStyle} value={parcelRef} onChange={(e) => setParcelRef(e.target.value)} />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label>
              <span style={{ fontSize: 13, color: "#b5aca0" }}>Jurisdiction (ISO)</span>
              <input style={inputStyle} value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} />
            </label>
            <label>
              <span style={{ fontSize: 13, color: "#b5aca0" }}>Area (m²)</span>
              <input style={inputStyle} type="number" value={areaSqm} onChange={(e) => setAreaSqm(e.target.value)} />
            </label>
          </div>
          <label>
            <span style={{ fontSize: 13, color: "#b5aca0" }}>Optional Fractional Real Estate SAC Contract (C...)</span>
            <input
              style={inputStyle}
              placeholder="Leave blank for whole-title certificate only"
              value={sacToken}
              onChange={(e) => setSacToken(e.target.value)}
            />
          </label>
          <label>
            <span style={{ fontSize: 13, color: "#b5aca0" }}>Grant Type</span>
            <select
              style={inputStyle}
              value={grantKind}
              onChange={(e) => setGrantKind(e.target.value as "CertifiedCopy" | "TitleTransfer")}
            >
              <option value="CertifiedCopy">Certified Copy (retains current owner)</option>
              <option value="TitleTransfer">Title Transfer (transfers on-chain ownership on claim)</option>
            </select>
          </label>
          <label>
            <span style={{ fontSize: 13, color: "#b5aca0" }}>Note</span>
            <input style={inputStyle} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label>
            <span style={{ fontSize: 13, color: "#b5aca0" }}>Land Title Certificate File (PDF / PNG, encrypted locally)</span>
            <input
              style={inputStyle}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <button
            type="button"
            disabled={!wallet || !file || busy}
            onClick={() => void registerAndIssue()}
            style={{
              padding: "12px 20px",
              background: !wallet || !file || busy ? "#3a3228" : "#c9a86a",
              color: "#0b0a09",
              fontWeight: 700,
              borderRadius: 6,
              border: "none",
              cursor: !wallet || !file || busy ? "not-allowed" : "pointer",
            }}
          >
            {busy ? "Processing on Stellar…" : "Encrypt, Anchor on Soroban & Generate Link"}
          </button>

          {status && <p style={{ color: "#c9a86a", fontSize: 13 }}>{status}</p>}
          {error && <p style={{ color: "#e57373", fontSize: 13 }}>{error}</p>}
        </div>

        {result && (
          <div style={{ marginTop: 24, border: "1px solid #2b4c3b", background: "#0e1d16", padding: 20, borderRadius: 10 }}>
            <h2 style={{ margin: "0 0 10px", color: "#6ee7b7" }}>Certified Land Deed Link Ready</h2>
            <p style={{ fontSize: 13 }}>
              Deed #{result.deedId} · Grant #{result.grantId} ·{" "}
              <a href={txUrl(result.registerTx)} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a86a" }}>
                Register Tx
              </a>{" "}
              ·{" "}
              <a href={txUrl(result.copyTx)} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a86a" }}>
                Grant Tx
              </a>
            </p>
            <p style={{ fontSize: 12, fontFamily: "monospace", wordBreak: "break-all", color: "#b5aca0" }}>
              SHA-256: {result.docHashHex}
              <br />
              IPFS CID: {result.cid}
            </p>
            <input
              readOnly
              value={result.shareLink}
              style={{ ...inputStyle, fontFamily: "monospace", fontSize: 12 }}
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
        )}
      </main>
    </div>
  );
}
