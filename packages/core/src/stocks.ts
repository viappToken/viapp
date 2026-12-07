import {
  buildVenueQuotesForStock,
  fetchLiveMultiVenuePrices,
  MULTI_VENUE_EQUITY_MAP,
  type VenueQuote,
} from "./multi-venue.js";
import { getStellarStocks, type StellarStock } from "./stocks-stellar.js";
import { TESTNET_PASSPHRASE } from "./trade-stellar.js";

export type MultiVenueStock = StellarStock & {
  venues: VenueQuote[];
};

export type StocksResponse = {
  status: 200;
  body: {
    chain: "stellar";
    network: "testnet" | "mainnet";
    priceSource: "testnet_reference" | "live_multi_venue";
    stocks: MultiVenueStock[];
    asOf: number;
  };
};

export function clipText(value: unknown, maxLen = 64): string | null {
  if (typeof value !== "string") return null;
  return Array.from(value.slice(0, maxLen * 4)).slice(0, maxLen).join("");
}

export async function handleStocks(opts?: {
  networkPassphrase?: string;
  skipLiveFetch?: boolean;
}): Promise<StocksResponse> {
  const passphrase = opts?.networkPassphrase ?? process.env.STELLAR_NETWORK_PASSPHRASE ?? TESTNET_PASSPHRASE;
  const isMainnet = passphrase.startsWith("Public Global Stellar Network");
  const stellarStocks = getStellarStocks(passphrase);
  const stellarByCode = new Map(stellarStocks.map((s) => [s.code.toUpperCase(), s]));

  const live = opts?.skipLiveFetch
    ? { baseUsd: {}, solanaUsd: {} }
    : await fetchLiveMultiVenuePrices();

  let anyLive = false;
  const stocks: MultiVenueStock[] = [];

  for (const [code, meta] of Object.entries(MULTI_VENUE_EQUITY_MAP)) {
    const existing = stellarByCode.get(code);
    const venues = buildVenueQuotesForStock(
      code,
      existing?.contractId ?? null,
      existing?.priceUsd ?? meta.referenceUsd,
      live,
    );
    const liveVenue = venues.find((v) => v.isLive);
    if (liveVenue) anyLive = true;

    if (existing) {
      stocks.push({
        ...existing,
        priceUsd: liveVenue?.priceUsd ?? existing.priceUsd,
        priceSource: liveVenue ? "reflector_oracle" : "testnet_reference",
        venues,
      });
    } else {
      const primaryAddr = meta.base?.contract ?? meta.solana?.mint ?? code;
      stocks.push({
        code,
        symbol: code,
        name: meta.name,
        issuer: primaryAddr,
        contractId: primaryAddr,
        decimals: 7,
        priceUsd: liveVenue?.priceUsd ?? meta.referenceUsd,
        priceSource: liveVenue ? "reflector_oracle" : "testnet_reference",
        market: { open: true, nextOpenTime: null },
        venues,
      });
    }
  }

  return {
    status: 200,
    body: {
      chain: "stellar",
      network: isMainnet ? "mainnet" : "testnet",
      priceSource: anyLive ? "live_multi_venue" : "testnet_reference",
      stocks,
      asOf: Date.now(),
    },
  };
}
