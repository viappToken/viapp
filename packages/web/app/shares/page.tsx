"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Certificate, SAVED_CERTS_KEY, type SavedCertificateRecord } from "@/components/hero/Certificate";
import { Grain } from "@/components/hero/Grain";
import { SiteNav } from "@/components/nav/SiteNav";
import { StockLogo } from "@/components/send/StockPicker";
import { WalletModal, type ConnectedWalletInfo } from "@/components/send/WalletModal";
import { shortHex } from "@/lib/proof";
import { useStocks } from "@/lib/stocks";
import "@/components/send/send.css";
import "./shares.css";

const DRAWN = { "--hand": 1 } as CSSProperties;
const ACCOUNT_KEY = "viapp:shares:account";

type PortfolioBalance = { asset: string; balance: string; issuer: string | null };
type PortfolioGift = {
  giftId: string;
  role: "sender" | "recipient";
  symbol: string;
  name: string;
  shares: string;
  state: string;
  expiry: string;
};

type PortfolioData = {
  address: string;
  network: "testnet" | "mainnet";
  vaultContractId: string;
  balances: PortfolioBalance[];
  gifts: PortfolioGift[];
  certificates?: Array<{
    serial: string;
    holding: string;
    shares: string;
    worth?: string | null;
    venue_label: string;
    claimable_label: string;
    owner_wallet?: string | null;
    svg_cid: string;
    metadata_cid: string;
    gateway_url: string;
    sha256: string;
    created_at?: string;
  }>;
};

export default function MySharesPage() {
  const stocks = useStocks("stellar");
  const [connectedWallet, setConnectedWallet] = useState<ConnectedWalletInfo | null>(null);
  const [lookupInput, setLookupInput] = useState("");
  const [activeAddress, setActiveAddress] = useState<string | null>(null);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(null);
  const [savedCerts, setSavedCerts] = useState<SavedCertificateRecord[]>([]);

  useEffect(() => {
    try {
      const savedAddr = window.localStorage.getItem(ACCOUNT_KEY);
      if (savedAddr && savedAddr.startsWith("G")) {
        setActiveAddress(savedAddr);
        setLookupInput(savedAddr);
      }
      const raw = window.localStorage.getItem(SAVED_CERTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedCertificateRecord[];
        if (Array.isArray(parsed)) setSavedCerts(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const loadPortfolio = useCallback(async (addr: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portfolio?address=${encodeURIComponent(addr)}`, {
        headers: { Accept: "application/json" },
      });
      const data = (await res.json()) as ({ ok: true } & PortfolioData) | { ok: false; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.ok ? "Could not load account history." : data.error ?? "Could not load account history.");
        setPortfolio(null);
        return;
      }
      setPortfolio(data);
      setSelectedGiftId(data.gifts[0]?.giftId ?? null);
      if (Array.isArray(data.certificates) && data.certificates.length > 0) {
        const remoteCerts: SavedCertificateRecord[] = data.certificates.map((c) => ({
          serial: c.serial,
          holding: c.holding,
          figure: c.shares,
          worth: c.worth ?? null,
          venueLabel: c.venue_label,
          claimableLabel: c.claimable_label,
          recipientWallet: c.owner_wallet ?? addr,
          svgCid: c.svg_cid,
          metadataCid: c.metadata_cid,
          gatewayUrl: c.gateway_url,
          sha256: c.sha256,
          savedAt: c.created_at ? Date.parse(c.created_at) : Date.now(),
        }));
        setSavedCerts((prev) => {
          const seen = new Set(remoteCerts.map((x) => x.svgCid));
          return [...remoteCerts, ...prev.filter((x) => !seen.has(x.svgCid))];
        });
      }
      try {
        window.localStorage.setItem(ACCOUNT_KEY, addr);
      } catch {
        // Ignore storage errors
      }
    } catch {
      setError("Network error while reading on-chain history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeAddress) {
      void loadPortfolio(activeAddress);
    }
  }, [activeAddress, loadPortfolio]);

  const priceMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (stocks.status === "ready") {
      for (const s of stocks.stocks) {
        if (s.priceUsd !== null) map[s.symbol] = s.priceUsd;
      }
    }
    return map;
  }, [stocks]);

  const selectedGift = useMemo(
    () => portfolio?.gifts.find((g) => g.giftId === selectedGiftId) ?? portfolio?.gifts[0] ?? null,
    [portfolio, selectedGiftId],
  );

  const accountCerts = useMemo(() => {
    if (!activeAddress) return savedCerts;
    return savedCerts.filter((c) => !c.recipientWallet || c.recipientWallet === activeAddress);
  }, [savedCerts, activeAddress]);

  const handleManualLookup = () => {
    const trimmed = lookupInput.trim();
    if (!/^G[A-Z2-7]{55}$/.test(trimmed)) {
      setError("Enter a valid Stellar public address (starts with G, 56 characters) or connect Freighter.");
      return;
    }
    setActiveAddress(trimmed);
  };

  const handleDisconnect = () => {
    setConnectedWallet(null);
    setActiveAddress(null);
    setPortfolio(null);
    setSelectedGiftId(null);
    setLookupInput("");
    setError(null);
    try {
      window.localStorage.removeItem(ACCOUNT_KEY);
    } catch {
      // Ignore
    }
  };

  const daysRemaining = (expirySec: string) => {
    const diff = Number(expirySec) - Math.floor(Date.now() / 1000);
    return Math.max(0, Math.ceil(diff / 86400));
  };

  return (
    <div className="shares-page">
      <SiteNav page="shares" />
      <main className="shares-main">
        <header className="shares-head">
          <p className="shares-kicker">ACCOUNT PORTFOLIO · LIVE ON-CHAIN HISTORY</p>
          <h1 className="shares-title">My Shares &amp; Certificates</h1>
          <p className="shares-sub">
            Sign in with your wallet to view your real on-chain share balances, historical gift records, and verifiable Share Certificates.
          </p>
        </header>

        {/* Account Login / Lookup Bar */}
        <section className="shares-card" style={{ maxWidth: 720, margin: "0 auto 28px" }}>
          {activeAddress ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--gold, #d4af6a)" }}>
                  CONNECTED ACCOUNT · {portfolio?.network?.toUpperCase() ?? "TESTNET"}
                </div>
                <div style={{ fontSize: 16, fontFamily: "var(--font-mono)", fontWeight: 700, marginTop: 4 }}>
                  {shortHex(activeAddress)}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => void loadPortfolio(activeAddress)}
                  className="shares-tab"
                >
                  Refresh History
                </button>
                <button type="button" onClick={handleDisconnect} className="shares-tab">
                  Switch Account
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <button
                type="button"
                className="send-primary"
                onClick={() => setShowWalletModal(true)}
              >
                Connect Freighter Wallet
              </button>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Or paste your Stellar address (G...) to inspect history"
                  className="send-recipient-input"
                  style={{ flex: 1, minWidth: 220 }}
                />
                <button
                  type="button"
                  onClick={handleManualLookup}
                  className="shares-tab shares-tab-active"
                  style={{ borderRadius: 10, padding: "12px 18px" }}
                >
                  Load History
                </button>
              </div>
            </div>
          )}
          {error ? (
            <p role="alert" style={{ margin: "12px 0 0", fontSize: 13, color: "#fca5a5" }}>
              {error}
            </p>
          ) : null}
        </section>

        {loading ? (
          <p style={{ textAlign: "center", fontSize: 15, opacity: 0.78 }}>
            Reading live balances and gift history from Stellar Soroban...
          </p>
        ) : activeAddress && portfolio ? (
          <div className="shares-grid">
            {/* Left: Selected Historical Share Certificate */}
            <section className="shares-card">
              <div className="shares-card-head">
                <span className="shares-card-title" style={{ margin: 0 }}>
                  {selectedGift ? `SHARE CERTIFICATE · #${selectedGift.giftId}` : "SHARE CERTIFICATE"}
                </span>
                {selectedGift ? (
                  <Link
                    href={`/verify?giftId=${selectedGift.giftId}`}
                    prefetch={false}
                    style={{ fontSize: 13, color: "var(--gold, #d4af6a)", textDecoration: "underline", fontWeight: 600 }}
                  >
                    Audit Certificate
                  </Link>
                ) : null}
              </div>

              {selectedGift ? (
                <div style={DRAWN}>
                  <Certificate
                    figure={Number(selectedGift.shares).toFixed(4)}
                    holding={`SHARES OF ${selectedGift.name.toUpperCase()}`}
                    worth={
                      priceMap[selectedGift.symbol]
                        ? `WORTH $${(Number(selectedGift.shares) * priceMap[selectedGift.symbol]!).toFixed(2)}`
                        : `${selectedGift.symbol} ON-CHAIN`
                    }
                    claimableLabel={
                      selectedGift.state === "Claimed"
                        ? "CLAIMED ON-CHAIN"
                        : `CLAIMABLE · ${daysRemaining(selectedGift.expiry)} DAYS LEFT`
                    }
                    serial={selectedGift.giftId}
                    venueLabel={`SOROBAN VAULT · ${selectedGift.symbol}`}
                    contractShort={shortHex(portfolio.vaultContractId)}
                    recipientWallet={activeAddress}
                    downloadable
                    saveNftEnabled
                    onNftSaved={(record) => {
                      setSavedCerts((prev) => [record, ...prev.filter((c) => c.svgCid !== record.svgCid)]);
                    }}
                  />
                </div>
              ) : (
                <div style={{ textAlign: "center", padding: "36px 16px" }}>
                  <p style={{ fontSize: 15, color: "rgba(246, 239, 230, 0.78)", marginBottom: 16 }}>
                    No on-chain share gifts found for <code>{shortHex(activeAddress)}</code> yet.
                  </p>
                  <Link href="/send" prefetch={false} className="send-primary" style={{ maxWidth: 240, margin: "0 auto", textDecoration: "none" }}>
                    Send Your First Gift
                  </Link>
                </div>
              )}
            </section>

            {/* Right: Real On-Chain Balances + Historical Gift Records + Saved IPFS NFTs */}
            <section className="shares-side-col">
              <div className="shares-card">
                <h2 className="shares-card-title">Live Account Balances</h2>
                {portfolio.balances.length === 0 ? (
                  <p style={{ fontSize: 14, color: "rgba(246, 239, 230, 0.72)", margin: 0 }}>
                    No funded balances found on Stellar {portfolio.network} for this account.
                  </p>
                ) : (
                  <div className="shares-list">
                    {portfolio.balances.map((b, idx) => (
                      <div key={`${b.asset}-${idx}`} className="shares-holding-btn" style={{ cursor: "default" }}>
                        <div className="shares-holding-left">
                          <StockLogo symbol={b.asset} size={36} />
                          <div>
                            <div className="shares-holding-amount">{b.asset}</div>
                            <div className="shares-holding-meta">
                              {b.issuer ? `Issuer ${shortHex(b.issuer)}` : "Native Stellar Asset"}
                            </div>
                          </div>
                        </div>
                        <div className="shares-holding-right">
                          <div className="shares-holding-usd">{Number(b.balance).toFixed(4)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="shares-card">
                <h2 className="shares-card-title">Historical Gift Records ({portfolio.gifts.length})</h2>
                {portfolio.gifts.length === 0 ? (
                  <p style={{ fontSize: 14, color: "rgba(246, 239, 230, 0.72)", margin: 0 }}>
                    Gifts you send or claim with this wallet appear here automatically from Soroban.
                  </p>
                ) : (
                  <div className="shares-list">
                    {portfolio.gifts.map((g) => {
                      const active = selectedGift?.giftId === g.giftId;
                      return (
                        <button
                          key={g.giftId}
                          type="button"
                          onClick={() => setSelectedGiftId(g.giftId)}
                          className={`shares-holding-btn${active ? " shares-holding-active" : ""}`}
                        >
                          <div className="shares-holding-left">
                            <StockLogo symbol={g.symbol} size={38} />
                            <div>
                              <div className="shares-holding-amount">
                                {Number(g.shares).toFixed(4)} {g.symbol}
                              </div>
                              <div className="shares-holding-meta">
                                {g.role === "recipient" ? "Received" : "Sent"} · {g.state}
                              </div>
                            </div>
                          </div>
                          <div className="shares-holding-right">
                            <div className="shares-holding-cert">Cert #{g.giftId}</div>
                            <div className="shares-holding-meta">
                              {g.state === "Claimed" ? "Settled" : `${daysRemaining(g.expiry)}d left`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="shares-card">
                <h2 className="shares-card-title">Pinned Certificate NFTs (IPFS)</h2>
                {accountCerts.length === 0 ? (
                  <p style={{ fontSize: 14, color: "rgba(246, 239, 230, 0.72)", margin: 0 }}>
                    Pinned certificates from this account will appear here with direct IPFS links.
                  </p>
                ) : (
                  <div className="shares-list">
                    {accountCerts.map((cert) => (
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
        ) : null}
      </main>
      <WalletModal
        isOpen={showWalletModal}
        onClose={() => setShowWalletModal(false)}
        onConnected={(info) => {
          setConnectedWallet(info);
          setActiveAddress(info.address);
          setLookupInput(info.address);
        }}
      />
      <Grain />
    </div>
  );
}
