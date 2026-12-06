"use client";

import { sha256Hex } from "@viapptoken/stellar-sdk";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { SiteNav } from "@/components/nav/SiteNav";
import { shortHex } from "@/lib/proof";

function VerifyInner() {
  const search = useSearchParams();
  const [deedId, setDeedId] = useState(search.get("deedId") ?? "1");
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<{
    matches: boolean;
    status: string;
    owner: string;
    notary: string | null;
    parcelRef: string;
    jurisdiction: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const verifyFile = async (file: File) => {
    setError(null);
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
        setError(data.error ?? "Could not verify against Soroban.");
        return;
      }
      setVerdict({
        ...data.verification,
        parcelRef: data.deed.parcelRef,
        jurisdiction: data.deed.jurisdiction,
      });
    } catch {
      setError("Verification failed.");
    }
  };

  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "96px 24px 80px" }}>
      <p style={{ fontSize: 12, letterSpacing: "0.2em", color: "#c9a86a" }}>INDEPENDENT AUDIT PORTAL</p>
      <h1 style={{ fontSize: 36, fontFamily: "Georgia, serif", marginTop: 8 }}>Verify a Land Certificate</h1>
      <p style={{ color: "#b5aca0", marginBottom: 24 }}>
        Drop any PDF or scan of a land document. Its SHA-256 fingerprint is computed locally in your browser (the file is
        never uploaded) and checked directly against Stellar Soroban.
      </p>

      <div style={{ border: "1px solid #2a241d", background: "#13110e", borderRadius: 10, padding: 24, display: "grid", gap: 16 }}>
        <label>
          <span style={{ fontSize: 13, color: "#b5aca0" }}>On-Chain Deed ID</span>
          <input
            value={deedId}
            onChange={(e) => setDeedId(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 12px",
              background: "#0b0a09",
              border: "1px solid #2e2820",
              borderRadius: 6,
              color: "#f5efe6",
              marginTop: 6,
            }}
          />
        </label>
        <label>
          <span style={{ fontSize: 13, color: "#b5aca0" }}>Select Land Document Copy (PDF / PNG)</span>
          <input
            type="file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void verifyFile(f);
            }}
            style={{ marginTop: 8, display: "block" }}
          />
        </label>
        {fileHash && (
          <p style={{ fontFamily: "monospace", fontSize: 12, color: "#8c8376", wordBreak: "break-all" }}>
            Local SHA-256: {fileHash}
          </p>
        )}
        {error && <p style={{ color: "#e57373" }}>{error}</p>}
        {verdict && (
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
        )}
      </div>
    </main>
  );
}

export default function VerifyDocumentPage() {
  return (
    <div style={{ minHeight: "100vh", background: "#0b0a09", color: "#f5efe6" }}>
      <SiteNav page="home" />
      <Suspense fallback={<div style={{ padding: 96, textAlign: "center" }}>Loading verifier…</div>}>
        <VerifyInner />
      </Suspense>
    </div>
  );
}
