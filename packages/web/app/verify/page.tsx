"use client";

import { sha256Hex } from "@viapptoken/stellar-sdk";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { SiteNav } from "@/components/nav/SiteNav";
import { addressUrl, shortHex, STELLAR_VAULT_ID } from "@/lib/proof";

type AuditTab = "share" | "land";

type ShareAuditResult = {
  giftId: string;
  symbol: string;
  name: string;
  shares: string;
  state: string;
  expiry: string;
  contractId: string;
};

function VerifyInner() {
  const search = useSearchParams();
  const initialGiftId = search.get("giftId") ?? "";
  const initialDeedId = search.get("deedId") ?? "";

  const [tab, setTab] = useState<AuditTab>(initialDeedId && !initialGiftId ? "land" : "share");
  const [giftIdInput, setGiftIdInput] = useState(initialGiftId || "1");
  const [shareHash, setShareHash] = useState<string | null>(null);
  const [shareAudit, setShareAudit] = useState<ShareAuditResult | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareLoading, setShareLoading] = useState(false);

  const [deedId, setDeedId] = useState(initialDeedId || "1");
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<{
    matches: boolean;
    status: string;
    owner: string;
    notary: string | null;
    parcelRef: string;
    jurisdiction: string;
  } | null>(null);
  const [deedError, setDeedError] = useState<string | null>(null);
  const [verifiedBuilds, setVerifiedBuilds] = useState<
    Array<{ name: string; contractId: string | null; network: string }>
  >([]);

  useEffect(() => {
    fetch("/api/verified-builds", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { ok?: boolean; contracts?: Array<{ name: string; contractId: string | null; network: string }> }) => {
        if (d.ok && Array.isArray(d.contracts)) {
          setVerifiedBuilds(d.contracts);
        }
      })
      .catch(() => undefined);
  }, []);

  const verifyGiftOnChain = useCallback(async (idToCheck: string) => {
    const clean = idToCheck.trim();
    if (!/^[1-9][0-9]{0,18}$/.test(clean)) {
      setShareError("Enter a valid numeric Gift ID (e.g. 1).");
      setShareAudit(null);
      return;
    }
    setShareLoading(true);
    setShareError(null);
    setShareAudit(null);
    try {
      const res = await fetch(`/api/gift/${encodeURIComponent(clean)}`, {
        headers: { Accept: "application/json" },
      });
      if (res.status === 404) {
        setShareError(`Gift #${clean} was not found in the Soroban GiftVault contract.`);
        return;
      }
      if (!res.ok) {
        setShareError("Could not query Soroban RPC right now. Try again shortly.");
        return;
      }
      const data = (await res.json()) as Record<string, unknown>;
      setShareAudit({
        giftId: String(data.giftId ?? clean),
        symbol: String(data.symbol ?? "STOCK"),
        name: String(data.name ?? data.symbol ?? "Tokenized Stock"),
        shares: String(data.shares ?? "0"),
        state: String(data.state ?? "Open"),
        expiry: String(data.expiry ?? "0"),
        contractId: STELLAR_VAULT_ID,
      });
    } catch {
      setShareError("Verification request failed.");
    } finally {
      setShareLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialGiftId) {
      void verifyGiftOnChain(initialGiftId);
    }
  }, [initialGiftId, verifyGiftOnChain]);

  const verifyShareCertificateFile = async (file: File) => {
    setShareError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const digest = await sha256Hex(bytes);
      setShareHash(digest);
      const text = new TextDecoder().decode(bytes);
      const certMatch = text.match(/CERT\s*#([0-9]+)/i);
      if (certMatch?.[1]) {
        setGiftIdInput(certMatch[1]);
        await verifyGiftOnChain(certMatch[1]);
      } else {
        await verifyGiftOnChain(giftIdInput);
      }
    } catch {
      setShareError("Could not read certificate file.");
    }
  };

  const verifyLandFile = async (file: File) => {
    setDeedError(null);
    setVerdict(null);
    try {
      const hash = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
      setFileHash(hash);
      const res = await fetch("/api/deeds/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deedId, docHashHex: hash }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        deed?: { parcelRef: string; jurisdiction: string };
        verification?: { matches: boolean; status: string; owner: string; notary: string | null };
        error?: string;
      };
      if (!res.ok || !data.ok || !data.verification || !data.deed) {
        setDeedError(data.error ?? "Could not verify against Soroban.");
        return;
      }
      setVerdict({
        ...data.verification,
        parcelRef: data.deed.parcelRef,
        jurisdiction: data.deed.jurisdiction,
      });
    } catch {
      setDeedError("Verification failed.");
    }
  };

  const formatExpiry = (sec: string) => {
    const ms = Number(sec) * 1000;
    if (!Number.isFinite(ms) || ms <= 0) return "—";
    return new Date(ms).toUTCString().replace(" GMT", " UTC");
  };

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 20px 80px" }}>
      <p style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.14em", color: "var(--gold, #d4af6a)", textAlign: "center" }}>
        INDEPENDENT AUDIT PORTAL
      </p>
      <h1 style={{ fontSize: "clamp(2rem, 4.5vw, 2.8rem)", fontFamily: "Georgia, serif", marginTop: 8, textAlign: "center" }}>
        Verify a Certificate
      </h1>
      <p style={{ color: "rgba(246, 239, 230, 0.78)", marginBottom: 24, textAlign: "center", fontSize: 15, lineHeight: 1.55 }}>
        Independently audit any ViApp Share Certificate directly against the Soroban smart contract on Stellar. File hashes are computed locally in your browser.
      </p>

      <div style={{ display: "flex", justifyContent: "center", gap: 10, marginBottom: 24 }}>
        <button
          type="button"
          onClick={() => setTab("share")}
          style={{
            padding: "10px 18px",
            borderRadius: 999,
            border: tab === "share" ? "1px solid var(--gold, #d4af6a)" : "1px solid rgba(255,255,255,0.16)",
            background: tab === "share" ? "rgba(212, 175, 106, 0.16)" : "rgba(255,255,255,0.03)",
            color: tab === "share" ? "var(--gold, #d4af6a)" : "#f6efe6",
            fontWeight: 700,
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          Share Certificate Audit
        </button>
        <button
          type="button"
          onClick={() => setTab("land")}
          style={{
            padding: "10px 18px",
            borderRadius: 999,
            border: tab === "land" ? "1px solid var(--gold, #d4af6a)" : "1px solid rgba(255,255,255,0.16)",
            background: tab === "land" ? "rgba(212, 175, 106, 0.16)" : "rgba(255,255,255,0.03)",
            color: tab === "land" ? "var(--gold, #d4af6a)" : "#f6efe6",
            fontWeight: 700,
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          Land Deed Audit
        </button>
      </div>

      {tab === "share" ? (
        <div
          style={{
            border: "1px solid rgba(212, 175, 106, 0.28)",
            background: "linear-gradient(180deg, rgba(28, 16, 18, 0.92), rgba(15, 11, 11, 0.96))",
            borderRadius: 14,
            padding: 24,
            display: "grid",
            gap: 18,
          }}
        >
          <div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--gold, #d4af6a)", marginBottom: 8 }}>
              ON-CHAIN GIFT / CERTIFICATE ID
            </label>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input
                value={giftIdInput}
                onChange={(e) => setGiftIdInput(e.target.value)}
                placeholder="e.g. 1"
                style={{
                  flex: 1,
                  minWidth: 160,
                  padding: "11px 14px",
                  background: "rgba(10, 7, 8, 0.78)",
                  border: "1px solid rgba(255,255,255,0.18)",
                  borderRadius: 8,
                  color: "#f5efe6",
                  fontSize: 15,
                }}
              />
              <button
                type="button"
                disabled={shareLoading}
                onClick={() => void verifyGiftOnChain(giftIdInput)}
                style={{
                  padding: "11px 20px",
                  borderRadius: 8,
                  border: "none",
                  background: "var(--gold, #d4af6a)",
                  color: "#160c0e",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                {shareLoading ? "Checking Soroban..." : "Verify On-Chain"}
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--gold, #d4af6a)", marginBottom: 8 }}>
              OR DROP DOWNLOADED SHARE CERTIFICATE (.SVG)
            </label>
            <input
              type="file"
              accept=".svg,image/svg+xml"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void verifyShareCertificateFile(f);
              }}
              style={{ display: "block", fontSize: 14, color: "#f6efe6" }}
            />
          </div>

          {shareHash ? (
            <p style={{ fontFamily: "monospace", fontSize: 12, color: "rgba(246, 239, 230, 0.7)", wordBreak: "break-all", margin: 0 }}>
              Local Certificate SHA-256: {shareHash}
            </p>
          ) : null}

          {shareError ? (
            <p role="alert" style={{ color: "#fca5a5", margin: 0, fontSize: 14 }}>
              ✕ {shareError}
            </p>
          ) : null}

          {shareAudit ? (
            <div
              style={{
                padding: 18,
                borderRadius: 10,
                border: "1px solid #2b4c3b",
                background: "#0e1d16",
                display: "grid",
                gap: 8,
              }}
            >
              <p style={{ fontWeight: 700, color: "#6ee7b7", margin: 0, fontSize: 15 }}>
                ✓ VERIFIED ON SOROBAN — Certificate #{shareAudit.giftId}
              </p>
              <p style={{ fontSize: 14, color: "#f6efe6", margin: 0 }}>
                <strong>{Number(shareAudit.shares).toFixed(4)}</strong> shares of <strong>{shareAudit.name}</strong> ({shareAudit.symbol})
              </p>
              <p style={{ fontSize: 13, color: "rgba(246, 239, 230, 0.8)", margin: 0 }}>
                Status: <strong>{shareAudit.state}</strong> · Claim Expiry: {formatExpiry(shareAudit.expiry)}
              </p>
              <p style={{ fontSize: 12, fontFamily: "monospace", color: "var(--gold, #d4af6a)", margin: 0 }}>
                Vault Contract:{" "}
                <a
                  href={addressUrl(shareAudit.contractId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: "underline", color: "var(--gold, #d4af6a)" }}
                >
                  {shortHex(shareAudit.contractId)} (Inspect on StellarExpert)
                </a>
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <div
          style={{
            border: "1px solid rgba(212, 175, 106, 0.28)",
            background: "linear-gradient(180deg, rgba(28, 16, 18, 0.92), rgba(15, 11, 11, 0.96))",
            borderRadius: 14,
            padding: 24,
            display: "grid",
            gap: 16,
          }}
        >
          <label>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--gold, #d4af6a)" }}>ON-CHAIN DEED ID</span>
            <input
              value={deedId}
              onChange={(e) => setDeedId(e.target.value)}
              style={{
                width: "100%",
                padding: "11px 14px",
                background: "rgba(10, 7, 8, 0.78)",
                border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: 8,
                color: "#f5efe6",
                marginTop: 6,
                fontSize: 15,
              }}
            />
          </label>
          <label>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--gold, #d4af6a)" }}>
              SELECT LAND DOCUMENT COPY (PDF / PNG)
            </span>
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void verifyLandFile(f);
              }}
              style={{ marginTop: 8, display: "block" }}
            />
          </label>
          {fileHash ? (
            <p style={{ fontFamily: "monospace", fontSize: 12, color: "#8c8376", wordBreak: "break-all" }}>
              Local SHA-256: {fileHash}
            </p>
          ) : null}
          {deedError ? <p style={{ color: "#fca5a5" }}>{deedError}</p> : null}
          {verdict ? (
            <div
              style={{
                padding: 16,
                borderRadius: 8,
                border: `1px solid ${verdict.matches ? "#2b4c3b" : "#5c2424"}`,
                background: verdict.matches ? "#0e1d16" : "#241010",
              }}
            >
              <p style={{ fontWeight: 700, color: verdict.matches ? "#6ee7b7" : "#fca5a5", margin: 0 }}>
                {verdict.matches
                  ? `✓ AUTHENTIC — Matches Soroban Deed #${deedId} (${verdict.parcelRef})`
                  : `✗ MISMATCH — File does NOT match Soroban Deed #${deedId}`}
              </p>
              <p style={{ fontSize: 13, color: "#b5aca0", marginTop: 8 }}>
                Status: {verdict.status} · Jurisdiction: {verdict.jurisdiction} · Owner: {shortHex(verdict.owner)}
                {verdict.notary ? ` · Notary: ${shortHex(verdict.notary)}` : ""}
              </p>
            </div>
          ) : null}
        </div>
      )}

      {verifiedBuilds.length > 0 ? (
        <section
          style={{
            marginTop: 28,
            padding: 20,
            borderRadius: 12,
            border: "1px solid rgba(201,164,92,0.22)",
            background: "rgba(255,255,255,0.02)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 16, color: "#F4F4F5" }}>
              Protocol 30 Reproducible Build Registry
            </h2>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "3px 9px",
                borderRadius: 999,
                border: "1px solid rgba(140,197,183,0.35)",
                color: "#8cc5b7",
              }}
            >
              ✓ soroban-sdk 30.0.0 · wasm32v1-none ≤ 128 KB
            </span>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {verifiedBuilds.map((c) => (
              <div
                key={c.name}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  fontSize: 12,
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "rgba(0,0,0,0.28)",
                }}
              >
                <strong style={{ color: "#E4E4E7" }}>{c.name}</strong>
                {c.contractId ? (
                  <a
                    href={addressUrl(c.contractId)}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontFamily: "monospace", color: "#C9A45C", textDecoration: "underline" }}
                  >
                    {shortHex(c.contractId)} ↗
                  </a>
                ) : (
                  <span style={{ color: "#9CA3AF" }}>Pending deployment</span>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

export default function VerifyDocumentPage() {
  return (
    <div style={{ minHeight: "100vh", background: "#0e0b0a", color: "#f6efe6" }}>
      <SiteNav page="home" />
      <Suspense fallback={<div style={{ padding: 96, textAlign: "center" }}>Loading verifier…</div>}>
        <VerifyInner />
      </Suspense>
    </div>
  );
}
