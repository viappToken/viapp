import { useSyncExternalStore } from "react";

export type VenueOption = {
  venue: "base_mainnet" | "solana_xstocks" | "stellar_coming_soon";
  label: string;
  ticker: string;
  chainName: string;
  mintOrContract: string;
  priceUsd: string;
  isLive: boolean;
  status: "active" | "coming_soon";
};

export type Stock = {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  priceUsd: number | null;
  priceSource: "reflector_oracle" | "live_multi_venue" | "testnet_reference";
  market: { open: boolean | null; nextOpenTime: number | null };
  logoUrl: string | null;
  venues?: VenueOption[];
};

export type StocksState =
  | { status: "loading" }
  | { status: "ready"; stocks: readonly Stock[]; priceSource: "reflector_oracle" | "live_multi_venue" | "testnet_reference" }
  | { status: "failed" };

type ShareFigure = { state: "loading" } | { state: "ready"; text: string } | { state: "hidden" };

const LOADING: StocksState = { status: "loading" };
const FAILED: StocksState = { status: "failed" };
const REQUEST_TIMEOUT_MS = 20_000;
const RETRY_DELAY_MS = 5_000;
const SHARE_SYMBOL = "NVDA";
const NAME_SUFFIXES = [" Corporation", " Platforms Inc.", " Platforms", " Corp", " Inc.", " Inc"];

let currentState: StocksState = LOADING;
const listeners = new Set<() => void>();
let started = false;

function publish(next: StocksState): void {
  currentState = next;
  listeners.forEach((listener) => listener());
}

function safeLogo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function isValidAssetId(address: unknown): address is string {
  if (typeof address !== "string" || address.length < 16) return false;
  return (
    ((address.startsWith("C") || address.startsWith("G")) && address.length === 56) ||
    /^0x[a-fA-F0-9]{40}$/.test(address) ||
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
  );
}

function parseStocks(body: unknown): { stocks: Stock[]; priceSource: "reflector_oracle" | "live_multi_venue" | "testnet_reference" } | null {
  if (typeof body !== "object" || body === null) return null;
  const raw = body as { stocks?: unknown; priceSource?: unknown };
  if (!Array.isArray(raw.stocks)) return null;
  const topSource =
    raw.priceSource === "live_multi_venue"
      ? "live_multi_venue"
      : raw.priceSource === "reflector_oracle"
        ? "reflector_oracle"
        : "testnet_reference";
  const stocks: Stock[] = [];
  for (const row of raw.stocks as unknown[]) {
    if (typeof row !== "object" || row === null) continue;
    const { address, contractId, symbol, code, name, decimals, priceUsd, priceSource, market, logoUrl, venues } =
      row as Record<string, unknown>;
    const resolvedAddress =
      typeof address === "string" && address.length > 0
        ? address
        : typeof contractId === "string"
          ? contractId
          : null;
    if (!resolvedAddress || !isValidAssetId(resolvedAddress)) continue;
    const resolvedSymbol = typeof symbol === "string" ? symbol : typeof code === "string" ? code : null;
    if (!resolvedSymbol || typeof name !== "string") continue;
    if (typeof decimals !== "number" || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) continue;
    const price = typeof priceUsd === "string" ? Number(priceUsd) : typeof priceUsd === "number" ? priceUsd : Number.NaN;
    const { open, nextOpenTime } = (typeof market === "object" && market !== null ? market : {}) as Record<string, unknown>;
    stocks.push({
      address: resolvedAddress,
      symbol: resolvedSymbol,
      name,
      decimals,
      priceUsd: Number.isFinite(price) && price > 0 ? price : null,
      priceSource:
        priceSource === "live_multi_venue"
          ? "live_multi_venue"
          : priceSource === "reflector_oracle"
            ? "reflector_oracle"
            : topSource,
      market: {
        open: typeof open === "boolean" ? open : true,
        nextOpenTime: typeof nextOpenTime === "number" && Number.isFinite(nextOpenTime) && nextOpenTime > 0 ? nextOpenTime : null,
      },
      logoUrl: safeLogo(logoUrl),
      venues: Array.isArray(venues) ? (venues as VenueOption[]) : undefined,
    });
  }
  return { stocks, priceSource: topSource };
}

async function fetchStocks(): Promise<{ stocks: Stock[]; priceSource: "reflector_oracle" | "live_multi_venue" | "testnet_reference" } | null> {
  try {
    const response = await fetch("/api/stocks", {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return parseStocks(await response.json());
  } catch {
    return null;
  }
}

async function loadStocks(): Promise<void> {
  let result = await fetchStocks();
  if (result === null) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    result = await fetchStocks();
  }
  publish(result === null ? FAILED : { status: "ready", stocks: result.stocks, priceSource: result.priceSource });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) {
    started = true;
    void loadStocks();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useStocks(_chain?: "stellar"): StocksState {
  return useSyncExternalStore(subscribe, () => currentState, () => LOADING);
}

export function displayName(name: string): string {
  for (const suffix of NAME_SUFFIXES) {
    if (name.endsWith(suffix)) return name.slice(0, -suffix.length);
  }
  return name;
}

export function tickerEntries(stocks: readonly Stock[]): { symbol: string; name: string; price: string }[] {
  return stocks
    .filter((stock): stock is Stock & { priceUsd: number } => stock.priceUsd !== null)
    .map((stock) => ({
      symbol: stock.symbol,
      name: displayName(stock.name),
      price: stock.priceUsd.toFixed(2),
    }));
}

export function formatShares(shares: string): string {
  const num = Number(shares);
  if (!Number.isFinite(num)) return shares;
  return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
}

export function useShareFigure(usdAmount: number): ShareFigure {
  const state = useStocks();
  if (state.status === "loading") return { state: "loading" };
  if (state.status === "failed") return { state: "hidden" };
  const target = state.stocks.find((s) => s.symbol === SHARE_SYMBOL) ?? state.stocks[0];
  if (!target || target.priceUsd === null) return { state: "hidden" };
  return { state: "ready", text: (usdAmount / target.priceUsd).toFixed(4) };
}
