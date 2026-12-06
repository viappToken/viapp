"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteNav } from "@/components/nav/SiteNav";
import { addressUrl, shortHex } from "@/lib/proof";

type DeedItem = {
  deedId: string;
  owner: string;
  docHashHex: string;
  encryptedCid: string;
  jurisdiction: string;
  parcelRef: string;
  areaSqm: string;
  sacToken: string | null;
  status: "Draft" | "Attested" | "Revoked";
  notary: string | null;
};

export default function DeedsRegistryPage() {
  const [deeds, setDeeds] = useState<DeedItem[]>([]);
  const [contractId, setContractId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/deeds")
      .then((r) => r.json())
      .then((d: { ok?: boolean; deeds?: DeedItem[]; contractId?: string; error?: string }) => {
        if (d.ok && Array.isArray(d.deeds)) {
          setDeeds(d.deeds);
          setContractId(d.contractId ?? null);
        } else {
          setError(d.error ?? "LandDeedVault is not configured yet.");
        }
      })
      .catch(() => setError("Could not reach Stellar Soroban RPC."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ minHeight: "100vh", background: "#0b0a09", color: "#f5efe6" }}>
      <SiteNav page="home" />
      <main style={{ maxWidth: 980, margin: "0 auto", padding: "96px 24px 80px" }}>
        <p style={{ fontSize: 12, letterSpacing: "0.2em", color: "#c9a86a", marginBottom: 12 }}>
          STELLAR RWA · CERTIFIED LAND REGISTRY
        </p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h1 style={{ fontSize: 40, fontFamily: "Georgia, serif", margin: 0 }}>Real Estate &amp; Land Deeds</h1>
            <p style={{ color: "#b5aca0", marginTop: 8, maxWidth: 620 }}>
              Cryptographically anchored land title certificates on Soroban v27. Documents are encrypted client-side with
              AES-256-GCM, pinned to IPFS, and shared as verifiable bearer links.
            </p>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <Link
              href="/deeds/new"
              style={{
                padding: "12px 20px",
                background: "#c9a86a",
                color: "#0b0a09",
                fontWeight: 600,
                borderRadius: 6,
                textDecoration: "none",
              }}
            >
              + Register Land Deed
            </Link>
            <Link
              href="/verify"
              style={{
                padding: "12px 20px",
                border: "1px solid #3d352a",
                color: "#f5efe6",
                borderRadius: 6,
                textDecoration: "none",
              }}
            >
              Verify PDF Hash
            </Link>
          </div>
        </div>

        {contractId && (
          <p style={{ fontSize: 13, color: "#9c9386", marginTop: 18 }}>
            Live Soroban Contract:{" "}
            <a href={addressUrl(contractId)} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a86a" }}>
              {contractId}
            </a>
          </p>
        )}

        <div style={{ marginTop: 32, display: "grid", gap: 16 }}>
          {loading && <p style={{ color: "#9c9386" }}>Reading LandDeedVault from Stellar RPC…</p>}
          {error && <p style={{ color: "#e57373" }}>{error}</p>}
          {!loading && !error && deeds.length === 0 && (
            <div style={{ border: "1px solid #2a241d", borderRadius: 10, padding: 32, textAlign: "center" }}>
              <p style={{ color: "#b5aca0", marginBottom: 16 }}>No land deeds registered yet on this contract.</p>
              <Link href="/deeds/new" style={{ color: "#c9a86a" }}>
                Register the first certified land deed →
              </Link>
            </div>
          )}
          {deeds.map((d) => (
            <div
              key={d.deedId}
              style={{
                border: "1px solid #2a241d",
                background: "#13110e",
                borderRadius: 10,
                padding: 20,
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 16,
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontFamily: "monospace", color: "#c9a86a" }}>DEED #{d.deedId}</span>
                  <strong style={{ fontSize: 18 }}>{d.parcelRef}</strong>
                  <span
                    style={{
                      fontSize: 11,
                      padding: "3px 8px",
                      borderRadius: 99,
                      background:
                        d.status === "Attested" ? "#143524" : d.status === "Revoked" ? "#3b1818" : "#2d261a",
                      color: d.status === "Attested" ? "#6ee7b7" : d.status === "Revoked" ? "#fca5a5" : "#fcd34d",
                    }}
                  >
                    {d.status.toUpperCase()}
                  </span>
                </div>
                <p style={{ color: "#9c9386", fontSize: 13, marginTop: 8 }}>
                  Jurisdiction: <strong style={{ color: "#f5efe6" }}>{d.jurisdiction}</strong> · Area:{" "}
                  <strong style={{ color: "#f5efe6" }}>{d.areaSqm} m²</strong> · Owner: {shortHex(d.owner)}
                </p>
                <p style={{ color: "#8c8376", fontSize: 12, fontFamily: "monospace", marginTop: 4 }}>
                  SHA-256: {d.docHashHex.slice(0, 24)}… · IPFS CID: {d.encryptedCid.slice(0, 22)}…
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Link
                  href={`/verify?deedId=${d.deedId}`}
                  style={{
                    padding: "8px 14px",
                    border: "1px solid #3d352a",
                    borderRadius: 6,
                    color: "#c9a86a",
                    textDecoration: "none",
                    fontSize: 13,
                  }}
                >
                  Verify Document
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
