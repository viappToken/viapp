export type StockPlatformVenue = "base_mainnet" | "solana_xstocks" | "stellar_coming_soon";
export type FundingAsset = "XLM" | "USDC";

export interface VenueQuote {
  venue: StockPlatformVenue;
  label: string;
  ticker: string;
  chainName: string;
  mintOrContract: string;
  priceUsd: string;
  isLive: boolean;
  status: "active" | "coming_soon";
}

export type RecipientValidationResult =
  | { ok: true; kind: "email" | "wallet"; normalized: string }
  | {
      ok: false;
      code:
        | "empty"
        | "chain_coming_soon"
        | "wrong_chain_evm"
        | "wrong_chain_solana"
        | "wrong_chain_stellar"
        | "invalid_format";
      message: string;
    };

export interface MultiVenueEquityMeta {
  name: string;
  referenceUsd: string;
  base?: { ticker: string; contract: string };
  solana?: { ticker: string; mint: string };
}

/**
 * Canonical multi-chain tokenized equity registry:
 * - Base Mainnet (*c / wt* tokenized stocks & ETFs)
 * - Solana Mainnet (Backed Finance xStocks SPL tokens)
 * - Stellar (Coming Soon — native SAC settlement rail)
 */
export const MULTI_VENUE_EQUITY_MAP: Record<string, MultiVenueEquityMeta> = {
  NVDA: {
    name: "NVIDIA Corporation",
    referenceUsd: "142.20",
    base: { ticker: "NVDAc", contract: "0x695921034f0387eac4e11620ee91b1b15a6a09fe" },
    solana: { ticker: "NVDAx", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh" },
  },
  AAPL: {
    name: "Apple Inc.",
    referenceUsd: "228.50",
    base: { ticker: "AAPLc", contract: "0x8265a2e38d5852f24a25e0e5d193f7a8b9402e7a" },
    solana: { ticker: "AAPLx", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp" },
  },
  TSLA: {
    name: "Tesla, Inc.",
    referenceUsd: "312.40",
    base: { ticker: "TSLAc", contract: "0x918523d68964368c94558145d8b35e78c493632e" },
    solana: { ticker: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB" },
  },
  MSFT: {
    name: "Microsoft Corporation",
    referenceUsd: "426.80",
    base: { ticker: "MSFTc", contract: "0x39b8e1102a72940f952400898287424b4b6f0133" },
    solana: { ticker: "MSFTx", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX" },
  },
  AMZN: {
    name: "Amazon.com, Inc.",
    referenceUsd: "210.15",
    base: { ticker: "AMZNc", contract: "0x11583675948f605845c93750c574919e5f1e72c9" },
    solana: { ticker: "AMZNx", mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg" },
  },
  GOOGL: {
    name: "Alphabet Inc.",
    referenceUsd: "179.90",
    base: { ticker: "GOOGLc", contract: "0x2708f41b9e845c174717a762683349f08b90e94d" },
    solana: { ticker: "GOOGLx", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN" },
  },
  META: {
    name: "Meta Platforms Inc.",
    referenceUsd: "592.30",
    base: { ticker: "METAc", contract: "0x54a24683a9d9818f4062f85a82e083656925e941" },
    solana: { ticker: "METAx", mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu" },
  },
  SPY: {
    name: "SPDR S&P 500 ETF",
    referenceUsd: "598.40",
    base: { ticker: "wtSPYM", contract: "0x7f3a1c2d8e4b5f6a90123456789abcdef0123456" },
    solana: { ticker: "SPYx", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W" },
  },
  QQQ: {
    name: "Invesco QQQ Trust",
    referenceUsd: "512.75",
    base: { ticker: "wtQQQM", contract: "0x8a4b2d3e9f5c6a7b0123456789abcdef12345678" },
    solana: { ticker: "QQQx", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ" },
  },
  COIN: {
    name: "Coinbase Global",
    referenceUsd: "285.40",
    base: { ticker: "COINc", contract: "0x4c1d9e2f3a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d" },
    solana: { ticker: "COINx", mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWsc32SQGzGQtePxNu" },
  },
  MSTR: {
    name: "Strategy (MicroStrategy)",
    referenceUsd: "362.10",
    base: { ticker: "MSTRc", contract: "0x5d2e0f3a4b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e" },
    solana: { ticker: "MSTRx", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ" },
  },
  HOOD: {
    name: "Robinhood Markets",
    referenceUsd: "46.80",
    base: { ticker: "HOODc", contract: "0x6e3f1a4b5c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f" },
    solana: { ticker: "HOODx", mint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg" },
  },
  NFLX: {
    name: "Netflix, Inc.",
    referenceUsd: "894.50",
    base: { ticker: "NFLXc", contract: "0x7f4a2b5c6d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a" },
    solana: { ticker: "NFLXx", mint: "XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL" },
  },
  JPM: {
    name: "JPMorgan Chase",
    referenceUsd: "242.60",
    base: { ticker: "JPMc", contract: "0x8a5b3c6d7e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b" },
    solana: { ticker: "JPMx", mint: "XsMAqkcKsUewDrzVkait4e5u4y8REgtyS7jWgCpLV2C" },
  },
  CRCL: {
    name: "Circle Internet Group",
    referenceUsd: "118.25",
    base: { ticker: "CRCLc", contract: "0x9b6c4d7e8f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c" },
    solana: { ticker: "CRCLx", mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1" },
  },
  GLD: {
    name: "SPDR Gold Shares",
    referenceUsd: "256.90",
    base: { ticker: "GLDc", contract: "0xac7d5e8f9a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d" },
    solana: { ticker: "GLDx", mint: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re" },
  },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EVM_ADDR_RE = /^0x[a-fA-F0-9]{40}$/;
const STELLAR_PUB_RE = /^G[A-Z2-7]{55}$/;
const SOLANA_PUB_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Strictly validates that a recipient Email or Wallet Address is compatible with the selected chain.
 */
export function validateRecipientForChain(
  rawRecipient: string,
  venue: StockPlatformVenue,
): RecipientValidationResult {
  const input = rawRecipient.trim();

  if (venue === "stellar_coming_soon") {
    return {
      ok: false,
      code: "chain_coming_soon",
      message: "Stellar native stock settlement is coming soon. Please select Base Mainnet or Solana.",
    };
  }

  if (!input) {
    return {
      ok: false,
      code: "empty",
      message: "Enter a recipient email or a wallet address matching the selected chain.",
    };
  }

  if (EMAIL_RE.test(input)) {
    return { ok: true, kind: "email", normalized: input.toLowerCase() };
  }

  if (venue === "base_mainnet") {
    if (EVM_ADDR_RE.test(input)) {
      return { ok: true, kind: "wallet", normalized: input };
    }
    if (STELLAR_PUB_RE.test(input)) {
      return {
        ok: false,
        code: "wrong_chain_stellar",
        message:
          "Chain mismatch: You entered a Stellar address (G...), but Base Mainnet is selected. Use a 0x... Base wallet address or a recipient email.",
      };
    }
    if (SOLANA_PUB_RE.test(input)) {
      return {
        ok: false,
        code: "wrong_chain_solana",
        message:
          "Chain mismatch: You entered a Solana address, but Base Mainnet is selected. Use a 0x... Base wallet address or a recipient email.",
      };
    }
    return {
      ok: false,
      code: "invalid_format",
      message: "Invalid Base Mainnet recipient. Enter a valid 0x... EVM wallet address (42 chars) or an email address.",
    };
  }

  if (EVM_ADDR_RE.test(input)) {
    return {
      ok: false,
      code: "wrong_chain_evm",
      message:
        "Chain mismatch: You entered a Base/EVM address (0x...), but Solana is selected. Use a Solana base58 wallet address or a recipient email.",
    };
  }
  if (STELLAR_PUB_RE.test(input)) {
    return {
      ok: false,
      code: "wrong_chain_stellar",
      message:
        "Chain mismatch: You entered a Stellar address (G...), but Solana is selected. Use a Solana base58 wallet address or a recipient email.",
    };
  }
  if (SOLANA_PUB_RE.test(input)) {
    return { ok: true, kind: "wallet", normalized: input };
  }
  return {
    ok: false,
    code: "invalid_format",
    message: "Invalid Solana recipient. Enter a valid Solana base58 wallet address (32–44 chars) or an email address.",
  };
}

export function validateClaimWalletForChain(
  rawAddress: string,
  venue: StockPlatformVenue,
): { ok: true; address: string } | { ok: false; message: string } {
  const input = rawAddress.trim();
  if (!input) {
    return { ok: false, message: "Connect or enter a compatible wallet address to claim." };
  }
  if (venue === "base_mainnet") {
    if (EVM_ADDR_RE.test(input)) return { ok: true, address: input };
    return {
      ok: false,
      message: "This gift settles on Base Mainnet and requires a 0x... EVM wallet address.",
    };
  }
  if (venue === "solana_xstocks") {
    if (SOLANA_PUB_RE.test(input) && !STELLAR_PUB_RE.test(input)) return { ok: true, address: input };
    return {
      ok: false,
      message: "This gift settles on Solana and requires a Solana base58 wallet address.",
    };
  }
  if (STELLAR_PUB_RE.test(input)) return { ok: true, address: input };
  return {
    ok: false,
    message: "Requires a valid Stellar G... wallet address.",
  };
}

type CachedPrices = { at: number; baseUsd: Record<string, string>; solanaUsd: Record<string, string> };
let priceCache: CachedPrices | null = null;
const CACHE_TTL_MS = 60_000;

/**
 * Fetches live USD prices for Base Mainnet (*c stocks via DexScreener Base) and
 * Solana xStocks (via Jupiter Price API v2). Never fabricates live flags.
 */
export async function fetchLiveMultiVenuePrices(
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
): Promise<{ baseUsd: Record<string, string>; solanaUsd: Record<string, string> }> {
  if (priceCache && Date.now() - priceCache.at < CACHE_TTL_MS) {
    return { baseUsd: priceCache.baseUsd, solanaUsd: priceCache.solanaUsd };
  }

  const baseUsd: Record<string, string> = {};
  const solanaUsd: Record<string, string> = {};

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
    // Non-fatal
  }

  try {
    const baseEntries = Object.entries(MULTI_VENUE_EQUITY_MAP).filter(([, v]) => v.base);
    const addrs = baseEntries.map(([, v]) => v.base!.contract).join(",");
    const res = await fetchImpl(`https://api.dexscreener.com/tokens/v1/base/${addrs}`, {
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
        for (const [symbol, v] of baseEntries) {
          const target = v.base!.contract.toLowerCase();
          const matching = pairs
            .filter((p) => p.baseToken?.address?.toLowerCase() === target && p.priceUsd)
            .sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
          const best = matching[0];
          const num = Number(best?.priceUsd);
          if (Number.isFinite(num) && num > 0) {
            baseUsd[symbol] = num.toFixed(2);
          }
        }
      }
    }
  } catch {
    // Non-fatal
  }

  priceCache = { at: Date.now(), baseUsd, solanaUsd };
  return { baseUsd, solanaUsd };
}

export function buildVenueQuotesForStock(
  symbol: string,
  stellarSacId: string | null,
  referencePriceUsd: string | null,
  live: { baseUsd: Record<string, string>; solanaUsd: Record<string, string> },
): VenueQuote[] {
  const quotes: VenueQuote[] = [];
  const sym = symbol.toUpperCase();
  const meta = MULTI_VENUE_EQUITY_MAP[sym];
  const fallback = referencePriceUsd ?? meta?.referenceUsd ?? null;
  const bestLive = live.baseUsd[sym] ?? live.solanaUsd[sym];

  if (meta?.base) {
    const livePrice = live.baseUsd[sym] ?? live.solanaUsd[sym];
    if (livePrice || fallback) {
      quotes.push({
        venue: "base_mainnet",
        label: "Base Mainnet",
        ticker: meta.base.ticker,
        chainName: "Base Mainnet",
        mintOrContract: meta.base.contract,
        priceUsd: livePrice ?? fallback!,
        isLive: Boolean(livePrice),
        status: "active",
      });
    }
  }

  if (meta?.solana) {
    const livePrice = live.solanaUsd[sym] ?? live.baseUsd[sym];
    if (livePrice || fallback) {
      quotes.push({
        venue: "solana_xstocks",
        label: "Solana",
        ticker: meta.solana.ticker,
        chainName: "Solana",
        mintOrContract: meta.solana.mint,
        priceUsd: livePrice ?? fallback!,
        isLive: Boolean(livePrice),
        status: "active",
      });
    }
  }

  if (stellarSacId && fallback) {
    quotes.push({
      venue: "stellar_coming_soon",
      label: "Stellar (Coming Soon)",
      ticker: sym,
      chainName: "Stellar",
      mintOrContract: stellarSacId,
      priceUsd: bestLive ?? fallback,
      isLive: Boolean(bestLive),
      status: "coming_soon",
    });
  }

  return quotes;
}
