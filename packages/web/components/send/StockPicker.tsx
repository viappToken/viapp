"use client";

import { useEffect, useRef, useState } from "react";
import { displayName, type Stock, type StocksState } from "@/lib/stocks";
import { opensText, usd } from "./format";

/** True unless the market is known to be closed. */
export function isTradable(stock: Stock): boolean {
  return stock.market.open !== false;
}

/** Crisp brand logos for every supported stock, framed subtly for a clean dark interface. */
export function StockLogo({ symbol, size = 32 }: { symbol: string; size?: number }) {
  const s = symbol.toUpperCase().replace(/[BCX]$/, "");
  const wrapStyle = {
    width: size,
    height: size,
    minWidth: size,
    borderRadius: "50%",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    border: "1px solid rgba(255, 255, 255, 0.14)",
    overflow: "hidden",
    flexShrink: 0,
  } as const;

  switch (s) {
    case "AAPL":
      return (
        <span style={{ ...wrapStyle, background: "#ffffff" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#ffffff" />
            <path
              fill="#111111"
              d="M17.2 20.1c-.7 1-1.4 1.9-2.4 1.9-.9 0-1.3-.6-2.4-.6s-1.5.6-2.4.6c-1 0-1.8-1-2.5-2-1.4-2-2.4-5.6-1.1-8 .7-1.2 1.9-2 3.2-2 1 0 1.9.7 2.5.7.6 0 1.7-.8 2.9-.7.6 0 2 .2 2.9 1.6-.1.1-1.7 1-1.7 3 0 2.4 2.1 3.2 2.1 3.2-.3 1.1-1.1 2.3-1.1 2.3zM15.1 9.6c.5-.6.8-1.4.7-2.3-.8 0-1.7.5-2.2 1.1-.5.5-.9 1.4-.8 2.2.9.1 1.8-.4 2.3-1z"
            />
          </svg>
        </span>
      );
    case "NVDA":
      return (
        <span style={{ ...wrapStyle, background: "#142600" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#142600" />
            <path
              fill="#76B900"
              d="M14 5.5C9.3 5.5 5.5 9.3 5.5 14c0 3.5 2.1 6.5 5.2 7.8v-2.2c-1.9-1.1-3.2-3.2-3.2-5.6 0-3.6 2.9-6.5 6.5-6.5 2.4 0 4.5 1.4 5.6 3.3h2.4C20.6 8.2 17.5 5.5 14 5.5zm0 4.3c-2.3 0-4.2 1.9-4.2 4.2 0 1.7 1.1 3.2 2.6 3.9v-1.8c-.7-.4-1.1-1.2-1.1-2.1 0-1.5 1.2-2.7 2.7-2.7 1.1 0 2 .6 2.5 1.6h1.9C17.7 11.3 16 9.8 14 9.8z"
            />
          </svg>
        </span>
      );
    case "TSLA":
      return (
        <span style={{ ...wrapStyle, background: "#E82127" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#E82127" />
            <path
              fill="#ffffff"
              d="M14 8c2 0 4.2.3 6 1.1-.4.9-1.1 1.3-1.8 1.4-1.3-.4-2.7-.6-4.2-.6-1.5 0-2.9.2-4.2.6-.7-.1-1.4-.5-1.8-1.4C9.8 8.3 12 8 14 8zm0 3.4c1.8 0 3.7.2 5.3.9-.3.8-.9 1.1-1.5 1.2-1.2-.3-2.5-.4-3.8-.4-1.3 0-2.6.1-3.8.4-.6-.1-1.2-.4-1.5-1.2 1.6-.7 3.5-.9 5.3-.9zm-1.2 3h2.4v7.4h-2.4v-7.4z"
            />
          </svg>
        </span>
      );
    case "MSFT":
      return (
        <span style={{ ...wrapStyle, background: "#ffffff" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#ffffff" />
            <rect x="7" y="7" width="6.2" height="6.2" rx="0.6" fill="#F25022" />
            <rect x="14.8" y="7" width="6.2" height="6.2" rx="0.6" fill="#7FBA00" />
            <rect x="7" y="14.8" width="6.2" height="6.2" rx="0.6" fill="#00A4EF" />
            <rect x="14.8" y="14.8" width="6.2" height="6.2" rx="0.6" fill="#FFB900" />
          </svg>
        </span>
      );
    case "AMZN":
      return (
        <span style={{ ...wrapStyle, background: "#232F3E" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#232F3E" />
            <text x="14" y="16" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontFamily="system-ui, sans-serif" fontWeight="800">
              a
            </text>
            <path d="M8.5 19.2c3 2 8 2 11 0" stroke="#FF9900" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M19.8 18.1l.9 1.6-1.8.2" fill="#FF9900" />
          </svg>
        </span>
      );
    case "GOOGL":
      return (
        <span style={{ ...wrapStyle, background: "#ffffff" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#FFFFFF" />
            <path fill="#4285F4" d="M20.4 14.2c0-.5 0-1-.1-1.5H14v2.9h3.6c-.2.9-.7 1.6-1.4 2.1v1.7h2.3c1.3-1.2 1.9-3 1.9-5.2z" />
            <path fill="#34A853" d="M14 20.6c1.8 0 3.3-.6 4.4-1.6l-2.2-1.7c-.6.4-1.4.7-2.2.7-1.6 0-3-1.1-3.5-2.6H8.2v1.8C9.3 19.3 11.5 20.6 14 20.6z" />
            <path fill="#FBBC05" d="M10.5 15.4c-.1-.4-.2-.9-.2-1.4s.1-1 .2-1.4v-1.8H8.2c-.5 1-.8 2-.8 3.2s.3 2.2.8 3.2l2.3-1.8z" />
            <path fill="#EA4335" d="M14 9.9c1 0 1.8.3 2.5 1l1.9-1.9C17.3 7.9 15.8 7.3 14 7.3c-2.5 0-4.7 1.4-5.8 3.5l2.3 1.8c.5-1.5 1.9-2.7 3.5-2.7z" />
          </svg>
        </span>
      );
    case "META":
      return (
        <span style={{ ...wrapStyle, background: "#0081FB" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#0081FB" />
            <path
              fill="#ffffff"
              d="M18.8 10.2c-1.3 0-2.5.8-3.4 2-.3.4-.6.8-.9 1.2-.5-.7-1.1-1.5-1.9-2.1-.9-.7-2-1.1-3.1-1.1-2.3 0-4.2 1.9-4.2 4.2s1.9 4.2 4.2 4.2c1.3 0 2.5-.6 3.4-1.7.4-.5.8-1 1.1-1.5.5.7 1.1 1.5 1.9 2.1.9.7 2 1.1 3.1 1.1 2.3 0 4.2-1.9 4.2-4.2s-1.9-4.2-4.4-4.2zm-9.3 6.5c-1.3 0-2.3-1-2.3-2.3s1-2.3 2.3-2.3c.8 0 1.5.4 2 1.1.4.5.8 1.2 1.2 1.8-.9 1.1-2 1.7-3.2 1.7zm9.3 0c-1.2 0-2.3-.6-3.2-1.7.4-.6.8-1.3 1.2-1.8.5-.7 1.2-1.1 2-1.1 1.3 0 2.3 1 2.3 2.3s-1 2.3-2.3 2.3z"
            />
          </svg>
        </span>
      );
    case "SPY":
      return (
        <span style={{ ...wrapStyle, background: "#f0faf4" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#f0faf4" />
            <circle cx="14" cy="14" r="11.5" stroke="#167946" strokeWidth="1.5" />
            <text x="14" y="16.8" textAnchor="middle" fill="#167946" fontSize="8" fontFamily="monospace" fontWeight="900">
              SPY
            </text>
          </svg>
        </span>
      );
    case "QQQ":
      return (
        <span style={{ ...wrapStyle, background: "#00338D" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#00338D" />
            <text x="14" y="17" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontFamily="monospace" fontWeight="900">
              QQQ
            </text>
          </svg>
        </span>
      );
    case "COIN":
      return (
        <span style={{ ...wrapStyle, background: "#0052FF" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#0052FF" />
            <path
              fill="#ffffff"
              d="M14 7.5a6.5 6.5 0 1 0 5.6 9.8h-2.9a4 4 0 1 1 0-6.6h2.9A6.5 6.5 0 0 0 14 7.5z"
            />
          </svg>
        </span>
      );
    case "MSTR":
      return (
        <span style={{ ...wrapStyle, background: "#D9232E" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#D9232E" />
            <text x="14" y="17.5" textAnchor="middle" fill="#ffffff" fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="900">
              B
            </text>
          </svg>
        </span>
      );
    case "HOOD":
      return (
        <span style={{ ...wrapStyle, background: "#00C805" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#00C805" />
            <path fill="#0b0b0d" d="M18.5 7.5c-4.5 1-8.5 4.8-9 10.5l-1.5 2.5 2.5-1.5c5.7-.5 9.5-4.5 8-11.5z" />
          </svg>
        </span>
      );
    case "NFLX":
      return (
        <span style={{ ...wrapStyle, background: "#141414" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#141414" />
            <path fill="#E50914" d="M9.5 7h2.8l3.7 9.4V7h2.5v14h-2.7l-3.8-9.5V21H9.5V7z" />
          </svg>
        </span>
      );
    case "JPM":
      return (
        <span style={{ ...wrapStyle, background: "#117ACA" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#117ACA" />
            <text x="14" y="16.8" textAnchor="middle" fill="#ffffff" fontSize="8" fontFamily="monospace" fontWeight="900">
              JPM
            </text>
          </svg>
        </span>
      );
    case "CRCL":
      return (
        <span style={{ ...wrapStyle, background: "#101828" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#101828" />
            <circle cx="14" cy="14" r="6.5" stroke="#38BDF8" strokeWidth="2.4" />
            <circle cx="14" cy="14" r="2.2" fill="#38BDF8" />
          </svg>
        </span>
      );
    case "GLD":
      return (
        <span style={{ ...wrapStyle, background: "#C9A45C" }} aria-hidden="true">
          <svg viewBox="0 0 28 28" width={size} height={size} fill="none">
            <rect width="28" height="28" rx="14" fill="#C9A45C" />
            <text x="14" y="16.8" textAnchor="middle" fill="#111113" fontSize="8" fontFamily="monospace" fontWeight="900">
              GLD
            </text>
          </svg>
        </span>
      );
    default:
      return (
        <span
          style={{
            ...wrapStyle,
            background: "#1c1c21",
            color: "#e6d3ab",
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            fontWeight: 700,
          }}
          aria-hidden="true"
        >
          {s.slice(0, 3)}
        </span>
      );
  }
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
