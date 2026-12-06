"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Certificate, SAVED_CERTS_KEY, type SavedCertificateRecord } from "@/components/hero/Certificate";
import { Grain } from "@/components/hero/Grain";
import { SiteNav } from "@/components/nav/SiteNav";
import { useStocks } from "@/lib/stocks";

const DRAWN = { "--hand": 1 } as CSSProperties;

type ChainTab = "all" | "base_mainnet" | "solana_xstocks" | "stellar_coming_soon";

type PortfolioHolding = {
  id: string;
  symbol: string;
  ticker: string;
  company: string;
  chain: "base_mainnet" | "solana_xstocks";
  chainLabel: string;
  shares: number;
  claimableDays: number;
  fundingAsset: "XLM" | "USDC";
  serial: string;
  txHashShort: string;
};

const DEFAULT_HOLDING: PortfolioHolding = {
  id: "base-nvda",
  symbol: "NVDA",
  ticker: "NVDAc",
  company: "NVIDIA CORPORATION",
  chain: "base_mainnet",
  chainLabel: "BASE MAINNET · NVDAc",
  shares: 0.7032,
  claimableDays: 30,
  fundingAsset: "XLM",
  serial: "0042",
  txHashShort: "0b7f87...7b19",
};

const SAMPLE_RECIPIENT_HOLDINGS: PortfolioHolding[] = [
  DEFAULT_HOLDING,
  {
    id: "sol-aapl",
    symbol: "AAPL",
    ticker: "AAPLx",
    company: "APPLE INC.",
    chain: "solana_xstocks",
    chainLabel: "SOLANA · AAPLx",
    shares: 0.4376,
    claimableDays: 30,
    fundingAsset: "USDC",
    serial: "0043",
    txHashShort: "4e9a1c...8d02",
  },
];

export default function MySharesPage() {
  const stocks = useStocks("stellar");
  const [chainTab, setChainTab] = useState<ChainTab>("all");
  const [selectedHoldingId, setSelectedHoldingId] = useState<string>(DEFAULT_HOLDING.id);
  const [savedCerts, setSavedCerts] = useState<SavedCertificateRecord[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_CERTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedCertificateRecord[];
        if (Array.isArray(parsed)) setSavedCerts(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const priceMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (stocks.status === "ready") {
      for (const s of stocks.stocks) {
        if (s.priceUsd !== null) map[s.symbol] = s.priceUsd;
      }
    }
    return map;
  }, [stocks]);

  const filteredHoldings = useMemo(() => {
    if (chainTab === "all") return SAMPLE_RECIPIENT_HOLDINGS;
    if (chainTab === "stellar_coming_soon") return [];
    return SAMPLE_RECIPIENT_HOLDINGS.filter((h) => h.chain === chainTab);
  }, [chainTab]);

  const activeHolding: PortfolioHolding =
    filteredHoldings.find((h) => h.id === selectedHoldingId) ??
    filteredHoldings[0] ??
    DEFAULT_HOLDING;

  const activePrice = priceMap[activeHolding.symbol] ?? (activeHolding.symbol === "NVDA" ? 142.2 : 228.5);
  const activeWorth = (activeHolding.shares * activePrice).toFixed(2);

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg, #0e0b0a)", color: "var(--ink, #f6efe6)" }}>
      <SiteNav page="shares" />
      <main style={{ maxWidth: 1120, margin: "0 auto", padding: "36px 20px 80px" }}>
        <header style={{ marginBottom: 28, display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
          <div>
            <p style={{ fontSize: 11, fontFamily: "monospace", letterSpacing: "0.18em", color: "var(--gold, #d4af6a)", marginBottom: 8 }}>
              RECIPIENT PORTFOLIO · SHARES &amp; CERTIFICATES
            </p>
            <h1 style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 38, lineHeight: 1.1, margin: 0 }}>
              My Shares &amp; Share Certificates
            </h1>
            <p style={{ marginTop: 8, opacity: 0.78, maxWidth: 640, fontSize: 15 }}>
              View your available tokenized stocks across Base Mainnet and Solana alongside your verifiable maroon-and-gold Share Certificate NFTs.
            </p>
          </div>
          <Link
            href="/send"
            prefetch={false}
            style={{
              padding: "11px 18px",
              borderRadius: 6,
              background: "var(--gold, #d4af6a)",
              color: "#1a0b0e",
              fontWeight: 700,
              fontSize: 13,
              textDecoration: "none",
            }}
          >
            + Send a Stock Gift
          </Link>
        </header>

        {/* Chain Filter Pills */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 }}>
          {(
            [
              { id: "all", label: "All Chains" },
              { id: "base_mainnet", label: "Base Mainnet (*c)" },
              { id: "solana_xstocks", label: "Solana (xStocks)" },
              { id: "stellar_coming_soon", label: "Stellar (Coming Soon)" },
            ] as const
          ).map((tab) => {
            const active = chainTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChainTab(tab.id)}
                style={{
                  padding: "8px 14px",
                  borderRadius: 999,
                  border: active ? "1px solid var(--gold, #d4af6a)" : "1px solid rgba(255,255,255,0.14)",
                  background: active ? "rgba(212, 175, 106, 0.16)" : "rgba(255,255,255,0.03)",
                  color: active ? "var(--gold, #d4af6a)" : "#f6efe6",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 0.9fr)", gap: 28, alignItems: "start" }}>
          {/* Left: Interactive Maroon-and-Gold Certificate Preview & IPFS NFT Save */}
          <section
            style={{
              padding: 20,
              borderRadius: 12,
              border: "1px solid rgba(212, 175, 106, 0.25)",
              background: "rgba(255,255,255,0.02)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <span style={{ fontSize: 11, fontFamily: "monospace", letterSpacing: "0.14em", opacity: 0.78 }}>
                ACTIVE SHARE CERTIFICATE · #{activeHolding.serial}
              </span>
              <span style={{ fontSize: 11, fontFamily: "monospace", color: "var(--gold, #d4af6a)" }}>
                CLAIMABLE FOR {activeHolding.claimableDays} DAYS
              </span>
            </div>
            <div style={DRAWN}>
              <Certificate
                figure={activeHolding.shares.toFixed(4)}
                holding={`SHARES OF ${activeHolding.company}`}
                worth={`WORTH $${activeWorth}`}
                fundingLabel={`FUNDED VIA ${activeHolding.fundingAsset} ON STELLAR`}
                claimableDays={activeHolding.claimableDays}
                serial={activeHolding.serial}
                venueLabel={activeHolding.chainLabel}
                contractShort="CDG2MI...CBD4"
                txHashShort={activeHolding.txHashShort}
                downloadable
                saveNftEnabled
                onNftSaved={(record) => {
                  setSavedCerts((prev) => [record, ...prev.filter((c) => c.svgCid !== record.svgCid)]);
                }}
              />
            </div>
          </section>

          {/* Right: Available Shares List + Saved Wallet NFT Certificates */}
          <section style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div
              style={{
                padding: 20,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.025)",
              }}
            >
              <h2 style={{ fontSize: 13, fontFamily: "monospace", letterSpacing: "0.14em", color: "var(--gold, #d4af6a)", margin: "0 0 14px" }}>
                YOUR AVAILABLE SHARES
              </h2>
              {chainTab === "stellar_coming_soon" ? (
                <p style={{ fontSize: 13, opacity: 0.78, lineHeight: 1.5 }}>
                  Native Stellar SAC share settlement is <strong>Coming Soon</strong>. Today, Stellar powers your XLM &amp; USDC funding rail and Soroban certificate verification while shares settle on Base Mainnet and Solana.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {filteredHoldings.map((h) => {
                    const p = priceMap[h.symbol] ?? (h.symbol === "NVDA" ? 142.2 : 228.5);
                    const usdVal = (h.shares * p).toFixed(2);
                    const selected = h.id === activeHolding.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setSelectedHoldingId(h.id)}
                        style={{
                          padding: "12px 14px",
                          borderRadius: 8,
                          border: selected ? "1px solid var(--gold, #d4af6a)" : "1px solid rgba(255,255,255,0.1)",
                          background: selected ? "rgba(212, 175, 106, 0.12)" : "rgba(255,255,255,0.02)",
                          color: "#f6efe6",
                          textAlign: "left",
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 15 }}>
                            {h.shares.toFixed(4)} {h.ticker}
                          </div>
                          <div style={{ fontSize: 11, fontFamily: "monospace", opacity: 0.72, marginTop: 2 }}>
                            {h.chainLabel} · {h.claimableDays}d window
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontWeight: 700, color: "var(--gold, #d4af6a)", fontSize: 15 }}>${usdVal}</div>
                          <div style={{ fontSize: 11, opacity: 0.7 }}>Cert #{h.serial}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              style={{
                padding: 20,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.025)",
              }}
            >
              <h2 style={{ fontSize: 13, fontFamily: "monospace", letterSpacing: "0.14em", color: "var(--gold, #d4af6a)", margin: "0 0 12px" }}>
                SAVED CERTIFICATE NFTs (WALLET &amp; IPFS)
              </h2>
              {savedCerts.length === 0 ? (
                <p style={{ fontSize: 13, opacity: 0.75, margin: 0, lineHeight: 1.5 }}>
                  Click <strong>Save Certificate NFT to Wallet (IPFS)</strong> below any certificate to pin its maroon-and-gold SVG and NFT metadata to Pinata IPFS and store it here.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {savedCerts.map((cert) => (
                    <div
                      key={cert.svgCid}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border: "1px solid rgba(212, 175, 106, 0.25)",
                        background: "rgba(74, 18, 27, 0.25)",
                        fontSize: 12,
                      }}
                    >
                      <div style={{ fontWeight: 700 }}>
                        Cert #{cert.serial} · {cert.figure} {cert.holding}
                      </div>
                      <div style={{ fontFamily: "monospace", opacity: 0.78, marginTop: 4 }}>
                        {cert.venueLabel} · {cert.claimableLabel}
                      </div>
                      <div style={{ marginTop: 6, display: "flex", gap: 12, fontFamily: "monospace" }}>
                        <a href={cert.gatewayUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--gold, #d4af6a)", textDecoration: "underline" }}>
                          Open IPFS SVG
                        </a>
                        <span style={{ opacity: 0.65 }}>CID: {cert.metadataCid.slice(0, 14)}…</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
      <Grain />
    </div>
  );
}
