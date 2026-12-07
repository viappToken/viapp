"use client";

import { MAX_NOTE_PLAINTEXT_BYTES } from "@viapp/core/src/gift.js";
import { MIN_GIFT_USD } from "@viapp/core/src/quote.js";
import { useId } from "react";
import type { Stock, StocksState } from "@/lib/stocks";
import { acceptAmountText, byteLength, clipToBytes, shortHex, truncateUnits, usd } from "./format";
import { isTradable, StockPicker } from "./StockPicker";

export type Balances = { usdc: bigint; xlm: bigint };

export type WalletView =
  | { kind: "unavailable" }
  | { kind: "loading" }
  | { kind: "disconnected"; onConnect: () => void }
  | { kind: "connected"; address: string; balances: Balances | null; onDisconnect: () => void };

export type Days = 7 | 30 | 90;
export type StorageState = "checking" | "ok" | "blocked";

const STORAGE_NOTICE = "Allow browser storage to keep your gift link safe.";
const CONNECT_FIRST = "Connect your wallet first.";
const CONNECT_BUTTON_ID = "send-connect-button";

export function sendHintFor(state: {
  running: boolean;
  storage: StorageState;
  connected: boolean;
  stock: Stock | null;
  amountOk: boolean;
}): string | null {
  if (state.running) return null;
  if (state.storage === "blocked") return STORAGE_NOTICE;
  if (!state.connected) return CONNECT_FIRST;
  if (state.stock === null) return "Select a stock.";
  if (!state.amountOk) return `Enter an amount of at least $${MIN_GIFT_USD}.`;
  if (!isTradable(state.stock)) return "That stock's market is closed right now.";
  return null;
}

const QUICK_AMOUNTS = ["10", "25", "50", "100", "500"] as const;
const LIFETIMES: readonly Days[] = [7, 30, 90];
const LOW_XLM = 5_000_000n;

function showConnectButton() {
  const connect = document.getElementById(CONNECT_BUTTON_ID);
  if (connect === null) return;
  connect.scrollIntoView({ block: "center" });
  connect.focus({ preventScroll: true });
}

export function ConnectRow({ wallet }: { wallet: WalletView }) {
  if (wallet.kind === "connected") {
    const { balances } = wallet;
    return (
      <div className="send-connect-compact">
        <div className="send-wallet-row">
          <span className="send-wallet-dot-ok" aria-hidden="true" />
          <span className="send-wallet-addr">{shortHex(wallet.address)}</span>
          {balances !== null ? (
            <span className="send-wallet-bal">
              {truncateUnits(balances.usdc, 7, 2)} USDC · {truncateUnits(balances.xlm, 7, 2)} XLM
            </span>
          ) : null}
          <button type="button" className="send-disconnect-btn" onClick={wallet.onDisconnect}>
            Disconnect
          </button>
        </div>
        {balances !== null && balances.xlm < LOW_XLM ? (
          <p className="send-hint">Add a small amount of XLM for network fees.</p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="send-connect-compact">
      <button
        type="button"
        id={CONNECT_BUTTON_ID}
        className="send-connect-btn"
        onClick={wallet.kind === "disconnected" ? wallet.onConnect : undefined}
      >
        Connect Freighter Wallet
      </button>
    </div>
  );
}

export type FormProps = {
  activeVenue?: "base_mainnet" | "solana_xstocks" | "stellar_coming_soon";
  fundingAsset?: "XLM" | "USDC";
  stocks: StocksState;
  selected: string | null;
  onSelect: (address: string) => void;
  onReloadStocks: () => void;
  stockName: string | null;
  price: number | null;
  amountText: string;
  onAmountText: (text: string) => void;
  amount: number;
  shares: number;
  note: string;
  onNote: (text: string) => void;
  days: Days;
  onDays: (days: Days) => void;
  hint: string | null;
  canSend: boolean;
  onSend: () => void;
  locked: boolean;
};

export function SendFields(props: FormProps) {
  const { amountText, amount, shares, stockName, price, note, days, locked } = props;
  const noteId = useId();
  const left = MAX_NOTE_PLAINTEXT_BYTES - byteLength(note);

  return (
    <fieldset className="send-fields" disabled={locked}>
      <StockPicker
        state={props.stocks}
        selected={props.selected}
        onSelect={props.onSelect}
        onReload={props.onReloadStocks}
        activeVenue={props.activeVenue}
      />

      {/* Always-visible USD Amount Input + Quick-Fill Pills */}
      <div className="send-step-group">
        <div className="send-label-row">
          <p className="send-section-label">AMOUNT (USD)</p>
          {stockName !== null && price !== null && amount > 0 ? (
            <span className="send-label-count">
              ≈ {shares.toFixed(4)} {stockName}
            </span>
          ) : null}
        </div>
        <div className="send-usd-input-wrap">
          <span className="send-usd-prefix" aria-hidden="true">
            $
          </span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label="Gift amount in US dollars"
            placeholder="Enter any amount (e.g. 25, 250, 1000)"
            value={amountText}
            onChange={(event) => {
              const next = acceptAmountText(event.target.value);
              if (next !== null) props.onAmountText(next);
            }}
            className="send-usd-input"
          />
          <span className="send-usd-suffix">USD</span>
        </div>
        <div className="send-quick-row" role="group" aria-label="Quick amount presets">
          {QUICK_AMOUNTS.map((preset) => (
            <button
              type="button"
              key={preset}
              className={`send-pill-sm${amountText === preset ? " send-pill-sm-active" : ""}`}
              onClick={() => props.onAmountText(preset)}
            >
              ${preset}
            </button>
          ))}
        </div>
      </div>

      {/* Personal Note engraved on Certificate */}
      <div className="send-step-group">
        <div className="send-label-row">
          <p className="send-section-label">PERSONAL NOTE (ON CERTIFICATE)</p>
          <span className="send-label-count" id={noteId}>
            {left} left
          </span>
        </div>
        <textarea
          className="send-textarea-compact"
          rows={2}
          value={note}
          placeholder="Write a personal dedication printed directly on their Share Certificate..."
          aria-label="Personal note printed on the certificate"
          aria-describedby={noteId}
          onChange={(event) => props.onNote(clipToBytes(event.target.value, MAX_NOTE_PLAINTEXT_BYTES))}
        />
      </div>

      {/* Claim Window */}
      <div className="send-step-group">
        <p className="send-section-label">DAYS CLAIMABLE</p>
        <div className="send-days-row" role="group" aria-label="Days claimable">
          {LIFETIMES.map((option) => (
            <button
              type="button"
              key={option}
              className={`send-pill-sm${days === option ? " send-pill-sm-active" : ""}`}
              onClick={() => props.onDays(option)}
            >
              {option} days
            </button>
          ))}
        </div>
      </div>

      {/* Restrained Summary */}
      <div className="send-summary-compact">
        <div className="send-summary-line">
          <span>Gift value</span>
          <strong>
            ${amount > 0 ? usd(amount) : "0.00"} ({props.fundingAsset ?? "XLM"})
          </strong>
        </div>
        <div className="send-summary-line">
          <span>Network fee</span>
          <span>&lt; $0.01 XLM</span>
        </div>
      </div>

      <button type="button" className="send-submit-btn" disabled={!props.canSend} onClick={props.onSend}>
        Send Stock Gift
      </button>
      {props.hint === null ? null : (
        <p className="send-hint-inline" role="status">
          {props.hint === CONNECT_FIRST ? (
            <button type="button" className="send-hint-button" onClick={showConnectButton}>
              {props.hint}
            </button>
          ) : (
            props.hint
          )}
        </p>
      )}
    </fieldset>
  );
}
