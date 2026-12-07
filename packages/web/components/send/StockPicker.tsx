"use client";

import { useEffect, useRef, useState } from "react";
import { displayName, type Stock, type StocksState } from "@/lib/stocks";
import { opensText, usd } from "./format";

/** True unless the market is known to be closed. */
export function isTradable(stock: Stock): boolean {
  return stock.market.open !== false;
}

/** Restrained, cohesive monogram badge so the stock dropdown looks institutional (no rainbow color clash). */
export function StockLogo({ symbol, size = 32 }: { symbol: string; size?: number }) {
  const clean = symbol.toUpperCase().replace(/[BCX]$/, "");
  const initials = clean.slice(0, clean.length <= 3 ? clean.length : 2);
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        minWidth: size,
        borderRadius: 8,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#1c1c21",
        border: "1px solid rgba(201, 164, 92, 0.32)",
        color: "#e6d3ab",
        fontFamily: "var(--font-mono)",
        fontSize: Math.max(10, Math.round(size * 0.34)),
        fontWeight: 700,
        letterSpacing: "0.02em",
        flexShrink: 0,
      }}
    >
      {initials}
    </span>
  );
}

function stockCardName(stock: Stock): string {
  const sym = stock.symbol.toUpperCase().replace(/[BCX]$/, "");
  if (sym === "SPY") return "S&P 500 ETF";
  if (sym === "QQQ") return "Invesco QQQ";
  if (sym === "AMZN") return "Amazon";
  if (sym === "GLD") return "SPDR Gold ETF";
  return displayName(stock.name);
}

function venueInfoFor(
  stock: Stock,
  activeVenue?: "base_mainnet" | "solana_xstocks" | "stellar_coming_soon",
): { ticker: string; priceUsd: number | null; isLive: boolean } {
  if (activeVenue && stock.venues) {
    const match = stock.venues.find((v) => v.venue === activeVenue);
    if (match) {
      const p = Number(match.priceUsd);
      return { ticker: match.ticker, priceUsd: Number.isFinite(p) ? p : stock.priceUsd, isLive: match.isLive };
    }
  }
  return { ticker: stock.symbol.toUpperCase(), priceUsd: stock.priceUsd, isLive: false };
}

export function StockPicker({
  state,
  selected,
  onSelect,
  onReload,
  activeVenue = "base_mainnet",
}: {
  state: StocksState;
  selected: string | null;
  onSelect: (address: string) => void;
  onReload: () => void;
  activeVenue?: "base_mainnet" | "solana_xstocks" | "stellar_coming_soon";
}) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (e.target instanceof Node && !containerRef.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (state.status === "loading") {
    return (
      <div className="stock-dropdown-skeleton" aria-busy="true" aria-label="Loading stocks">
        Loading stocks...
      </div>
    );
  }
  if (state.status === "failed" || state.stocks.length === 0) {
    return (
      <div className="send-soft">
        <p className="send-note-text">Stocks could not load. Try again shortly.</p>
        <button type="button" className="send-link" onClick={onReload}>
          Reload
        </button>
      </div>
    );
  }

  const now = new Date();
  const networkStocks = state.stocks.filter(
    (s) => !s.venues || s.venues.some((v) => v.venue === activeVenue),
  );
  const pool = networkStocks.length > 0 ? networkStocks : state.stocks;
  const current = pool.find((s) => s.address === selected) ?? pool[0]!;
  const currentInfo = venueInfoFor(current, activeVenue);
  const networkName =
    activeVenue === "base_mainnet" ? "Base Mainnet" : activeVenue === "solana_xstocks" ? "Solana" : "Stellar";

  const q = searchQuery.trim().toLowerCase();
  const visibleStocks = pool.filter((stock) => {
    if (!q) return true;
    const info = venueInfoFor(stock, activeVenue);
    return (
      info.ticker.toLowerCase().includes(q) ||
      stock.symbol.toLowerCase().includes(q) ||
      stock.name.toLowerCase().includes(q) ||
      stockCardName(stock).toLowerCase().includes(q)
    );
  });

  return (
    <div className="stock-dropdown" ref={containerRef}>
      <div className="send-label-row">
        <p className="send-section-label">STOCK</p>
        <span className="send-label-count">
          {pool.length} listed on {networkName}
        </span>
      </div>
      <button
        type="button"
        className="stock-dropdown-trigger"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
      >
        <div className="stock-dropdown-left">
          <StockLogo symbol={current.symbol} size={32} />
          <div className="stock-dropdown-meta">
            <span className="stock-dropdown-name">{stockCardName(current)}</span>
            <span className="stock-dropdown-ticker">{currentInfo.ticker}</span>
          </div>
        </div>
        <div className="stock-dropdown-right">
          <span className="stock-dropdown-price">
            {currentInfo.priceUsd === null ? "—" : `$${usd(currentInfo.priceUsd)}`}
          </span>
          <svg
            className={`stock-dropdown-chevron${open ? " stock-dropdown-chevron-open" : ""}`}
            width="16"
            height="16"
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4.5 6.75L9 11.25L13.5 6.75"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </button>

      {open ? (
        <div className="stock-dropdown-menu" role="listbox" aria-label={`Stocks on ${networkName}`}>
          <div className="stock-dropdown-search-wrap">
            <input
              type="text"
              className="stock-dropdown-search"
              placeholder={`Search all ${pool.length} stocks on ${networkName}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
            />
          </div>
          <div className="stock-dropdown-list">
            {visibleStocks.length === 0 ? (
              <p className="stock-dropdown-empty">No matching stocks found.</p>
            ) : (
              visibleStocks.map((stock) => {
                const tradable = isTradable(stock);
                const picked = stock.address === current.address;
                const info = venueInfoFor(stock, activeVenue);
                return (
                  <button
                    key={stock.address}
                    type="button"
                    role="option"
                    aria-selected={picked}
                    disabled={!tradable}
                    className={`stock-dropdown-item${picked ? " stock-dropdown-item-active" : ""}`}
                    onClick={() => {
                      onSelect(stock.address);
                      setOpen(false);
                      setSearchQuery("");
                    }}
                  >
                    <div className="stock-dropdown-left">
                      <StockLogo symbol={stock.symbol} size={30} />
                      <div className="stock-dropdown-meta">
                        <span className="stock-dropdown-name">{stockCardName(stock)}</span>
                        <span className="stock-dropdown-ticker">
                          {info.ticker}
                          {tradable ? "" : ` · ${opensText(stock.market.nextOpenTime, now)}`}
                        </span>
                      </div>
                    </div>
                    <div className="stock-dropdown-right">
                      <span className="stock-dropdown-price">
                        {info.priceUsd === null ? "—" : `$${usd(info.priceUsd)}`}
                      </span>
                      {picked ? (
                        <span className="stock-dropdown-check" aria-hidden="true">
                          ✓
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
