"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { VMark } from "@/components/hero/VMark";
import "./nav.css";

/**
 * Persistent top navigation bar across all pages:
 * viapp | Send Gift | My Shares | Verify | Docs | CTA
 */
export function SiteNav({ page = "landing" }: { page?: "landing" | "send" | "home" | "shares" }) {
  const onSend = page === "send" || page === "home" || page === "shares";
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const sheetId = useId();
  const brand = (
    <>
      <VMark width={18} />
      <span className="site-wordmark">viapp</span>
    </>
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (sheet.current?.contains(target) || button.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <nav className="site-nav" aria-label="Main">
      {onSend ? (
        <Link className="site-brand site-brand-link" href="/" aria-label="viapp, home">
          {brand}
        </Link>
      ) : (
        <div className="site-brand">{brand}</div>
      )}
      <div className="site-nav-right">
        <div className="site-links">
          <Link className="site-link" href="/send" prefetch={false}>
            Send Gift
          </Link>
          <Link className="site-link" href="/shares" prefetch={false}>
            My Shares
          </Link>
          <Link className="site-link" href="/verify" prefetch={false}>
            Verify
          </Link>
          <Link className="site-link" href="/docs" prefetch={false}>
            Docs
          </Link>
        </div>
        <button
          type="button"
          className="site-menu-button"
          ref={button}
          aria-expanded={open}
          aria-controls={sheetId}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="site-menu-label">{open ? "CLOSE" : "MENU"}</span>
        </button>
        {page === "send" ? null : (
          <Link className="site-nav-cta" href="/send" prefetch={false}>
            Send a gift
          </Link>
        )}
      </div>
      <div className="site-sheet" id={sheetId} ref={sheet} hidden={!open}>
        <Link className="site-sheet-link" href="/send" prefetch={false} onClick={close}>
          <span className="site-sheet-label">Send Gift</span>
        </Link>
        <Link className="site-sheet-link" href="/shares" prefetch={false} onClick={close}>
          <span className="site-sheet-label">My Shares &amp; Certificates</span>
        </Link>
        <Link className="site-sheet-link" href="/verify" prefetch={false} onClick={close}>
          <span className="site-sheet-label">Verify</span>
        </Link>
        <Link className="site-sheet-link" href="/docs" prefetch={false} onClick={close}>
          <span className="site-sheet-label">Docs</span>
        </Link>
        {onSend ? (
          <Link className="site-sheet-link" href="/" prefetch={false} onClick={close}>
            <span className="site-sheet-label">Home</span>
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
