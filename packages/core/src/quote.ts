import { z } from "zod";
import { checkEligibility } from "./eligibility.js";
import { handleStellarQuote, type StellarQuoteResponse } from "./quote-stellar.js";
import { TESTNET_PASSPHRASE } from "./trade-stellar.js";

export type EligibilityContext = { country?: string | null; region?: string | null };

export const MIN_GIFT_USD = 1;
export const MAX_GIFT_USD = 1_000_000_000;

export type QuoteErrorCode =
  | "bad_request"
  | "bad_stock"
  | "bad_wallet"
  | "bad_amount"
  | "amount_too_small"
  | "amount_too_large"
  | "restricted_place"
  | "unknown_place"
  | "not_listed";

export type UnifiedQuoteResponse =
  | StellarQuoteResponse
  | { status: number; body: { ok: false; error: QuoteErrorCode } };

const bodySchema = z.strictObject({
  stock: z.string().min(1).max(64),
  usdAmount: z.string().min(1).max(40),
  wallet: z.string().min(1).max(64),
  chain: z.literal("stellar").optional(),
});

export async function handleQuote(
  deps: {
    devAllowUnknownCountry?: boolean;
    stellarPassphrase?: string;
  },
  body: unknown,
  ctx: EligibilityContext,
): Promise<UnifiedQuoteResponse> {
  const elig = checkEligibility({ ...ctx, devAllowUnknown: deps.devAllowUnknownCountry }, true);
  if (!elig.ok) {
    return { status: 403, body: { ok: false, error: elig.reason === "no_declaration" ? "restricted_place" : elig.reason } };
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { ok: false, error: "bad_request" } };
  }

  return handleStellarQuote({
    stock: parsed.data.stock,
    usdAmount: parsed.data.usdAmount,
    wallet: parsed.data.wallet,
    networkPassphrase: deps.stellarPassphrase ?? process.env.STELLAR_NETWORK_PASSPHRASE ?? TESTNET_PASSPHRASE,
  });
}
