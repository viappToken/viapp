export function shortHex(value: string): string {
  return value.length > 14 ? `${value.slice(0, 6)}...${value.slice(-4)}` : value;
}

/** Formats a raw stroop/token integer without rounding up. */
export function truncateUnits(value: bigint, decimals: number, places: number): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const factor = 10n ** BigInt(decimals);
  const whole = abs / factor;
  const frac = (abs % factor).toString().padStart(decimals, "0");
  const sign = negative ? "-" : "";
  return places === 0 ? `${sign}${whole}` : `${sign}${whole}.${frac.padEnd(places, "0").slice(0, places)}`;
}

const encoder = new TextEncoder();

export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

export function clipToBytes(text: string, maxBytes: number): string {
  if (byteLength(text) <= maxBytes) return text;
  let out = "";
  let used = 0;
  for (const char of text) {
    const size = byteLength(char);
    if (used + size > maxBytes) break;
    out += char;
    used += size;
  }
  return out;
}

export function acceptAmountText(text: string, max?: number): string | null {
  if (text === "") return "";
  if (!/^\d{0,12}(\.\d{0,2})?$/.test(text)) return null;
  if (text === ".") return "0.";
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  if (typeof max === "number" && Number.isFinite(max) && value > max) return null;
  return text;
}

export function cleanAmount(text: string): string {
  const trimmed = text.endsWith(".") ? text.slice(0, -1) : text;
  const [whole = "0", fraction] = trimmed.split(".");
  const wholeClean = whole.replace(/^0+(?=\d)/, "") || "0";
  return fraction === undefined || fraction === "" ? wholeClean : `${wholeClean}.${fraction}`;
}

export function usd(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function opensText(nextOpenTime: number | null, now: Date): string {
  if (nextOpenTime === null) return "CLOSED";
  const opens = new Date(nextOpenTime < 100_000_000_000 ? nextOpenTime * 1000 : nextOpenTime);
  if (Number.isNaN(opens.getTime())) return "CLOSED";
  const time = opens.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  const today = opens.toDateString() === now.toDateString();
  const weekday = opens.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  return today ? `OPENS ${time}` : `OPENS ${weekday} ${time}`;
}
