import Link from "next/link";
import { Hero } from "@/components/hero/Hero";
import { Credits } from "@/components/sections/Credits";
import { LiveNumbers } from "@/components/sections/LiveNumbers";
import "./home.css";

export default function Home() {
  return (
    <main className="home">
      <Hero />

      {/* Two-Pillar Stellar RWA Showcase */}
      <section
        aria-label="Real-World Assets on Stellar"
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "40px clamp(16px, 4vw, 36px) 16px",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
            gap: 20,
          }}
        >
          <div
            style={{
              padding: 24,
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,0.09)",
              background: "#121215",
            }}
          >
            <p style={{ margin: "0 0 8px", fontSize: 11, fontFamily: "var(--font-mono)", letterSpacing: "0.14em", color: "#c9a45c" }}>
              PILLAR 01 · HOLIDAY STOCK GIFTING (TESTNET)
            </p>
            <h2 style={{ margin: "0 0 8px", fontFamily: "Georgia, serif", fontSize: 22, color: "#f4f4f5" }}>
              Send Tokenized Stocks with Share Certificates
            </h2>
            <p style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.55, color: "#9ca3af" }}>
              Pay from XLM or USDC on Stellar Testnet via Soroban CCTP V2 into Base Sepolia or Solana Devnet (direct Stellar ownership coming soon). Deliver via Email or Wallet with engraved maroon-and-gold Share Certificates.
            </p>
            <Link
              href="/send"
              prefetch={false}
              style={{ fontSize: 13, fontWeight: 700, color: "#c9a45c", textDecoration: "none" }}
            >
              Send a Stock Gift →
            </Link>
          </div>

          <div
            style={{
              padding: 24,
              borderRadius: 14,
              border: "1px solid rgba(201,164,92,0.28)",
              background: "#121215",
            }}
          >
            <p style={{ margin: "0 0 8px", fontSize: 11, fontFamily: "var(--font-mono)", letterSpacing: "0.14em", color: "#c9a45c" }}>
              PILLAR 02 · DIGITALIZED REAL ESTATE (GPS + STELLAR)
            </p>
            <h2 style={{ margin: "0 0 8px", fontFamily: "Georgia, serif", fontSize: 22, color: "#f4f4f5" }}>
              GPS-Anchored Land Title Documentation
            </h2>
            <p style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.55, color: "#9ca3af" }}>
              Built in collaboration with real estate partners: encrypt property deeds locally (AES-256-GCM), pin to Pinata IPFS, and anchor SHA-256 hashes plus verified GPS Latitude &amp; Longitude directly on Soroban LandDeedVault.
            </p>
            <Link
              href="/deeds"
              prefetch={false}
              style={{ fontSize: 13, fontWeight: 700, color: "#c9a45c", textDecoration: "none" }}
            >
              Explore Real Estate Registry →
            </Link>
          </div>
        </div>
      </section>

      <LiveNumbers />
      <Credits />
    </main>
  );
}
