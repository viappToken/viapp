import { buildVenueQuotesForStock, fetchLiveMultiVenuePrices, type VenueQuote } from "./multi-venue.js";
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
  const baseStocks = getStellarStocks(passphrase);

  const live = opts?.skipLiveFetch
    ? { baseUsd: {}, solanaUsd: {} }
    : await fetchLiveMultiVenuePrices();

  let anyLive = false;
  const stocks: MultiVenueStock[] = baseStocks.map((s) => {
    const venues = buildVenueQuotesForStock(s.code, s.contractId, s.priceUsd, live);
    const liveVenue = venues.find((v) => v.isLive);
    if (liveVenue) anyLive = true;
    return {
      ...s,
      priceUsd: liveVenue?.priceUsd ?? s.priceUsd,
      priceSource: liveVenue ? "reflector_oracle" : "testnet_reference",
      venues,
    };
  });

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
