export type FinalState = "Claimed" | "Refunded";

export type StoredLink = {
  giftId: string;
  link: string | null;
  symbol: string;
  createdAt: number;
  final?: FinalState;
};

const LINKS_PREFIX = "viapp:stellar:links:";
const PROBE_KEY = "viapp:probe";

function linksKey(sender: string): string {
  return `${LINKS_PREFIX}${sender}`;
}

function area(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function storageWorks(): boolean {
  const global = globalThis as { __viappStorageBlocked?: boolean };
  if (global.__viappStorageBlocked === true) return false;
  try {
    const storage = area();
    if (storage === null) return false;
    storage.setItem(PROBE_KEY, "1");
    const same = storage.getItem(PROBE_KEY) === "1";
    storage.removeItem(PROBE_KEY);
    return same;
  } catch {
    return false;
  }
}

let checked: boolean | null = null;
export function storageChecked(): boolean {
  checked ??= storageWorks();
  return checked;
}

export function listLinks(sender: string): StoredLink[] {
  try {
    const storage = area();
    if (!storage) return [];
    const raw = storage.getItem(linksKey(sender));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is StoredLink =>
        typeof x === "object" &&
        x !== null &&
        typeof (x as StoredLink).giftId === "string" &&
        typeof (x as StoredLink).symbol === "string",
    );
  } catch {
    return [];
  }
}

export function addLink(sender: string, entry: StoredLink): void {
  const storage = area();
  if (!storage) return;
  const current = listLinks(sender).filter((e) => e.giftId !== entry.giftId);
  current.unshift(entry);
  try {
    storage.setItem(linksKey(sender), JSON.stringify(current.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}
