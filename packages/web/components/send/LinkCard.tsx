"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export type WrapProgress = "running" | "done" | "failed";

const nothingToWatch = () => () => undefined;
const BULLETS = "•".repeat(8);

function maskedLink(link: string, giftId: string): string {
  try {
    return `${new URL(link).origin}/g/${giftId}#${BULLETS}`;
  } catch {
    return `/g/${giftId}#${BULLETS}`;
  }
}

export type EmailGiftContext = {
  recipientEmail: string;
  stockName: string;
  symbol: string;
  shares: string;
  amountUsd: string;
  chainLabel: string;
  claimableDays: number;
  note: string;
};

/**
 * The finished gift: private claim link, copy/share buttons, and Email Delivery with 3-step Minting Instructions.
 */
export function LinkCard({
  link,
  giftId,
  wrap,
  wrapMessage,
  onRetryWrap,
  onSendAnother,
  emailContext,
}: {
  link: string;
  giftId: string;
  wrap: WrapProgress;
  wrapMessage: string | null;
  onRetryWrap: () => void;
  onSendAnother: () => void;
  emailContext?: EmailGiftContext | null;
}) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [emailState, setEmailState] = useState<
    | { status: "idle" }
    | { status: "sending" }
    | { status: "sent" }
    | { status: "mailto"; mailtoUrl: string; plainText: string }
    | { status: "error"; message: string }
  >({ status: "idle" });

  const canShare = useSyncExternalStore(
    nothingToWatch,
    () => typeof navigator.share === "function",
    () => false,
  );
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const sendEmailWithInstructions = async () => {
    if (!emailContext) return;
    setEmailState({ status: "sending" });
    try {
      const res = await fetch("/api/gift/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...emailContext,
          claimLink: link,
        }),
      });
      const data = (await res.json()) as
        | { ok: true; mode: "sent" }
        | { ok: true; mode: "mailto_fallback"; mailtoUrl: string; plainText: string }
        | { ok: false; error?: string };
      if (!res.ok || !data.ok) {
        setEmailState({ status: "error", message: data.ok ? "Email error" : data.error ?? "Could not prepare email." });
        return;
      }
      if (data.mode === "sent") {
        setEmailState({ status: "sent" });
      } else {
        setEmailState({ status: "mailto", mailtoUrl: data.mailtoUrl, plainText: data.plainText });
      }
    } catch {
      setEmailState({ status: "error", message: "Network error preparing gift email." });
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShown(true);
    }
  };

  const copyEmailBody = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Ignore
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: "A stock gift for you on ViApp", url: link });
    } catch {
      // Ignore cancel
    }
  };

  return (
    <section className="send-card send-rise" aria-label="Your gift">
      <h2 className="send-card-title">Your gift is ready.</h2>
      <div className="send-field">
        <code className="send-field-text" data-shown={shown ? "true" : undefined}>
          {shown ? link : maskedLink(link, giftId)}
        </code>
        <button type="button" className="send-link send-link-small" onClick={() => setShown((value) => !value)} aria-pressed={shown}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      <div className="send-card-actions">
        <button type="button" className="send-primary" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy link"}
        </button>
        {canShare ? (
          <button type="button" className="send-secondary" onClick={() => void share()}>
            Share
          </button>
        ) : null}
      </div>

      {/* Email Delivery with 3-Step Minting Instructions */}
      {emailContext ? (
        <div
          style={{
            marginTop: 16,
            padding: 14,
            borderRadius: 10,
            border: "1px solid rgba(212, 175, 106, 0.3)",
            background: "rgba(74, 18, 27, 0.25)",
          }}
        >
          <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 700, color: "var(--gold, #d4af6a)" }}>
            EMAIL GIFT + MINT INSTRUCTIONS TO {emailContext.recipientEmail}
          </p>
          {emailState.status === "idle" ? (
            <button
              type="button"
              className="send-secondary"
              onClick={() => void sendEmailWithInstructions()}
            >
              Send Email with Claim &amp; Mint Guide
            </button>
          ) : emailState.status === "sending" ? (
            <p style={{ margin: 0, fontSize: 13 }}>Preparing gift email...</p>
          ) : emailState.status === "sent" ? (
            <p style={{ margin: 0, fontSize: 13, color: "#86efac" }}>
              ✓ Gift email with claim link and 3-step Certificate NFT minting instructions sent to {emailContext.recipientEmail}.
            </p>
          ) : emailState.status === "mailto" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <a
                href={emailState.mailtoUrl}
                className="send-primary"
                style={{ textDecoration: "none" }}
              >
                Open in Your Email App (Pre-Filled)
              </a>
              <button
                type="button"
                className="send-secondary"
                onClick={() => void copyEmailBody(emailState.plainText)}
              >
                {copiedEmail ? "Copied Email & Mint Guide" : "Copy Email + Mint Instructions"}
              </button>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: "#fca5a5" }}>{emailState.message}</p>
          )}
        </div>
      ) : null}

      <p className="send-warning">Anyone with this link can open the gift. Send it only to your recipient.</p>
      <div role="status" aria-live="polite">
        {wrap === "running" ? <p className="send-warning">Finalizing your gift...</p> : null}
        {wrap === "failed" ? (
          <div className="send-wrapfail">
            <p className="send-warning">Your link is saved, but gift wrap did not complete yet.</p>
            {wrapMessage === null ? null : <p className="send-warning">{wrapMessage}</p>}
            <button type="button" className="send-secondary send-secondary-inline" onClick={onRetryWrap}>
              Try again
            </button>
          </div>
        ) : null}
      </div>
      {wrap === "done" ? (
        <button type="button" className="send-link" onClick={onSendAnother}>
          Send another gift
        </button>
      ) : null}
    </section>
  );
}
