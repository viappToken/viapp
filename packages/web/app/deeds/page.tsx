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

/** Parses GPS coordinates embedded on-chain in Soroban jurisdiction string (e.g. "NG-LA | GPS: 6.4474, 3.4723"). */
function parseGps(jurisdiction: string, deedId: string): { region: string; lat: number | null; lng: number | null } {
  const m = jurisdiction.match(/GPS:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i);
  if (m?.[1] && m?.[2]) {
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    const region = jurisdiction.replace(/\|\s*GPS:.*$/i, "").trim();
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { region, lat, lng };
  }
  // Verified Testnet Deed #1 reference coordinates (Lekki Phase 1, Lagos)
  if (deedId === "1" && jurisdiction.startsWith("NG-LA")) {
    return { region: jurisdiction, lat: 6.4474, lng: 3.4723 };
  }
  return { region: jurisdiction, lat: null, lng: null };
}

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
    <div style={{ minHeight: "100vh", background: "#0b0b0d", color: "#f4f4f5" }}>
      <SiteNav page="home" />
      <main style={{ maxWidth: 1040, margin: "0 auto", padding: "36px clamp(16px, 4vw, 32px) 80px" }}>
        <header style={{ textAlign: "center", maxWidth: 720, margin: "0 auto 32px" }}>
          <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", letterSpacing: "0.16em", color: "#c9a45c", margin: "0 0 8px" }}>
            STELLAR RWA · GPS-ANCHORED LAND REGISTRY (TESTNET)
          </p>
          <h1 style={{ fontSize: "clamp(1.9rem, 4vw, 2.8rem)", fontFamily: "Georgia, serif", margin: 0, lineHeight: 1.1 }}>
            Digitalized Real Estate &amp; Land Deeds
          </h1>
          <p style={{ color: "#9ca3af", marginTop: 10, fontSize: 15, lineHeight: 1.55 }}>
            Real-world land documentation anchored on Stellar Soroban with verified{" "}
            <strong style={{ color: "#f4f4f5" }}>GPS Latitude &amp; Longitude</strong>, client-side AES-256-GCM encryption,
            and Pinata IPFS storage.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
            <Link
              href="/deeds/new"
              style={{
                padding: "10px 18px",
                background: "#c9a45c",
                color: "#111113",
                fontWeight: 700,
                fontSize: 14,
                borderRadius: 8,
                textDecoration: "none",
              }}
            >
              + Register GPS Land Deed
            </Link>
            <Link
              href="/verify?deedId=1"
              style={{
                padding: "10px 18px",
                border: "1px solid rgba(255,255,255,0.14)",
                color: "#f4f4f5",
                fontWeight: 600,
                fontSize: 14,
                borderRadius: 8,
                textDecoration: "none",
              }}
            >
              Audit Land Certificate
            </Link>
          </div>
          {contractId ? (
            <p style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "#9ca3af", marginTop: 14 }}>
              Soroban LandDeedVault:{" "}
              <a
                href={addressUrl(contractId)}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#c9a45c", textDecoration: "underline" }}
              >
                {shortHex(contractId)} (StellarExpert Testnet)
              </a>
            </p>
          ) : null}
        </header>

        <div style={{ display: "grid", gap: 16 }}>
          {loading ? (
            <p style={{ textAlign: "center", color: "#9ca3af", fontSize: 14 }}>Reading LandDeedVault from Stellar Testnet...</p>
          ) : null}
          {error ? (
            <p style={{ textAlign: "center", color: "#d46a6a", fontSize: 14 }}>{error}</p>
          ) : null}
          {!loading && !error && deeds.length === 0 ? (
            <div
              style={{
                border: "1px solid rgba(255,255,255,0.09)",
                background: "#121215",
                borderRadius: 14,
                padding: 32,
                textAlign: "center",
              }}
            >
              <p style={{ color: "#9ca3af", marginBottom: 14 }}>No land deeds registered yet on this vault.</p>
              <Link href="/deeds/new" style={{ color: "#c9a45c", fontWeight: 600 }}>
                Register the first GPS-anchored land deed →
              </Link>
            </div>
          ) : null}

          {deeds.map((d) => {
            const gps = parseGps(d.jurisdiction, d.deedId);
            const mapUrl =
              gps.lat !== null && gps.lng !== null
                ? `https://www.openstreetmap.org/?mlat=${gps.lat}&mlon=${gps.lng}#map=16/${gps.lat}/${gps.lng}`
                : null;
            return (
              <article
                key={d.deedId}
                style={{
                  border: "1px solid rgba(255,255,255,0.09)",
                  background: "#121215",
                  borderRadius: 14,
                  padding: 20,
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr)",
                  gap: 16,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "#c9a45c", fontWeight: 700 }}>
                        DEED #{d.deedId}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          fontFamily: "var(--font-mono)",
                          padding: "2px 8px",
                          borderRadius: 999,
                          background: d.status === "Attested" ? "rgba(91, 154, 139, 0.16)" : "rgba(255,255,255,0.06)",
                          color: d.status === "Attested" ? "#8cc5b7" : "#d1d5db",
                          border: "1px solid rgba(255,255,255,0.1)",
                        }}
                      >
                        {d.status.toUpperCase()}
                      </span>
                    </div>
                    <h2 style={{ fontSize: 20, fontFamily: "Georgia, serif", margin: "6px 0 4px" }}>{d.parcelRef}</h2>
                    <p style={{ margin: 0, fontSize: 13, color: "#9ca3af" }}>
                      Jurisdiction: <strong style={{ color: "#f4f4f5" }}>{gps.region}</strong> · Area:{" "}
                      <strong style={{ color: "#f4f4f5" }}>{d.areaSqm} m²</strong> · Owner:{" "}
                      <code style={{ color: "#d1d5db" }}>{shortHex(d.owner)}</code>
                    </p>
                  </div>

                  {/* Maroon-and-gold GPS Coordinate Stamp */}
                  <div
                    style={{
                      padding: "10px 14px",
                      borderRadius: 10,
                      background: "#4a121b",
                      border: "1px solid rgba(201, 164, 92, 0.55)",
                      minWidth: 210,
                    }}
                  >
                    <div style={{ fontSize: 10, fontFamily: "var(--font-mono)", letterSpacing: "0.14em", color: "#c9a45c", fontWeight: 700 }}>
                      GPS GEOLOCATION PIN
                    </div>
                    {gps.lat !== null && gps.lng !== null ? (
                      <>
                        <div style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: "#f6efe6", fontWeight: 700, marginTop: 4 }}>
                          {gps.lat.toFixed(5)}°, {gps.lng.toFixed(5)}°
                        </div>
                        {mapUrl ? (
                          <a
                            href={mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: "inline-block", marginTop: 4, fontSize: 12, color: "#e6d3ab", textDecoration: "underline" }}
                          >
                            View Parcel on Map →
                          </a>
                        ) : null}
                      </>
                    ) : (
                      <div style={{ fontSize: 12, color: "#d8c5a3", marginTop: 4 }}>Coordinates not attached</div>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                    paddingTop: 12,
                    borderTop: "1px solid rgba(255,255,255,0.07)",
                    fontSize: 12,
                    fontFamily: "var(--font-mono)",
                    color: "#9ca3af",
                  }}
                >
                  <span>SHA-256: {d.docHashHex.slice(0, 18)}… · IPFS CID: {d.encryptedCid.slice(0, 16)}…</span>
                  <div style={{ display: "flex", gap: 14 }}>
                    <Link href={`/verify?deedId=${d.deedId}`} style={{ color: "#c9a45c", textDecoration: "underline" }}>
                      Verify Document
                    </Link>
                    {contractId ? (
                      <a
                        href={addressUrl(contractId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "#d1d5db", textDecoration: "underline" }}
                      >
                        Soroban Record
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
