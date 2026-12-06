import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import "./globals.css";
import { siteOrigin } from "@/lib/site";

const display = {
  variable: "--font-display",
  style: { fontFamily: 'Georgia, "Times New Roman", serif' },
};

const body = {
  variable: "--font-body",
  style: { fontFamily: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
};

const mono = {
  variable: "--font-mono",
  style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' },
};

// Each response has its own script nonce from proxy.ts, and only a page rendered for that request
// can carry it; a page prerendered at build time would have its scripts blocked.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: "viapp: give someone their first stock", template: "%s · viapp" },
  description: "Gift real-world assets this season with a verifiable Share Certificate on Stellar. Claimable in 30 seconds with zero fees to claim.",
  openGraph: { type: "website", siteName: "viapp" },
  twitter: { card: "summary_large_image" },
};

// A browser that blocks site data throws on the first touch of localStorage, and Privy touches it as
// its module loads, before React can catch anything, so every page would fail. This runs first and
// puts a memory-only store in its place; window.__viappStorageBlocked tells the send page nothing can
// really be saved, so it still refuses to send (storage.ts storageWorks).
const STORAGE_GUARD = `(function () {
  function memory() {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      clear: function () { data = {}; },
      key: function (i) { var keys = Object.keys(data); return i < keys.length ? keys[i] : null; },
      get length() { return Object.keys(data).length; }
    };
  }
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try { void window[name].length; } catch (e) {
      try { Object.defineProperty(window, name, { value: memory(), configurable: true }); window.__viappStorageBlocked = true; } catch (e2) {}
    }
  });
})();`;

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: STORAGE_GUARD }} />
      </head>
      <body className="bg-bg text-ink font-body antialiased">{children}</body>
    </html>
  );
}
