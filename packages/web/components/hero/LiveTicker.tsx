"use client";

import { motion, useReducedMotion } from "framer-motion";
import { tickerEntries, useStocks } from "@/lib/stocks";

const COPIES = [0, 1, 2, 3];

/**
 * Price strip pinned to the bottom of the hero. Transparently labels Testnet reference prices
 * vs live Reflector oracle prices so static Testnet figures are never presented as live feeds.
 */
export function LiveTicker() {
  const state = useStocks();
  const reduced = Boolean(useReducedMotion());
  if (state.status === "failed") return null;
  const entries = state.status === "ready" ? tickerEntries(state.stocks) : [];
  if (state.status === "ready" && entries.length === 0) return null;
  const isLive = state.status === "ready" && (state.priceSource === "reflector_oracle" || state.priceSource === "live_multi_venue");
  const label = isLive ? "Live multi-venue stock prices (Solana xStocks & BNB bStocks)" : "Testnet reference prices";

  return (
    <motion.div
      className="hero-ticker"
      role="region"
      aria-label={label}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { opacity: { duration: 0.3 }, y: { duration: 0 } } : { duration: 0.8, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      {state.status === "loading" ? (
        <div className="hero-ticker-skeletons" aria-hidden="true">
          <span className="skeleton-bar" />
          <span className="skeleton-bar" />
          <span className="skeleton-bar" />
        </div>
      ) : (
        <div className="hero-ticker-track">
          {COPIES.map((copy) =>
            entries.map((entry) => (
              <span className="hero-ticker-item" key={`${copy}-${entry.symbol}`} aria-hidden={copy > 0 ? "true" : undefined}>
                {`${entry.name}  $${entry.price}${state.priceSource === "testnet_reference" ? " (Testnet)" : ""}`}
                <span className="hero-ticker-dot">·</span>
              </span>
            )),
          )}
        </div>
      )}
    </motion.div>
  );
}
