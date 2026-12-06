import { describe, expect, it } from "vitest";
import { buildVenueQuotesForStock, MULTI_VENUE_EQUITY_MAP } from "../src/multi-venue.js";

describe("Multi-Venue Tokenized Stock Quoting (Solana xStocks + BNB bStocks + Stellar SAC)", () => {
  it("maps all 9 core US stocks to Solana xStocks mints and BNB bStocks contracts", () => {
    const tickers = ["AAPL", "NVDA", "TSLA", "MSFT", "AMZN", "GOOGL", "META", "SPY", "QQQ"];
    for (const t of tickers) {
      expect(MULTI_VENUE_EQUITY_MAP[t]?.solana?.ticker).toBe(`${t}x`);
      expect(MULTI_VENUE_EQUITY_MAP[t]?.bnb?.ticker).toBe(`${t}B`);
    }
  });

  it("builds multi-venue quotes preferring live upstream prices when available", () => {
    const quotes = buildVenueQuotesForStock(
      "NVDA",
      "CAX6GMJ7R4SKDEPHDFPJJMGYXNBWNFUOLDZZIQUV3PMRIMDRGUEY3RZV",
      "142.20",
      { solanaUsd: { NVDA: "145.50" }, bnbUsd: { NVDA: "145.10" } },
    );
    expect(quotes).toHaveLength(3);
    expect(quotes[0]?.venue).toBe("solana_xstocks");
    expect(quotes[0]?.priceUsd).toBe("145.50");
    expect(quotes[0]?.isLive).toBe(true);
    expect(quotes[1]?.venue).toBe("bnb_bstocks");
    expect(quotes[1]?.priceUsd).toBe("145.10");
    expect(quotes[1]?.isLive).toBe(true);
    expect(quotes[2]?.venue).toBe("stellar_sac");
    expect(quotes[2]?.isLive).toBe(true);
  });

  it("falls back transparently to reference price with isLive=false when offline", () => {
    const quotes = buildVenueQuotesForStock(
      "AAPL",
      "CBUEWQFAQJUMIU7PU6U64Q35NCGF752BB7JHYKMEUZ6OA7767S66EYJB",
      "228.50",
      { solanaUsd: {}, bnbUsd: {} },
    );
    expect(quotes).toHaveLength(3);
    expect(quotes.every((q) => q.isLive === false)).toBe(true);
  });
});
