import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";
import { checkEligibility } from "./eligibility.js";
import { parseGiftId } from "./gift.js";

export type EligibilityContext = { country?: string | null; region?: string | null };

export type ClaimErrorCode =
  | "bad_request"
  | "bad_gift_id"
  | "bad_recipient"
  | "bad_signature"
  | "no_declaration"
  | "restricted_place"
  | "unknown_place"
  | "gift_not_open"
  | "gift_expired"
  | "claim_refused"
  | "relayer_unavailable"
  | "relayer_not_configured";

export type ClaimValidationResponse =
  | { status: 200; body: { ok: true; giftId: string; recipient: string; signature: string } }
  | { status: number; body: { ok: false; error: ClaimErrorCode } };

const claimBodySchema = z.object({
  giftId: z.union([z.string(), z.number()]).transform(String),
  recipient: z.string().min(1).max(64),
  signature: z.string().min(1).max(140),
  declaration: z.boolean().optional(),
  chain: z.literal("stellar").optional(),
});

/**
 * Validates an incoming Stellar gasless claim request before on-chain signature verification
 * and relayer submission.
 */
export async function handleClaim(
  deps: { devAllowUnknownCountry?: boolean },
  body: unknown,
  ctx: EligibilityContext,
): Promise<ClaimValidationResponse> {
  const elig = checkEligibility({ ...ctx, devAllowUnknown: deps.devAllowUnknownCountry }, true);
  if (!elig.ok) {
    return { status: 403, body: { ok: false, error: elig.reason } };
  }

  const parsed = claimBodySchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { ok: false, error: "bad_request" } };
  }

  if (parsed.data.declaration === false) {
    return { status: 400, body: { ok: false, error: "no_declaration" } };
  }

  let giftId: bigint;
  try {
    giftId = parseGiftId(parsed.data.giftId);
  } catch {
    return { status: 400, body: { ok: false, error: "bad_gift_id" } };
  }

  const { recipient } = parsed.data;
  if (!StrKey.isValidEd25519PublicKey(recipient) && !StrKey.isValidContract(recipient)) {
    return { status: 400, body: { ok: false, error: "bad_recipient" } };
  }

  const cleanSig = parsed.data.signature.startsWith("0x")
    ? parsed.data.signature.slice(2)
    : parsed.data.signature;
  if (!/^[0-9a-fA-F]{128}$/.test(cleanSig)) {
    return { status: 400, body: { ok: false, error: "bad_signature" } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      giftId: giftId.toString(),
      recipient,
      signature: cleanSig.toLowerCase(),
    },
  };
}
