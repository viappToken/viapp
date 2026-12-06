import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";
import { claimKeyMatches, openNote, parseClaimKey, parseGiftId, parseLink, stellarSignClaim } from "../gift.js";
import { TESTNET_PASSPHRASE } from "../trade-stellar.js";
import { DEFAULT_STELLAR_VAULT_CONTRACT_ID } from "./stellar.js";

export type ClaimFlowErrorCode =
  | "link_damaged"
  | "link_invalid"
  | "bad_input"
  | "declined"
  | "not_found"
  | "server_unreachable"
  | "refused"
  | "unconfirmed"
  | "not_claimed"
  | "chain_unavailable"
  | "unexpected";

export class ClaimFlowError extends Error {
  readonly code: ClaimFlowErrorCode;
  readonly serverCode: string | null;
  constructor(code: ClaimFlowErrorCode, message: string, serverCode: string | null = null) {
    super(message);
    this.name = "ClaimFlowError";
    this.code = code;
    this.serverCode = serverCode;
  }
}

export type GiftView = {
  giftId: bigint;
  state: "Open" | "Claimed" | "Refunded";
  token: string;
  symbol: string;
  name: string;
  decimals: number;
  amountRaw: bigint;
  shares: string;
  expiry: bigint;
  senderCompliant: boolean;
};

export type LoadedGift =
  | { gift: GiftView; note: string | null; keyMatches: true }
  | { gift: null; note: null; keyMatches: false };

export type ViappApi = {
  fetch: typeof globalThis.fetch;
  origin: string;
  vaultContractId?: string;
  networkPassphrase?: string;
};

const GIFT_TIMEOUT_MS = 20_000;
const CLAIM_TIMEOUT_MS = 60_000;

const DAMAGED = "This gift link is damaged. Ask the sender to copy the whole link again.";
const UNREACHABLE = "ViApp's server could not be reached. Your gift is safe; try again in a minute.";

export function readLinkFromLocation(href: string): { giftId: bigint; claimKey: string } | null {
  try {
    const { giftId, claimKey } = parseLink(href);
    return { giftId, claimKey };
  } catch {
    return null;
  }
}

const stellarAddressSchema = z.string().refine(
  (v) => StrKey.isValidEd25519PublicKey(v) || StrKey.isValidContract(v),
  "Invalid Stellar address",
);

const giftStatusSchema = z.object({
  ok: z.literal(true),
  giftId: z.string().regex(/^(0|[1-9][0-9]{0,19})$/),
  state: z.enum(["Open", "Claimed", "Refunded"]),
  token: stellarAddressSchema,
  symbol: z.string().max(64),
  name: z.string().max(64),
  decimals: z.number().int().min(0).max(18),
  amountRaw: z.string().regex(/^(0|[1-9][0-9]{0,38})$/),
  shares: z.string().max(64),
  expiry: z.string().regex(/^(0|[1-9][0-9]{0,19})$/),
  claimKey: stellarAddressSchema,
  sealedNote: z.string().max(2 + 2 * 512).regex(/^0x([0-9a-fA-F]{2})*$/),
  sender: z.string().optional(),
  senderCompliant: z.boolean(),
});

export async function loadGift(deps: ViappApi, giftId: bigint, claimKey: string): Promise<LoadedGift> {
  let id: bigint;
  let key: string;
  try {
    id = parseGiftId(giftId.toString());
    key = parseClaimKey(claimKey);
  } catch {
    throw new ClaimFlowError("link_damaged", DAMAGED);
  }

  let res: Response;
  let body: unknown;
  try {
    res = await deps.fetch(`${deps.origin}/api/gift/${id}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(GIFT_TIMEOUT_MS),
    });
    body = await res.json();
  } catch {
    throw new ClaimFlowError("server_unreachable", UNREACHABLE);
  }

  if (!res.ok) {
    const code = typeof (body as { error?: unknown })?.error === "string" ? (body as { error: string }).error : null;
    if (code === "not_found") throw new ClaimFlowError("not_found", "This gift does not exist.", code);
    if (code === "bad_gift_id") throw new ClaimFlowError("link_damaged", DAMAGED, code);
    if (code === "chain_unavailable") {
      throw new ClaimFlowError("chain_unavailable", "Could not read Stellar Soroban RPC just now.", code);
    }
    throw new ClaimFlowError("refused", "Could not load gift details. Try again in a minute.", code);
  }

  const parsed = giftStatusSchema.safeParse(body);
  if (!parsed.success || parsed.data.giftId !== id.toString()) {
    throw new ClaimFlowError("unexpected", "Unexpected gift response from server.");
  }

  const g = parsed.data;
  if (!claimKeyMatches(key, g.claimKey)) {
    return { gift: null, note: null, keyMatches: false };
  }

  let note: string | null;
  try {
    note = await openNote(key, g.sealedNote as `0x${string}`);
  } catch {
    note = null;
  }

  return {
    gift: {
      giftId: id,
      state: g.state,
      token: g.token,
      symbol: g.symbol,
      name: g.name,
      decimals: g.decimals,
      amountRaw: BigInt(g.amountRaw),
      shares: g.shares,
      expiry: BigInt(g.expiry),
      senderCompliant: g.senderCompliant,
    },
    note,
    keyMatches: true,
  };
}

export async function claimGift(
  deps: ViappApi,
  input: { giftId: bigint; claimKey: string; recipient: string; declaration: boolean },
): Promise<{ txHash: string }> {
  if (!input.declaration) {
    throw new ClaimFlowError("bad_input", "Please confirm the declaration before claiming.");
  }
  if (!StrKey.isValidEd25519PublicKey(input.recipient) && !StrKey.isValidContract(input.recipient)) {
    throw new ClaimFlowError("bad_input", "Recipient must be a valid Stellar address (G... or C...).");
  }

  const id = parseGiftId(input.giftId.toString());
  const key = parseClaimKey(input.claimKey);
  const vaultId = deps.vaultContractId ?? DEFAULT_STELLAR_VAULT_CONTRACT_ID;
  const passphrase = deps.networkPassphrase ?? TESTNET_PASSPHRASE;

  const signature = await stellarSignClaim(key, vaultId, passphrase, id, input.recipient);

  let res: Response;
  let body: unknown;
  try {
    res = await deps.fetch(`${deps.origin}/api/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        chain: "stellar",
        giftId: id.toString(),
        recipient: input.recipient,
        signature,
        declaration: true,
      }),
      signal: AbortSignal.timeout(CLAIM_TIMEOUT_MS),
    });
    body = await res.json();
  } catch {
    throw new ClaimFlowError("server_unreachable", UNREACHABLE);
  }

  if (!res.ok || !(body as { ok?: boolean })?.ok) {
    const code = typeof (body as { error?: unknown })?.error === "string" ? (body as { error: string }).error : null;
    if (code === "relayer_not_configured") {
      throw new ClaimFlowError("refused", "Gasless relayer is not configured on this server yet.", code);
    }
    throw new ClaimFlowError("refused", `Claim refused (${code ?? "unknown"}).`, code);
  }

  const txHash = (body as { txHash?: unknown }).txHash;
  if (typeof txHash !== "string" || txHash.length < 32) {
    throw new ClaimFlowError("unexpected", "Server did not return a valid Stellar transaction hash.");
  }

  return { txHash };
}
