import { Asset } from "@stellar/stellar-sdk";

export type PriceSource = "reflector_oracle" | "testnet_reference";

export type StellarStock = {
  chain: "stellar";
  address: string;
  code: string;
  symbol: string;
  issuer: string;
  contractId: string;
  name: string;
  decimals: number;
  uiMultiplier: string;
  priceUsd: string | null;
  priceSource: PriceSource;
  market: {
    open: boolean | null;
    reasonCode: string | null;
    reasonMsg: string | null;
    nextOpenTime: number | null;
  };
  logoUrl: string | null;
};

// ViApp dedicated Testnet tokenized stock issuer account (deployed & verified on Stellar Testnet)
export const STELLAR_TESTNET_ISSUER = "GAJZNVL4IOXRII77S22CHDW7E2UWICAMWLFMX22B3YW2PVBQ7RLNNNFN";
// Circle's canonical Testnet and Mainnet USDC issuers
export const STELLAR_TESTNET_USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const STELLAR_MAINNET_USDC_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
// Canonical Circle Mainnet USDC SAC
export const STELLAR_MAINNET_USDC_SAC = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";

/**
 * 9 Testnet tokenized stock SACs + USDC + XLM.
 * Prices on Testnet are explicitly tagged `priceSource: "testnet_reference"` so UI never
 * misrepresents static Testnet reference prices as live exchange feeds.
 */
export const STELLAR_STOCKS_CATALOG: Omit<StellarStock, "contractId" | "address" | "symbol">[] = [
  {
    chain: "stellar",
    code: "AAPL",
    name: "Apple Inc.",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "228.50",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "NVDA",
    name: "NVIDIA Corp",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "142.20",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "TSLA",
    name: "Tesla, Inc.",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "248.80",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "MSFT",
    name: "Microsoft Corp",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "418.30",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "AMZN",
    name: "Amazon.com Inc.",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "186.40",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "GOOGL",
    name: "Alphabet Inc.",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "167.10",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "META",
    name: "Meta Platforms Inc.",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "589.60",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "SPY",
    name: "SPDR S&P 500 ETF",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "572.30",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "QQQ",
    name: "Invesco QQQ Trust",
    issuer: STELLAR_TESTNET_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "488.90",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "USDC",
    name: "USD Coin",
    issuer: STELLAR_TESTNET_USDC_ISSUER,
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "1.00",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
  {
    chain: "stellar",
    code: "XLM",
    name: "Stellar Lumens",
    issuer: "",
    decimals: 7,
    uiMultiplier: "10000000",
    priceUsd: "0.10",
    priceSource: "testnet_reference",
    market: { open: true, reasonCode: null, reasonMsg: null, nextOpenTime: null },
    logoUrl: null,
  },
];

export function getStellarStocks(networkPassphrase: string): StellarStock[] {
  return STELLAR_STOCKS_CATALOG.filter((item) => item.code !== "USDC" && item.code !== "XLM").map((item) => {
    const asset = new Asset(item.code, item.issuer);
    let contractId = "";
    try {
      contractId = asset.contractId(networkPassphrase);
    } catch {
      contractId = item.code;
    }
    return {
      ...item,
      address: contractId,
      symbol: item.code,
      contractId,
    };
  });
}

export function getAllStellarCatalogAssets(networkPassphrase: string): StellarStock[] {
  return STELLAR_STOCKS_CATALOG.map((item) => {
    const asset = item.code === "XLM" ? Asset.native() : new Asset(item.code, item.issuer);
    let contractId = "";
    try {
      contractId = asset.contractId(networkPassphrase);
    } catch {
      contractId = item.code;
    }
    return {
      ...item,
      address: contractId,
      symbol: item.code,
      contractId,
    };
  });
}

export function findStellarStock(code: string, networkPassphrase: string): StellarStock | undefined {
  if (!code || typeof code !== "string") return undefined;
  const raw = code.trim();
  if (raw.length === 0) return undefined;

  const strippedPair = raw.replace(/\/(USDC|XLM)$/i, "").replace(/-(USDC|XLM)$/i, "");
  const normalized = strippedPair.toUpperCase();
  const allAssets = getAllStellarCatalogAssets(networkPassphrase);

  return allAssets.find(
    (s) =>
      s.code.toUpperCase() === normalized ||
      s.symbol.toUpperCase() === normalized ||
      s.contractId.toUpperCase() === normalized ||
      s.address.toUpperCase() === normalized,
  );
}
