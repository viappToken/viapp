import { readLinkFromLocation } from "@viapp/core/src/client/claim.js";

const STORAGE_PREFIX = "viapp:claim:";

export type ClaimKeyResult = { key: string | null; storageBlocked: boolean };

const answers = new Map<string, ClaimKeyResult>();

export function takeClaimKey(id: string): ClaimKeyResult {
  const known = answers.get(id);
  if (known !== undefined) return known;

  let key: string | null = null;
  let storageBlocked = false;
  const link = readLinkFromLocation(window.location.href);
  if (link !== null && link.giftId === BigInt(id)) {
    key = link.claimKey;
    try {
      window.sessionStorage.setItem(STORAGE_PREFIX + id, link.claimKey);
    } catch {
      storageBlocked = true;
    }
  }
  if (window.location.hash !== "") window.history.replaceState(null, "", window.location.pathname);

  if (key === null) {
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(STORAGE_PREFIX + id);
    } catch {
      storageBlocked = true;
    }
    if (stored !== null) {
      key = readLinkFromLocation(`${window.location.origin}/g/stellar/${id}#${stored}`)?.claimKey ?? null;
    }
  }

  const result = { key, storageBlocked };
  answers.set(id, result);
  return result;
}

export function forgetClaimKey(id: string): void {
  answers.set(id, { key: null, storageBlocked: answers.get(id)?.storageBlocked ?? false });
  try {
    window.sessionStorage.removeItem(STORAGE_PREFIX + id);
  } catch {
    // Storage blocked
  }
}
