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
  const [latitude, setLatitude] = useState("6.4474");
  const [longitude, setLongitude] = useState("3.4723");
  const [grantKind, setGrantKind] = useState<"CertifiedCopy" | "TitleTransfer">("CertifiedCopy");
  const [note, setNote] = useState("Certified GPS-anchored land title deed");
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
    gps: string;
  } | null>(null);

  const parsedLat = Number(latitude);
  const parsedLng = Number(longitude);
  const gpsValid =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const useBrowserGps = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError("Browser geolocation is unavailable on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
      },
      () => setError("Location access denied — enter Latitude and Longitude manually."),
    );
  };

  const connectFreighter = async () => {
    setError(null);
    const conn = await isConnected();
    if (!conn.isConnected) {
      setError("Freighter wallet not detected. Install from freighter.app and select Stellar Testnet.");
      return;
    }
    const access = await requestAccess();
    const addr = access.address || (await getAddress()).address;
    if (addr && addr.startsWith("G")) setWallet(addr);
    else setError(access.error ?? "Could not read Stellar public key.");
  };

  const registerAndIssue = async () => {
    if (!wallet || !file || !gpsValid) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const gpsTag = `${parsedLat.toFixed(5)}, ${parsedLng.toFixed(5)}`;
      const anchoredJurisdiction = `${jurisdiction.trim()} | GPS: ${gpsTag}`;

      setStatus("1/5 Encrypting land document locally (AES-256-GCM + SHA-256)...");
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const encrypted = await encryptDocument(rawBytes);
      const parcelHash = await computeParcelHash(anchoredJurisdiction, parcelRef);

      setStatus("2/5 Pinning encrypted ciphertext to Pinata IPFS...");
      const b64 = Buffer.from(encrypted.ciphertext).toString("base64");
      const upRes = await fetch("/api/documents/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ciphertextBase64: b64, filename: `${parcelRef.replace(/[^a-zA-Z0-9._-]/g, "_")}.enc` }),
      });
      const up = (await upRes.json()) as { ok?: boolean; cid?: string; error?: string };
      if (!upRes.ok || !up.ok || !up.cid) throw new Error(`IPFS upload failed: ${up.error ?? "unknown"}`);

      setStatus("3/5 Preparing Soroban register_deed with GPS coordinates...");
      const prepRegRes = await fetch("/api/deeds/prepare-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: wallet,
          parcelHashHex: bytesToHex(parcelHash),
          docHashHex: encrypted.docHashHex,
          encryptedCid: up.cid,
          jurisdiction: anchoredJurisdiction,
          parcelRef,
          areaSqm,
          sacToken: null,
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

      setStatus("4/5 Wrapping AES key & issuing Certified Copy link...");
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
      const prepCopy = (await prepCopyRes.json()) as { ok?: boolean; unsignedXdr?: string; error?: string };
      if (!prepCopyRes.ok || !prepCopy.ok || !prepCopy.unsignedXdr) {
        throw new Error(`Certified copy simulation failed: ${prepCopy.error ?? "rpc_error"}`);
      }

      const signedCopy = await signTransaction(prepCopy.unsignedXdr, {
        networkPassphrase: passphrase,
        address: wallet,
      });
      if (signedCopy.error || !signedCopy.signedTxXdr) throw new Error(signedCopy.error ?? "Freighter declined.");

      setStatus("5/5 Finalizing Certified Copy on Soroban...");
      const subCopyRes = await fetch("/api/deeds/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedXdr: signedCopy.signedTxXdr }),
      });
      const subCopy = (await subCopyRes.json()) as { ok?: boolean; txHash?: string; returnValue?: string; error?: string };
      if (!subCopyRes.ok || !subCopy.ok || !subCopy.returnValue || !subCopy.txHash) {
        throw new Error(`issue_certified_copy failed: ${subCopy.error ?? "chain_error"}`);
      }

      const shareLink = buildDeedLink(window.location.origin, BigInt(subCopy.returnValue), claim.secret);
      setResult({
        deedId,
        grantId: subCopy.returnValue,
        docHashHex: encrypted.docHashHex,
        cid: up.cid,
        registerTx: subReg.txHash,
        copyTx: subCopy.txHash,
        shareLink,
        gps: gpsTag,
      });
      setStatus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    width: "100%",
    height: 40,
    padding: "8px 12px",
    borderRadius: 8,
    border: "1px solid rgba(255,255,255,0.12)",
    background: "#0b0b0d",
    color: "#f4f4f5",
    fontSize: 14,
    marginTop: 6,
  } as const;

  const labelStyle = {
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.08em",
    color: "#9ca3af",
    display: "block",
  } as const;

  return (
    <div style={{ minHeight: "100vh", background: "#0b0b0d", color: "#f4f4f5" }}>
      <SiteNav page="home" />
      <main style={{ maxWidth: 680, margin: "0 auto", padding: "36px 20px 80px" }}>
        <Link href="/deeds" style={{ fontSize: 13, color: "#9ca3af", textDecoration: "none" }}>
          ← Back to Real Estate Registry
        </Link>
        <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", letterSpacing: "0.16em", color: "#c9a45c", margin: "16px 0 6px" }}>
          STELLAR RWA · GPS LAND REGISTRATION
        </p>
        <h1 style={{ fontSize: 32, fontFamily: "Georgia, serif", margin: "0 0 8px" }}>
          Register Digitalized Land Deed
        </h1>
        <p style={{ color: "#9ca3af", fontSize: 14, margin: "0 0 24px", lineHeight: 1.55 }}>
          Encrypt your land title PDF locally, anchor its SHA-256 fingerprint and{" "}
          <strong style={{ color: "#f4f4f5" }}>GPS Latitude &amp; Longitude</strong> directly on Soroban{" "}
          <code>LandDeedVault</code>, and generate a verifiable bearer link.
        </p>

        <div
          style={{
            border: "1px solid rgba(255,255,255,0.09)",
            background: "#121215",
            borderRadius: 14,
            padding: 22,
            display: "grid",
            gap: 16,
          }}
        >
          {wallet ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, padding: "10px 12px", background: "#18181c", borderRadius: 8 }}>
              <span>
                Connected: <code style={{ color: "#c9a45c" }}>{shortHex(wallet)}</code>
              </span>
              <button
                type="button"
                onClick={() => setWallet(null)}
                style={{ background: "none", border: "none", color: "#9ca3af", cursor: "pointer", fontSize: 12 }}
              >
                Disconnect
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void connectFreighter()}
              style={{
                height: 42,
                borderRadius: 8,
                border: "1px solid rgba(201,164,92,0.5)",
                background: "rgba(201,164,92,0.1)",
                color: "#e6d3ab",
                fontWeight: 600,
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              Connect Freighter Wallet (Stellar Testnet)
            </button>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label>
              <span style={labelStyle}>PARCEL / TITLE REFERENCE</span>
              <input value={parcelRef} onChange={(e) => setParcelRef(e.target.value)} style={inputStyle} />
            </label>
            <label>
              <span style={labelStyle}>JURISDICTION CODE</span>
              <input value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} style={inputStyle} />
            </label>
          </div>

          {/* GPS Location Coordinates */}
          <div style={{ padding: 14, borderRadius: 10, background: "#0b0b0d", border: "1px solid rgba(201,164,92,0.25)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: "#c9a45c" }}>
                GPS LOCATION (LATITUDE &amp; LONGITUDE)
              </span>
              <button
                type="button"
                onClick={useBrowserGps}
                style={{
                  padding: "4px 10px",
                  borderRadius: 6,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "#141418",
                  color: "#f4f4f5",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Use Current GPS
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label>
                <span style={labelStyle}>LATITUDE (-90 to 90)</span>
                <input value={latitude} onChange={(e) => setLatitude(e.target.value)} style={inputStyle} />
              </label>
              <label>
                <span style={labelStyle}>LONGITUDE (-180 to 180)</span>
                <input value={longitude} onChange={(e) => setLongitude(e.target.value)} style={inputStyle} />
              </label>
            </div>
            {gpsValid ? (
              <p style={{ margin: "8px 0 0", fontSize: 12, color: "#8cc5b7" }}>
                ✓ Valid GPS pin ({parsedLat.toFixed(5)}°, {parsedLng.toFixed(5)}°) ·{" "}
                <a
                  href={`https://www.openstreetmap.org/?mlat=${parsedLat}&mlon=${parsedLng}#map=16/${parsedLat}/${parsedLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#c9a45c", textDecoration: "underline" }}
                >
                  Preview on OpenStreetMap
                </a>
              </p>
            ) : (
              <p style={{ margin: "8px 0 0", fontSize: 12, color: "#d46a6a" }}>
                Enter valid decimal GPS latitude and longitude.
              </p>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label>
              <span style={labelStyle}>LAND AREA (SQM)</span>
              <input value={areaSqm} onChange={(e) => setAreaSqm(e.target.value)} style={inputStyle} />
            </label>
            <label>
              <span style={labelStyle}>GRANT TYPE</span>
              <select
                value={grantKind}
                onChange={(e) => setGrantKind(e.target.value as "CertifiedCopy" | "TitleTransfer")}
                style={inputStyle}
              >
                <option value="CertifiedCopy">Certified Copy</option>
                <option value="TitleTransfer">Title Transfer</option>
              </select>
            </label>
          </div>

          <label>
            <span style={labelStyle}>LAND TITLE DOCUMENT (PDF / PNG — ENCRYPTED LOCALLY)</span>
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              style={{ marginTop: 8, display: "block", fontSize: 13 }}
            />
          </label>

          <label>
            <span style={labelStyle}>CERTIFICATION NOTE</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle} />
          </label>

          {status ? <p style={{ margin: 0, fontSize: 13, color: "#c9a45c" }}>{status}</p> : null}
          {error ? <p style={{ margin: 0, fontSize: 13, color: "#d46a6a" }}>{error}</p> : null}

          <button
            type="button"
            disabled={busy || !wallet || !file || !gpsValid}
            onClick={() => void registerAndIssue()}
            style={{
              height: 44,
              borderRadius: 8,
              border: "none",
              background: !busy && wallet && file && gpsValid ? "#c9a45c" : "#232328",
              color: !busy && wallet && file && gpsValid ? "#111113" : "#71717a",
              fontWeight: 700,
              fontSize: 14,
              cursor: !busy && wallet && file && gpsValid ? "pointer" : "not-allowed",
            }}
          >
            {busy ? "Anchoring Deed on Stellar..." : "Encrypt, Anchor GPS & Register Deed"}
          </button>

          {result ? (
            <div style={{ padding: 16, borderRadius: 10, background: "#0e1d16", border: "1px solid #2b4c3b", display: "grid", gap: 8 }}>
              <strong style={{ color: "#8cc5b7" }}>
                ✓ Deed #{result.deedId} Registered On-Chain (GPS: {result.gps})
              </strong>
              <p style={{ margin: 0, fontSize: 12, fontFamily: "var(--font-mono)", wordBreak: "break-all" }}>
                IPFS CID: {result.cid}
              </p>
              <p style={{ margin: 0, fontSize: 12, fontFamily: "var(--font-mono)", wordBreak: "break-all" }}>
                Bearer Claim Link: <a href={result.shareLink} style={{ color: "#c9a45c" }}>{result.shareLink}</a>
              </p>
              <div style={{ display: "flex", gap: 14, fontSize: 12 }}>
                <a href={txUrl(result.registerTx)} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a45c" }}>
                  Register TX
                </a>
                <a href={txUrl(result.copyTx)} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a45c" }}>
                  Certified Copy TX
                </a>
                <Link href={`/verify?deedId=${result.deedId}`} style={{ color: "#f4f4f5" }}>
                  Verify Deed
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
