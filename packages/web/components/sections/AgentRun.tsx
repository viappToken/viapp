"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import "./sections.css";

const TYPE_MS_PER_CHARACTER = 22;
const LINE_STEP_MS = 160;
const VISIBLE_FRACTION = 0.35;

const COMMAND =
  "npx @viapptoken/stellar-sdk gift NVDA --pay XLM --chain base --to friend@email.com --days 30";

const OUTPUT: readonly string[] = [
  "Stellar.io AI Payment Agent: spending limit & x402 session verified.",
  "Chain check: Base Mainnet (NVDAc) · strict compatibility enforced.",
  "Swapping XLM on Stellar → locking share gift in Soroban GiftVault.",
  "Maroon & gold Share Certificate (30 days claimable) pinned to IPFS.",
  "Ready: recipient receives NVDAc shares + verifiable Certificate NFT.",
];

function playRun(terminal: HTMLElement, typed: HTMLElement, rows: readonly HTMLElement[]): () => void {
  const timers: number[] = [];
  let typedLength = 0;
  terminal.dataset.phase = "typing";
  const typing = window.setInterval(() => {
    typedLength += 1;
    typed.textContent = COMMAND.slice(0, typedLength);
    if (typedLength < COMMAND.length) return;
    window.clearInterval(typing);
    terminal.dataset.phase = "output";
    rows.forEach((row, index) => {
      timers.push(
        window.setTimeout(() => {
          row.dataset.shown = "true";
        }, (index + 1) * LINE_STEP_MS),
      );
    });
    timers.push(
      window.setTimeout(() => {
        terminal.dataset.phase = "done";
      }, (rows.length + 1) * LINE_STEP_MS),
    );
  }, TYPE_MS_PER_CHARACTER);
  return () => {
    window.clearInterval(typing);
    for (const timer of timers) window.clearTimeout(timer);
  };
}

export function AgentRun() {
  const terminal = useRef<HTMLDivElement>(null);
  const typed = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = terminal.current;
    const typedText = typed.current;
    if (!element || !typedText) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rows = Array.from(element.querySelectorAll<HTMLElement>(".agent-line-output"));
    element.dataset.phase = "armed";
    typedText.textContent = "";
    let stop: () => void = () => undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        stop = playRun(element, typedText, rows);
      },
      { threshold: VISIBLE_FRACTION },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      stop();
      typedText.textContent = COMMAND;
      delete element.dataset.phase;
      for (const row of rows) delete row.dataset.shown;
    };
  }, []);

  return (
    <section className="viapp-enclosed-section" aria-labelledby="agent-title">
      <div className="agent-box">
        <div className="agent-text">
          <p className="sec-label" style={{ color: "var(--gold, #d4af6a)" }}>
            AI PAYMENT AGENTS · STELLAR.IO &amp; VIAPP SDK
          </p>
          <h2 className="agent-title-clean" id="agent-title">
            Let your AI agent send stocks for you.
          </h2>
          <p className="agent-body-clean">
            Integrate with <strong>Stellar.io</strong> AI payment agents or run ViApp&apos;s own autonomous gifting
            agent via <code>@viapptoken/stellar-sdk</code>. Set spending guardrails in your Stellar wallet — the agent
            funds from <strong>XLM or USDC</strong>, enforces strict <strong>Base Mainnet</strong> &amp;{" "}
            <strong>Solana</strong> chain compatibility, and delivers both the stock shares and the maroon-and-gold
            Certificate NFT.
          </p>
          <div className="agent-badges">
            <span className="agent-pill">Stellar.io Payment Agent Ready</span>
            <span className="agent-pill">ViApp Agent SDK (npm)</span>
            <span className="agent-pill">x402 Spending Policies</span>
          </div>
          <div className="agent-actions">
            <Link className="agent-btn-primary" href="/send" prefetch={false}>
              Send a Stock Gift
            </Link>
            <Link className="agent-btn-secondary" href="/docs" prefetch={false}>
              Agent &amp; SDK Docs
            </Link>
          </div>
        </div>

        <div className="agent-stage-clean">
          <div className="agent-terminal" ref={terminal}>
            <div className="agent-titlebar">viapp agent · stellar.io payment rail</div>
            <div className="agent-screen">
              <div className="agent-line agent-line-command">
                <span className="agent-prompt">$ </span>
                <span ref={typed}>{COMMAND}</span>
                <span className="agent-cursor agent-cursor-inline" aria-hidden="true" />
              </div>
              {OUTPUT.map((text, index) => (
                <div className="agent-line agent-line-output" key={index}>
                  {text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
