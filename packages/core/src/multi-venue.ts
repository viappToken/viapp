export type StockPlatformVenue = "base_mainnet" | "solana_xstocks" | "stellar_coming_soon";
export type FundingAsset = "XLM" | "USDC";

/** Circle CCTP V2 Domain IDs (verified live on Stellar Mainnet -> Base & Solana). */
export const CCTP_DOMAIN = {
  ethereum: 0,
  arbitrum: 3,
  solana: 5,
  base: 6,
  stellar: 27,
  xlayer: 37,
} as const;

/** Verified live Circle CCTP V2 Mainnet contracts on Stellar (Domain 27), ported from Parallax. */
export const STELLAR_MAINNET_CCTP = {
  domain: CCTP_DOMAIN.stellar,
  tokenMessengerMinter: "CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL",
  messageTransmitter: "CACMENFFJPJMSDAJQLX4R7K3SFZIW2LJSE3R2UMLGSWHFHS353FVXAZV",
  usdcSac: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
  usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  irisApiBase: "https://iris-api.circle.com",
  forwardHookHex: "636374702d666f72776172640000000000000000000000000000000000000000",
} as const;

/** Verified live Stellar Testnet Protocol 30 contracts (ViAppCctpEntry + PriceOracle + DepositRouter + AgentPolicy). */
export const STELLAR_TESTNET_CCTP = {
  domain: CCTP_DOMAIN.stellar,
  cctpEntry: "CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7",
  priceOracle: "CCKKKNN5QWKIICSQX5IYJASQHNCELAMHXZLVR4TDFTNT2PWUNWCFA4WN",
  depositRouter: "CAHGO22XJ5JZYLCD3P6KA7FZZCV5PFIRN6Y7KWTO24SFYKQSXXCF2WBU",
  agentPolicy: "CDLFVITESVOWQWELRHPNPZ6RZYQZHCQ3CW5RJ4I7MMWSYBZJFOEJNXLY",
  tokenMessengerMinter: "CBNVUPC44B2JWP3MUSC2VIGRLT2WA6EM4L657HCTXISVFIQ33XMURETI",
  usdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  irisApiBase: "https://iris-api-sandbox.circle.com",
  forwardHookHex: "636374702d666f72776172640000000000000000000000000000000000000000",
} as const;

export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
export const SOLANA_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" as const;
export const PYTH_XLM_USD_ID = "0xb7a8eba68a997cd0210c2e1e4ee811ad2d174b3611c22d9ebf16f4cb7e9ba850" as const;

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

export interface CrossChainStockQuote {
  venue: StockPlatformVenue;
  ticker: string;
  payAsset: FundingAsset;
  payAmount: number;
  usdcEquivalent: number;
  wrapperFeeUsd: number;
  forwardFeeUsd: number;
  netUsdcBridged: number;
  referenceSharePriceUsd: number;
  estimatedShares: number;
  destinationDomain: number;
  estimatedSeconds: number;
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
  base?: { ticker: string; contract: string; decimals: number };
  solana?: { ticker: string; mint: string; decimals: number };
}

/**
 * Verified multi-chain tokenized equity registry:
 * - Base Mainnet (*c / wt* stocks confirmed live via KyberSwap & LI.FI from Parallax)
 * - Solana Mainnet (Backed Finance xStocks Token-2022 mints verified on Jupiter)
 * - Stellar Direct Stock Ownership (Coming Soon)
 */
export const MULTI_VENUE_EQUITY_MAP: Record<string, MultiVenueEquityMeta> = {
  NVDA: {
    name: "NVIDIA Corporation",
    referenceUsd: "142.20",
    base: { ticker: "NVDAc", contract: "0xb20000000000000000000078ee7ce2fE4908108C", decimals: 8 },
    solana: { ticker: "NVDAx", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", decimals: 8 },
  },
  AAPL: {
    name: "Apple Inc.",
    referenceUsd: "228.50",
    base: { ticker: "AAPLc", contract: "0xb200000000000000000000C2e324d24d7eEcd1fb", decimals: 8 },
    solana: { ticker: "AAPLx", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", decimals: 8 },
  },
  TSLA: {
    name: "Tesla, Inc.",
    referenceUsd: "312.40",
    base: { ticker: "TSLAc", contract: "0xb2000000000000000000001e800a7f5189430cD0", decimals: 8 },
    solana: { ticker: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", decimals: 8 },
  },
  MSFT: {
    name: "Microsoft Corporation",
    referenceUsd: "426.80",
    base: { ticker: "MSFTc", contract: "0xB200000000000000000000Ab99cFa739E253872B", decimals: 8 },
    solana: { ticker: "MSFTx", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", decimals: 8 },
  },
  AMZN: {
    name: "Amazon.com, Inc.",
    referenceUsd: "210.15",
    base: { ticker: "AMZNc", contract: "0xb200000000000000000000d9192b6B456483C2E8", decimals: 8 },
    solana: { ticker: "AMZNx", mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", decimals: 8 },
  },
  GOOGL: {
    name: "Alphabet Inc.",
    referenceUsd: "179.90",
    base: { ticker: "GOOGLc", contract: "0xb2000000000000000000002D0BA3164cc74f58B7", decimals: 8 },
    solana: { ticker: "GOOGLx", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", decimals: 8 },
  },
  META: {
    name: "Meta Platforms Inc.",
    referenceUsd: "592.30",
    base: { ticker: "METAc", contract: "0xb2000000000000000000008bC8786B856E61707C", decimals: 8 },
    solana: { ticker: "METAx", mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", decimals: 8 },
  },
  SPY: {
    name: "SPDR S&P 500 ETF",
    referenceUsd: "598.40",
    base: { ticker: "wtSPYM", contract: "0x31C2C14134e6E3B7ef9478297F199331133Fc2d8", decimals: 18 },
    solana: { ticker: "SPYx", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", decimals: 8 },
  },
  QQQ: {
    name: "Invesco QQQ Trust",
    referenceUsd: "512.75",
    base: { ticker: "wtQQQM", contract: "0x823FF7Bbde2869aAe73A6CD53e7f614442836757", decimals: 18 },
    solana: { ticker: "QQQx", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", decimals: 8 },
  },
  COIN: {
    name: "Coinbase Global",
    referenceUsd: "285.40",
    solana: { ticker: "COINx", mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWsc32SQGzGQtePxNu", decimals: 8 },
  },
  MSTR: {
    name: "Strategy (MicroStrategy)",
    referenceUsd: "362.10",
    solana: { ticker: "MSTRx", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", decimals: 8 },
  },
  HOOD: {
    name: "Robinhood Markets",
    referenceUsd: "46.80",
    solana: { ticker: "HOODx", mint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg", decimals: 8 },
  },
  NFLX: {
    name: "Netflix, Inc.",
    referenceUsd: "894.50",
    solana: { ticker: "NFLXx", mint: "XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL", decimals: 8 },
  },
  JPM: {
    name: "JPMorgan Chase",
    referenceUsd: "242.60",
    solana: { ticker: "JPMx", mint: "XsMAqkcKsUewDrzVkait4e5u4y8REgtyS7jWgCpLV2C", decimals: 8 },
  },
  CRCL: {
    name: "Circle Internet Group",
    referenceUsd: "118.25",
    solana: { ticker: "CRCLx", mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", decimals: 8 },
  },
  GLD: {
    name: "SPDR Gold Shares",
    referenceUsd: "256.90",
    solana: { ticker: "GLDx", mint: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re", decimals: 8 },
  },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EVM_ADDR_RE = /^0x[a-fA-F0-9]{40}$/;
const STELLAR_PUB_RE = /^G[A-Z2-7]{55}$/;
const SOLANA_PUB_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Left-pads a 20-byte Base/EVM address to 32 bytes for Circle CCTP V2 mint_recipient. */
export function encodeEvmRecipient32(evmAddress: string): Uint8Array {
  const clean = evmAddress.trim().replace(/^0x/, "");
  if (!/^[a-fA-F0-9]{40}$/.test(clean)) {
    throw new Error("Invalid EVM address for CCTP 32-byte encoding.");
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 20; i += 1) {
    out[12 + i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Pure CCTP V2 cross-chain quote calculation mirroring Parallax's `ParallaxCctpEntry::quote`:
 * 25 bps wrapper fee (min $0.30) + Circle Iris forwarding fee + 10-stroop canonical rounding.
 */
export function computeCrossChainStockQuote(params: {
  venue: StockPlatformVenue;
  ticker: string;
  payAsset: FundingAsset;
  payAmount: number;
  xlmPriceUsd: number;
  stockPriceUsd: number;
  forwardFeeUsd?: number;
}): CrossChainStockQuote {
  const usdcEquivalent =
    params.payAsset === "XLM" ? params.payAmount * params.xlmPriceUsd : params.payAmount;
  const forwardFeeUsd =
    params.forwardFeeUsd ?? (params.venue === "solana_xstocks" ? 0.15 : params.venue === "base_mainnet" ? 0.05 : 0);
  const rawWrapperFee = Math.max(0.3, usdcEquivalent * 0.0025);
  const wrapperFeeUsd = Number(rawWrapperFee.toFixed(6));
  const netBeforeRound = Math.max(0, usdcEquivalent - wrapperFeeUsd - forwardFeeUsd);
  // Canonical 6-decimal rounding (10 Stellar stroops) so Circle CCTP leaves 0 residual
  const netUsdcBridged = Math.floor(netBeforeRound * 1_000_000) / 1_000_000;
  const estimatedShares = params.stockPriceUsd > 0 ? netUsdcBridged / params.stockPriceUsd : 0;

  return {
    venue: params.venue,
    ticker: params.ticker.toUpperCase(),
    payAsset: params.payAsset,
    payAmount: params.payAmount,
    usdcEquivalent,
    wrapperFeeUsd,
    forwardFeeUsd,
    netUsdcBridged,
    referenceSharePriceUsd: params.stockPriceUsd,
    estimatedShares,
    destinationDomain:
      params.venue === "base_mainnet"
        ? CCTP_DOMAIN.base
        : params.venue === "solana_xstocks"
          ? CCTP_DOMAIN.solana
          : CCTP_DOMAIN.stellar,
    estimatedSeconds: params.venue === "solana_xstocks" ? 120 : 90,
  };
}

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
      message: "Direct stock ownership on Stellar is coming soon. Please select Base Mainnet or Solana.",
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
