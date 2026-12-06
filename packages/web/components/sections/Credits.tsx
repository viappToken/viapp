"use client";

import Link from "next/link";
import { VMark } from "@/components/hero/VMark";
import { addressUrl, shortHex, sourceUrl, STELLAR_VAULT_ID } from "@/lib/proof";
import "./sections.css";

const GITHUB_URL = "https://github.com/viappToken/viapp";

/**
 * Compact, single-box footer placed cleanly at the bottom of the landing page.
 */
export function Credits() {
  return (
    <footer className="viapp-footer-wrap">
      <div className="viapp-footer-box">
        <div className="viapp-footer-row">
          <Link className="viapp-footer-brand" href="/" prefetch={false}>
            <VMark width={16} />
            <span>viapp</span>
          </Link>
          <span className="viapp-footer-sep" aria-hidden="true">·</span>
          <span className="viapp-footer-tag">A gift in one link</span>
          <span className="viapp-footer-sep" aria-hidden="true">·</span>
          <span className="viapp-footer-tag">Base &amp; Solana shares (Stellar soon)</span>
          <span className="viapp-footer-sep" aria-hidden="true">·</span>
          <nav className="viapp-footer-links" aria-label="Footer">
            <Link href="/send" prefetch={false}>Send</Link>
            <Link href="/shares" prefetch={false}>My Shares</Link>
            <Link href="/verify" prefetch={false}>Verify</Link>
            <Link href="/docs" prefetch={false}>Docs</Link>
            <a href={addressUrl(STELLAR_VAULT_ID)} target="_blank" rel="noopener noreferrer">
              Contract ({shortHex(STELLAR_VAULT_ID)})
            </a>
            <a href={sourceUrl(STELLAR_VAULT_ID)} target="_blank" rel="noopener noreferrer">
              Explorer
            </a>
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
          </nav>
        </div>
        <p className="viapp-footer-fine">
          Powered by Stellar &amp; Soroban · Not investment advice · Not available to US persons or restricted regions.
        </p>
      </div>
    </footer>
  );
}
