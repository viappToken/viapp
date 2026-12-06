export type GiftStatus = {
  state: "Open" | "Claimed" | "Refunded";
  expiry: number;
  symbol: string;
};

export async function readChainTime(): Promise<number> {
  return Math.floor(Date.now() / 1000);
}

export async function readGiftStatus(giftId: string): Promise<GiftStatus | null> {
  try {
    const res = await fetch(`/api/gift/${encodeURIComponent(giftId)}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; state?: string; expiry?: string; symbol?: string };
    if (!data?.ok || (data.state !== "Open" && data.state !== "Claimed" && data.state !== "Refunded")) {
      return null;
    }
    return {
      state: data.state,
      expiry: Number(data.expiry ?? 0),
      symbol: String(data.symbol ?? "STOCK"),
    };
  } catch {
    return null;
  }
}
