import type { EmailTemplateRow } from "./supabase";

export type RenderGiftEmailParams = {
  stockName: string;
  symbol: string;
  shares: string;
  amountUsd: string;
  chainLabel: string;
  claimableDays: number;
  claimLink: string;
  note?: string;
  serial?: string;
};

const DEFAULT_TEMPLATE: EmailTemplateRow = {
  slug: "stock_gift",
  subject_template: "A {{stock_name}} share gift is waiting for you",
  kicker: "VIAPP SHARE GIFT",
  cta_label: "Claim Shares & Certificate",
  steps_heading: "How to receive your gift",
  step_1: "Open the button above before the claim window closes.",
  step_2: "Connect a {{chain_label}} wallet — zero network fees to claim.",
  step_3: "Receive your {{symbol}} shares and save the certificate as SVG, PDF, or IPFS NFT.",
  footer_note: "Verify any certificate independently at web-rust-three-93.vercel.app/verify",
};

function interpolate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? "");
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Renders a concise, zero-repetition gift email using the live editable template from Supabase.
 * Each key detail (shares, value, network, days claimable, personal note) appears ONCE inside
 * the maroon-and-gold Share Certificate, followed directly by the CTA and a clean 3-line guide.
 */
export function renderStockGiftEmail(
  params: RenderGiftEmailParams,
  template?: EmailTemplateRow | null,
): { subject: string; plainText: string; html: string; templateSource: "supabase" | "default" } {
  const tpl = template ?? DEFAULT_TEMPLATE;
  const vars: Record<string, string> = {
    stock_name: params.stockName,
    symbol: params.symbol,
    shares: params.shares,
    amount_usd: params.amountUsd,
    chain_label: params.chainLabel,
    claimable_days: String(params.claimableDays),
  };

  const subject = interpolate(tpl.subject_template, vars);
  const step1 = interpolate(tpl.step_1, vars);
  const step2 = interpolate(tpl.step_2, vars);
  const step3 = interpolate(tpl.step_3, vars);
  const noteClean = (params.note ?? "").trim();

  const plainText = [
    `${params.shares} shares of ${params.stockName} (${params.symbol}) — Worth $${params.amountUsd}`,
    `Network: ${params.chainLabel} · Claimable for ${params.claimableDays} days`,
    noteClean ? `Note: "${noteClean}"` : "",
    `\nClaim link:\n${params.claimLink}`,
    `\n${tpl.steps_heading}:`,
    `1. ${step1}`,
    `2. ${step2}`,
    `3. ${step3}`,
    `\n${tpl.footer_note}`,
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
  <div style="background:#0B0B0D;padding:28px 16px;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;color:#F4F4F5;">
    <div style="max-width:540px;margin:0 auto;background:#121215;border:1px solid rgba(255,255,255,0.09);border-radius:12px;overflow:hidden;">
      <div style="padding:16px 22px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;justify-content:space-between;align-items:center;">
        <span style="font-family:Georgia,serif;font-size:19px;font-weight:700;color:#F4F4F5;">viapp</span>
        <span style="font-family:monospace;font-size:11px;letter-spacing:0.12em;color:#C9A45C;">${esc(tpl.kicker)}</span>
      </div>

      <div style="padding:20px 22px 18px;">
        <div style="background:#4A121B;border:1.5px solid #C9A45C;border-radius:10px;padding:10px;">
          <div style="border:1px solid rgba(201,164,92,0.45);border-radius:6px;padding:18px 14px;text-align:center;">
            <div style="font-family:monospace;font-size:10px;letter-spacing:0.14em;color:#D8C5A3;margin-bottom:8px;">
              ${esc(params.chainLabel.toUpperCase())} · ${esc(params.symbol)}
            </div>
            <div style="font-family:Georgia,serif;font-size:32px;font-weight:900;color:#F6EFE6;line-height:1.1;margin-bottom:4px;">
              ${esc(params.shares)}
            </div>
            <div style="font-family:monospace;font-size:11px;letter-spacing:0.14em;color:#F6EFE6;margin-bottom:6px;">
              SHARES OF ${esc(params.stockName.toUpperCase())}
            </div>
            <div style="font-family:monospace;font-size:10px;letter-spacing:0.12em;color:#C9A45C;font-weight:700;">
              WORTH $${esc(params.amountUsd)} · CLAIMABLE FOR ${params.claimableDays} DAYS
            </div>
            ${
              noteClean
                ? `<div style="font-family:Georgia,serif;font-style:italic;font-size:13px;color:#E6D3AB;margin-top:12px;padding-top:10px;border-top:1px solid rgba(201,164,92,0.28);">"${esc(noteClean)}"</div>`
                : ""
            }
          </div>
        </div>
      </div>

      <div style="padding:0 22px 20px;text-align:center;">
        <a href="${esc(params.claimLink)}" style="display:block;padding:12px 18px;background:#C9A45C;color:#111113;font-weight:700;font-size:14px;text-decoration:none;border-radius:8px;">
          ${esc(tpl.cta_label)}
        </a>
      </div>

      <div style="padding:0 22px 22px;">
        <div style="background:#0B0B0D;border:1px solid rgba(255,255,255,0.08);border-radius:8px;padding:14px 16px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;color:#9CA3AF;text-transform:uppercase;margin-bottom:8px;">
            ${esc(tpl.steps_heading)}
          </div>
          <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;color:#D4D4D8;">
            <li>${esc(step1)}</li>
            <li>${esc(step2)}</li>
            <li>${esc(step3)}</li>
          </ol>
        </div>
      </div>

      <div style="padding:12px 22px;border-top:1px solid rgba(255,255,255,0.08);text-align:center;font-size:11px;color:#71717A;">
        ${esc(tpl.footer_note)}
      </div>
    </div>
  </div>`;

  return {
    subject,
    plainText,
    html,
    templateSource: template ? "supabase" : "default",
  };
}
