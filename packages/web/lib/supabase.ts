/**
 * Lightweight, zero-dependency Supabase PostgREST client for ViApp.
 * Powers live editable email templates (`email_templates`), persistent cross-device
 * stock gift history (`stock_gifts`), and pinned Share Certificate NFTs (`certificate_nfts`).
 * NEVER stores private claim keys.
 */

export type EmailTemplateRow = {
  slug: string;
  subject_template: string;
  kicker: string;
  cta_label: string;
  steps_heading: string;
  step_1: string;
  step_2: string;
  step_3: string;
  footer_note: string;
};

export type StockGiftRow = {
  id?: string;
  gift_id?: string | null;
  sender_address?: string | null;
  recipient_email?: string | null;
  recipient_wallet?: string | null;
  delivery_mode: "email" | "wallet";
  destination_chain: "base_mainnet" | "solana_xstocks";
  stock_symbol: string;
  stock_name: string;
  shares: string;
  amount_usd: string;
  claimable_days: number;
  stellar_tx_hash?: string | null;
  resend_email_id?: string | null;
  status?: "open" | "claimed" | "refunded" | "email_sent";
  created_at?: string;
};

export type CertificateNftRow = {
  id?: string;
  serial: string;
  owner_wallet?: string | null;
  holding: string;
  shares: string;
  worth?: string | null;
  venue_label: string;
  claimable_label: string;
  svg_cid: string;
  metadata_cid: string;
  gateway_url: string;
  sha256: string;
  created_at?: string;
};

function getConfig(): { url: string; key: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getConfig() !== null;
}

function headersFor(key: string, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
    "Content-Type": "application/json",
    ...extra,
  };
}

export async function fetchEmailTemplate(slug = "stock_gift"): Promise<EmailTemplateRow | null> {
  const cfg = getConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/email_templates?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`,
      { headers: headersFor(cfg.key), signal: AbortSignal.timeout(4_500), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as EmailTemplateRow[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function recordStockGift(row: StockGiftRow): Promise<boolean> {
  const cfg = getConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/stock_gifts`, {
      method: "POST",
      headers: headersFor(cfg.key, { Prefer: "return=minimal" }),
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(4_500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function recordCertificateNft(row: CertificateNftRow): Promise<boolean> {
  const cfg = getConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/certificate_nfts?on_conflict=svg_cid`, {
      method: "POST",
      headers: headersFor(cfg.key, { Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(4_500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchAccountHistoryFromSupabase(address: string): Promise<{
  gifts: StockGiftRow[];
  certificates: CertificateNftRow[];
}> {
  const cfg = getConfig();
  if (!cfg) return { gifts: [], certificates: [] };
  const enc = encodeURIComponent(address);
  try {
    const [gRes, cRes] = await Promise.all([
      fetch(
        `${cfg.url}/rest/v1/stock_gifts?or=(sender_address.eq.${enc},recipient_wallet.eq.${enc})&order=created_at.desc&limit=50`,
        { headers: headersFor(cfg.key), signal: AbortSignal.timeout(4_500), cache: "no-store" },
      ),
      fetch(
        `${cfg.url}/rest/v1/certificate_nfts?owner_wallet=eq.${enc}&order=created_at.desc&limit=50`,
        { headers: headersFor(cfg.key), signal: AbortSignal.timeout(4_500), cache: "no-store" },
      ),
    ]);
    const gifts = gRes.ok ? ((await gRes.json()) as StockGiftRow[]) : [];
    const certificates = cRes.ok ? ((await cRes.json()) as CertificateNftRow[]) : [];
    return { gifts, certificates };
  } catch {
    return { gifts: [], certificates: [] };
  }
}
