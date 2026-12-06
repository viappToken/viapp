export type StockPlatformVenue = "solana_xstocks" | "bnb_bstocks" | "stellar_sac";

export interface VenueQuote {
  venue: StockPlatformVenue;
  label: string;
  ticker: string;
  chainName: string;
  mintOrContract: string;
  priceUsd: string;
  isLive: boolean;
}

/**
 * Canonical multi-platform tokenized equity registry:
 * - Solana xStocks (Backed Finance SPL tokens on Solana Mainnet)
 * - BNB Chain bStocks (BEP-20 tokenized stocks on BSC Mainnet)
 */
export const MULTI_VENUE_EQUITY_MAP: Record<
  string,
  {
    solana?: { ticker: string; mint: string };
    bnb?: { ticker: string; contract: string };
  }
> = {
  AAPL: {
    solana: { ticker: "AAPLx", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp" },
    bnb: { ticker: "AAPLB", contract: "0x431a3BEE82E2ca41e49895CbECE5bB0F76A89b7A" },
  },
  NVDA: {
    solana: { ticker: "NVDAx", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh" },
    bnb: { ticker: "NVDAB", contract: "0x02Fca66C1D1aFB4E2A7884261eB00F63598a7436" },
  },
  TSLA: {
    solana: { ticker: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB" },
    bnb: { ticker: "TSLAB", contract: "0x5b1910eAaD6450E50f816082Aa078C41F10C292f" },
  },
  MSFT: {
    solana: { ticker: "MSFTx", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX" },
    bnb: { ticker: "MSFTB", contract: "0x80106cb3EAD06659A5ad19DF39D9b4733863B9b0" },
  },
  AMZN: {
    solana: { ticker: "AMZNx", mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg" },
    bnb: { ticker: "AMZNB", contract: "0x1a4b499833A79A09ad7Cf1D42D7DacF71e92eb00" },
  },
  GOOGL: {
    solana: { ticker: "GOOGLx", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN" },
    bnb: { ticker: "GOOGLB", contract: "0x3F53De71c126BdaBAe20f9cD64848d317f6C3238" },
  },
  META: {
    solana: { ticker: "METAx", mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu" },
    bnb: { ticker: "METAB", contract: "0x7425889FE94F9d693E8daefE88BCCed6AcFEf4c0" },
  },
  SPY: {
    solana: { ticker: "SPYx", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W" },
    bnb: { ticker: "SPYB", contract: "0x7138b48df7D98D7e3cc221BfE7192D0a178182D8" },
  },
  QQQ: {
    solana: { ticker: "QQQx", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ" },
    bnb: { ticker: "QQQB", contract: "0x205812CdBed920aFf76C6580abD681a46D11efc7" },
  },
};

type CachedPrices = { at: number; solanaUsd: Record<string, string>; bnbUsd: Record<string, string> };
let priceCache: CachedPrices | null = null;
const CACHE_TTL_MS = 60_000;

/**
 * Fetches live USD prices for Solana xStocks (via Jupiter Price API v2) and BNB bStocks
 * (via DexScreener public token endpoint). Never fabricates live flags: if an upstream fetch
 * fails, `isLive` stays false and the caller transparently uses Testnet reference prices.
 */
export async function fetchLiveMultiVenuePrices(
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
): Promise<{ solanaUsd: Record<string, string>; bnbUsd: Record<string, string> }> {
  if (priceCache && Date.now() - priceCache.at < CACHE_TTL_MS) {
    return { solanaUsd: priceCache.solanaUsd, bnbUsd: priceCache.bnbUsd };
  }

  const solanaUsd: Record<string, string> = {};
  const bnbUsd: Record<string, string> = {};

  // 1. Solana xStocks via Jupiter Price API v2
  try {
    const solEntries = Object.entries(MULTI_VENUE_EQUITY_MAP).filter(([, v]) => v.solana);
    const ids = solEntries.map(([, v]) => v.solana!.mint).join(",");
    const res = await fetchImpl(`https://api.jup.ag/price/v2?ids=${ids}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4_500),
    });
    if (res.ok) {
      const data = (await res.json()) as { data?: Record<string, { price?: string | number }> };
      for (const [symbol, v] of solEntries) {
        const raw = data.data?.[v.solana!.mint]?.price;
        const num = Number(raw);
        if (Number.isFinite(num) && num > 0) {
          solanaUsd[symbol] = num.toFixed(2);
        }
      }
    }
  } catch {
    // Non-fatal: falls back gracefully
  }

  // 2. BNB bStocks via DexScreener batch token lookup
  try {
    const bnbEntries = Object.entries(MULTI_VENUE_EQUITY_MAP).filter(([, v]) => v.bnb);
    const addrs = bnbEntries.map(([, v]) => v.bnb!.contract).join(",");
    const res = await fetchImpl(`https://api.dexscreener.com/tokens/v1/bsc/${addrs}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4_500),
    });
    if (res.ok) {
      const pairs = (await res.json()) as Array<{
        baseToken?: { address?: string };
        priceUsd?: string;
        liquidity?: { usd?: number };
      }>;
      if (Array.isArray(pairs)) {
        for (const [symbol, v] of bnbEntries) {
          const target = v.bnb!.contract.toLowerCase();
          const matching = pairs
            .filter((p) => p.baseToken?.address?.toLowerCase() === target && p.priceUsd)
            .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
          const best = matching[0];
          const num = Number(best?.priceUsd);
          if (Number.isFinite(num) && num > 0) {
            bnbUsd[symbol] = num.toFixed(2);
          }
        }
      }
    }
  } catch {
    // Non-fatal: falls back gracefully
  }

  priceCache = { at: Date.now(), solanaUsd, bnbUsd };
  return { solanaUsd, bnbUsd };
}

export function buildVenueQuotesForStock(
  symbol: string,
  stellarSacId: string,
  referencePriceUsd: string | null,
  live: { solanaUsd: Record<string, string>; bnbUsd: Record<string, string> },
): VenueQuote[] {
  const quotes: VenueQuote[] = [];
  const meta = MULTI_VENUE_EQUITY_MAP[symbol.toUpperCase()];

  if (meta?.solana) {
    const livePrice = live.solanaUsd[symbol.toUpperCase()];
    if (livePrice || referencePriceUsd) {
      quotes.push({
        venue: "solana_xstocks",
        label: "Solana xStocks",
        ticker: meta.solana.ticker,
        chainName: "Solana",
        mintOrContract: meta.solana.mint,
        priceUsd: livePrice ?? referencePriceUsd!,
        isLive: Boolean(livePrice),
      });
    }
  }

  if (meta?.bnb) {
    const livePrice = live.bnbUsd[symbol.toUpperCase()];
    if (livePrice || referencePriceUsd) {
      quotes.push({
        venue: "bnb_bstocks",
        label: "BNB bStocks",
        ticker: meta.bnb.ticker,
        chainName: "BNB Chain",
        mintOrContract: meta.bnb.contract,
        priceUsd: livePrice ?? referencePriceUsd!,
        isLive: Boolean(livePrice),
      });
    }
  }

  if (referencePriceUsd) {
    const bestLive = live.solanaUsd[symbol.toUpperCase()] ?? live.bnbUsd[symbol.toUpperCase()];
    quotes.push({
      venue: "stellar_sac",
      label: "Stellar SAC",
      ticker: symbol.toUpperCase(),
      chainName: "Stellar",
      mintOrContract: stellarSacId,
      priceUsd: bestLive ?? referencePriceUsd,
      isLive: Boolean(bestLive),
    });
  }

  return quotes;
}
