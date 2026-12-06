"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Certificate, SAVED_CERTS_KEY, type SavedCertificateRecord } from "@/components/hero/Certificate";
import { Grain } from "@/components/hero/Grain";
import { SiteNav } from "@/components/nav/SiteNav";
import { StockLogo } from "@/components/send/StockPicker";
import { useStocks } from "@/lib/stocks";
import "./shares.css";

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
      // Ignore storage errors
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
    <div className="shares-page">
      <SiteNav page="shares" />
      <main className="shares-main">
        <header className="shares-head">
          <p className="shares-kicker">RECIPIENT PORTFOLIO · SHARES &amp; CERTIFICATES</p>
          <h1 className="shares-title">My Shares &amp; Certificates</h1>
          <p className="shares-sub">
            Inspect your available tokenized stocks on Base Mainnet and Solana alongside your verifiable maroon-and-gold Share Certificate NFTs.
          </p>
        </header>

        <div className="shares-tabs" role="tablist" aria-label="Filter by chain">
          {(
            [
              { id: "all", label: "All Chains" },
              { id: "base_mainnet", label: "Base Mainnet (*c)" },
              { id: "solana_xstocks", label: "Solana (xStocks)" },
              { id: "stellar_coming_soon", label: "Stellar (Coming Soon)" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={chainTab === tab.id}
              onClick={() => setChainTab(tab.id)}
              className={`shares-tab${chainTab === tab.id ? " shares-tab-active" : ""}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="shares-grid">
          <section className="shares-card">
            <div className="shares-card-head">
              <span className="shares-card-title" style={{ margin: 0 }}>
                SHARE CERTIFICATE · #{activeHolding.serial}
              </span>
              <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: "var(--gold, #d4af6a)", fontWeight: 700 }}>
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

          <section className="shares-side-col">
            <div className="shares-card">
              <h2 className="shares-card-title">Your Available Shares</h2>
              {chainTab === "stellar_coming_soon" ? (
                <p style={{ fontSize: 15, lineHeight: 1.55, color: "rgba(246, 239, 230, 0.78)", margin: 0 }}>
                  Native Stellar SAC share settlement is <strong>Coming Soon</strong>. Today, Stellar powers your XLM &amp; USDC funding rail and Soroban certificate verification while shares settle on Base Mainnet and Solana.
                </p>
              ) : (
                <div className="shares-list">
                  {filteredHoldings.map((h) => {
                    const p = priceMap[h.symbol] ?? (h.symbol === "NVDA" ? 142.2 : 228.5);
                    const usdVal = (h.shares * p).toFixed(2);
                    const selected = h.id === activeHolding.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setSelectedHoldingId(h.id)}
                        className={`shares-holding-btn${selected ? " shares-holding-active" : ""}`}
                      >
                        <div className="shares-holding-left">
                          <StockLogo symbol={h.symbol} size={40} />
                          <div>
                            <div className="shares-holding-amount">
                              {h.shares.toFixed(4)} {h.ticker}
                            </div>
                            <div className="shares-holding-meta">
                              {h.chainLabel} · {h.claimableDays}d window
                            </div>
                          </div>
                        </div>
                        <div className="shares-holding-right">
                          <div className="shares-holding-usd">${usdVal}</div>
                          <div className="shares-holding-cert">Cert #{h.serial}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="shares-card">
              <h2 className="shares-card-title">Saved Certificate NFTs (Wallet &amp; IPFS)</h2>
              {savedCerts.length === 0 ? (
                <p style={{ fontSize: 14, lineHeight: 1.55, color: "rgba(246, 239, 230, 0.75)", margin: 0 }}>
                  Click <strong>Save Certificate NFT to Wallet (IPFS)</strong> below any certificate to pin its maroon-and-gold SVG and NFT metadata to Pinata IPFS and store it here.
                </p>
              ) : (
                <div className="shares-list">
                  {savedCerts.map((cert) => (
                    <div key={cert.svgCid} className="shares-nft-item">
                      <div style={{ fontWeight: 700 }}>
                        Cert #{cert.serial} · {cert.figure} {cert.holding}
                      </div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, opacity: 0.8, marginTop: 4 }}>
                        {cert.venueLabel} · {cert.claimableLabel}
                      </div>
                      <div style={{ marginTop: 8, display: "flex", gap: 12, fontFamily: "var(--font-mono)", fontSize: 12 }}>
                        <a
                          href={cert.gatewayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "var(--gold, #d4af6a)", textDecoration: "underline" }}
                        >
                          Open IPFS SVG
                        </a>
                        <span style={{ opacity: 0.7 }}>CID: {cert.metadataCid.slice(0, 14)}…</span>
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
