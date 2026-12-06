"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { VMark } from "@/components/hero/VMark";
import "./nav.css";

const NAV_ITEMS = [
  { href: "/send", label: "Send Gift" },
  { href: "/shares", label: "My Shares" },
  { href: "/verify", label: "Verify" },
  { href: "/docs", label: "Docs" },
] as const;

/**
 * Centered top navigation bar with clear, readable menu text and an accessible dropdown menu.
 */
export function SiteNav({ page = "landing" }: { page?: "landing" | "send" | "home" | "shares" }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const sheetId = useId();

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
    <header className="site-nav-wrap">
      <nav className="site-nav" aria-label="Main">
        <Link className="site-brand site-brand-link" href="/" aria-label="viapp, home">
          <VMark width={22} />
          <span className="site-wordmark">viapp</span>
        </Link>

        <div className="site-links">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || (item.href === "/send" && page === "send");
            return (
              <Link
                key={item.href}
                className={`site-link${active ? " site-link-active" : ""}`}
                href={item.href}
                prefetch={false}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <div className="site-nav-right">
          {page === "send" ? (
            <Link className="site-nav-cta" href="/shares" prefetch={false}>
              My Shares
            </Link>
          ) : (
            <Link className="site-nav-cta" href="/send" prefetch={false}>
              Send Gift
            </Link>
          )}
          <button
            type="button"
            className="site-menu-button"
            ref={button}
            aria-expanded={open}
            aria-controls={sheetId}
            onClick={() => setOpen((current) => !current)}
          >
            <span className="site-menu-label">{open ? "Close" : "Menu"}</span>
            <svg
              className={`site-menu-chevron${open ? " site-menu-chevron-open" : ""}`}
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 5.25L7 9.25L11 5.25"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <div className="site-sheet" id={sheetId} ref={sheet} hidden={!open}>
          <div className="site-sheet-inner">
            <Link className="site-sheet-link" href="/" prefetch={false} onClick={close}>
              <span>Home</span>
              <span className="site-sheet-hint">Overview</span>
            </Link>
            <Link className="site-sheet-link" href="/send" prefetch={false} onClick={close}>
              <span>Send a Stock Gift</span>
              <span className="site-sheet-hint">XLM / USDC → Base &amp; Solana</span>
            </Link>
            <Link className="site-sheet-link" href="/shares" prefetch={false} onClick={close}>
              <span>My Shares &amp; Certificates</span>
              <span className="site-sheet-hint">Portfolio + NFTs</span>
            </Link>
            <Link className="site-sheet-link" href="/verify" prefetch={false} onClick={close}>
              <span>Verify Certificate</span>
              <span className="site-sheet-hint">On-chain proof</span>
            </Link>
            <Link className="site-sheet-link" href="/docs" prefetch={false} onClick={close}>
              <span>Docs</span>
              <span className="site-sheet-hint">SDK &amp; Guides</span>
            </Link>
          </div>
        </div>
      </nav>
    </header>
  );
}
