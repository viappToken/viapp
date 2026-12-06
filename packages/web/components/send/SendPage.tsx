"use client";

import "@/components/claim/zodNoEval";
import { signTransaction } from "@stellar/freighter-api";
import { buildLink, newStellarClaimKey, sealNote, stellarSignKeyProof } from "@viapp/core/src/gift.js";
import { DEFAULT_STELLAR_VAULT_CONTRACT_ID } from "@viapp/core/src/client/stellar.js";
import { MAX_GIFT_USD, MIN_GIFT_USD } from "@viapp/core/src/quote.js";
import { TESTNET_PASSPHRASE } from "@viapp/core/src/trade-stellar.js";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { Grain } from "@/components/hero/Grain";
import { SiteNav } from "@/components/nav/SiteNav";
import { displayName, useStocks } from "@/lib/stocks";
import { CallSheet } from "./CallSheet";
import { ErrorPanel } from "./ErrorPanel";
import { displayItalic } from "./fonts";
import { cleanAmount } from "./format";
import { LinkCard } from "./LinkCard";
import { MyGifts } from "./MyGifts";
import { Preview } from "./Preview";
import { newSheet } from "./rows";
import { advanceRun, SendGiftError, stopRun, type Run } from "./run";
import { ConnectRow, SendFields, sendHintFor, type AmountChoice, type Days, type StorageState, type WalletView } from "./SendForm";
import { isTradable } from "./StockPicker";
import { WalletModal, type ConnectedWalletInfo } from "./WalletModal";
import { addLink, listLinks, storageChecked } from "./storage";
import "./send.css";

const MAX_USD = Number(MAX_GIFT_USD);
const MIN_USD = Number(MIN_GIFT_USD);
const DEFAULT_SYMBOL = "NVDA";

const nothingToWatch = () => () => undefined;

export function SendPage() {
  const stocks = useStocks("stellar");
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<"solana_xstocks" | "bnb_bstocks" | "stellar_sac">("solana_xstocks");
  const [choice, setChoice] = useState<AmountChoice>("5");
  const [otherText, setOtherText] = useState("");
  const [note, setNote] = useState("");
  const [days, setDays] = useState<Days>(30);
  const [run, setRun] = useState<Run>({ phase: "form" });
  const [listsTick, setListsTick] = useState(0);
  const [connectedWallet, setConnectedWallet] = useState<ConnectedWalletInfo | null>(null);
  const [showWalletModal, setShowWalletModal] = useState(false);

  const storage: StorageState = useSyncExternalStore(
    nothingToWatch,
    () => (storageChecked() ? "ok" : "blocked"),
    () => "checking",
  );

  const address = connectedWallet?.address ?? null;
  const links = useMemo(() => {
    void listsTick;
    return address === null ? [] : listLinks(address);
  }, [address, listsTick]);
  const reloadLists = useCallback(() => setListsTick((count) => count + 1), []);

  const stockList = stocks.status === "ready" ? stocks.stocks : [];
  const defaultStock =
    stockList.find((stock) => stock.symbol === DEFAULT_SYMBOL && isTradable(stock)) ??
    stockList.find(isTradable) ??
    stockList[0] ??
    null;
  const stock = selected === null ? defaultStock : (stockList.find((entry) => entry.address === selected) ?? defaultStock);
  const stockName = stock === null ? null : displayName(stock.name);
  const activeVenueQuote = stock?.venues?.find((v) => v.venue === selectedVenue) ?? stock?.venues?.[0] ?? null;
  const price = activeVenueQuote ? Number(activeVenueQuote.priceUsd) : (stock === null ? null : stock.priceUsd);
  const venueLabel = activeVenueQuote ? `${activeVenueQuote.label} (${activeVenueQuote.ticker})` : "Stellar SAC";

  const amountText = cleanAmount(choice === "other" ? otherText : choice);
  const amount = Number(amountText);
  const amountOk = Number.isFinite(amount) && amount >= MIN_USD && amount <= MAX_USD;
  const shares = amountOk && price !== null ? amount / price : 0;
  const connected = address !== null;
  const canSend = connected && stock !== null && isTradable(stock) && amountOk && storage === "ok" && run.phase === "form";
  const sendHint = sendHintFor({ running: run.phase !== "form", storage, connected, stock, amountOk });

  const start = async () => {
    if (!canSend || stock === null || address === null) return;
    const sender = address;
    const symbol = stock.symbol;
    setRun({ phase: "sending", sheet: newSheet() });

    try {
      setRun((current) => advanceRun(current, { kind: "quote" }));
      const claimKey = newStellarClaimKey();
      const sealedNote = await sealNote(claimKey.privateKey, note);
      const keyProof = await stellarSignKeyProof(
        claimKey.privateKey,
        DEFAULT_STELLAR_VAULT_CONTRACT_ID,
        TESTNET_PASSPHRASE,
        sender,
      );
      const amountRaw = BigInt(Math.max(100_000, Math.round(shares * 10_000_000)));

      // 1. Prepare unsigned Soroban create_gift XDR via server RPC simulation
      setRun((current) => advanceRun(current, { kind: "prepare" }));
      const prepRes = await window.fetch("/api/gift/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender,
          symbol,
          amountRaw: amountRaw.toString(),
          claimKeyAddress: claimKey.address,
          keyProofHex: keyProof,
          sealedNoteHex: sealedNote,
          expiryDays: days,
        }),
      });
      const prep = (await prepRes.json()) as
        | { ok: true; unsignedXdr: string; networkPassphrase: string }
        | { ok: false; error?: string };
      if (!prepRes.ok || !prep.ok) {
        throw new SendGiftError(
          "prepare_failed",
          `Could not simulate create_gift (${prep.ok ? "" : prep.error ?? "rpc_error"}). Ensure your Stellar Testnet wallet holds ${symbol} and XLM.`,
          "Nothing was spent.",
        );
      }

      // 2. Request real client-side signature from Freighter
      setRun((current) => advanceRun(current, { kind: "create" }));
      const signed = await signTransaction(prep.unsignedXdr, {
        networkPassphrase: prep.networkPassphrase,
        address: sender,
      });
      if (signed.error || !signed.signedTxXdr) {
        throw new SendGiftError(
          "wallet_declined",
          signed.error ?? "Freighter declined signing the transaction.",
          "Nothing was spent.",
        );
      }

      // 3. Submit signed XDR to Stellar RPC and poll until finalized
      setRun((current) => advanceRun(current, { kind: "confirming" }));
      const subRes = await window.fetch("/api/gift/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedXdr: signed.signedTxXdr }),
      });
      const sub = (await subRes.json()) as
        | { ok: true; txHash: string; giftId?: string }
        | { ok: false; error?: string };
      if (!subRes.ok || !sub.ok || !sub.giftId) {
        throw new SendGiftError(
          "submit_failed",
          `Transaction submission failed (${sub.ok ? "missing_gift_id" : sub.error ?? "chain_error"}).`,
          "Check your wallet history on StellarExpert.",
        );
      }

      const giftId = BigInt(sub.giftId);
      const link = buildLink(window.location.origin, giftId, claimKey.privateKey, "stellar");
      addLink(sender, { giftId: giftId.toString(), link, symbol, createdAt: Date.now() });
      setRun((current) => advanceRun(current, { kind: "link-ready", giftId, link, txHash: sub.txHash }));
      reloadLists();
    } catch (err) {
      const sendErr =
        err instanceof SendGiftError
          ? err
          : new SendGiftError("wallet_failed", "Could not create Stellar gift on-chain.", "Nothing was spent.");
      setRun((current) => stopRun(current, sendErr));
    }
  };

  const wallet: WalletView =
    address !== null
      ? { kind: "connected", address, balances: null, onDisconnect: () => setConnectedWallet(null) }
      : { kind: "disconnected", onConnect: () => setShowWalletModal(true) };

  const side =
    run.phase === "form" ? (
      <Preview stockName={stockName} shares={shares} amount={amountOk ? amount : 0} note={note} venueLabel={venueLabel} />
    ) : run.phase === "sending" ? (
      <CallSheet sheet={run.sheet} stockName={stockName ?? ""} />
    ) : run.phase === "linked" ? (
      <>
        <LinkCard
          link={run.link}
          giftId={run.giftId}
          wrap={run.wrap}
          wrapMessage={run.wrapMessage}
          onRetryWrap={() => undefined}
          onSendAnother={() => setRun({ phase: "form" })}
        />
        <CallSheet sheet={run.sheet} stockName={stockName ?? ""} />
      </>
    ) : (
      <>
        <ErrorPanel failure={run.failure} onRestart={() => setRun({ phase: "form" })} />
        <CallSheet sheet={run.sheet} stockName={stockName ?? ""} />
      </>
    );

  return (
    <div className="send-page" data-run={run.phase}>
      <SiteNav page="send" />
      <main className="send-main">
        <header className="send-head">
          <p className="send-label">SEND A GIFT · STELLAR TESTNET</p>
          <h1 className="send-title">
            Send someone
            <br />
            <span className="send-title-italic" style={{ fontFamily: displayItalic.style.fontFamily }}>
              their first stock.
            </span>
          </h1>
          <div className="send-flow-stepper" aria-label="Gift flow">
            <span className="send-flow-step send-flow-step-active">Connect Freighter</span>
            <span className="send-flow-arrow" aria-hidden="true">&gt;&gt;</span>
            <span className="send-flow-step send-flow-step-active">Lock in Soroban GiftVault</span>
          </div>
        </header>

        <div className="send-cols">
          <div className="send-form-col">
            <div className="send-form">
              <ConnectRow wallet={wallet} />
              {stock?.venues && stock.venues.length > 0 ? (
                <div style={{ marginBottom: 16 }}>
                  <p className="send-label send-label-small" style={{ marginBottom: 8 }}>
                    STOCK SOURCE PLATFORM
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                    {stock.venues.map((v) => {
                      const active = v.venue === (activeVenueQuote?.venue ?? selectedVenue);
                      return (
                        <button
                          key={v.venue}
                          type="button"
                          onClick={() => setSelectedVenue(v.venue)}
                          style={{
                            padding: "8px 10px",
                            borderRadius: 6,
                            border: active ? "1px solid var(--gold, #d4af6a)" : "1px solid rgba(255,255,255,0.12)",
                            background: active ? "rgba(212, 175, 106, 0.14)" : "rgba(255,255,255,0.03)",
                            color: "#f6efe6",
                            textAlign: "left",
                            cursor: "pointer",
                            fontSize: 12,
                          }}
                        >
                          <div style={{ fontWeight: 700 }}>{v.label}</div>
                          <div style={{ opacity: 0.75, fontFamily: "monospace", fontSize: 11 }}>
                            {v.ticker} · ${v.priceUsd} {v.isLive ? "●" : ""}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              <SendFields
                stocks={stocks}
                selected={stock === null ? null : stock.address}
                onSelect={setSelected}
                onReloadStocks={() => window.location.reload()}
                stockName={stockName}
                price={price}
                choice={choice}
                otherText={otherText}
                onChoice={setChoice}
                onOtherText={setOtherText}
                amount={amountOk ? amount : 0}
                shares={shares}
                note={note}
                onNote={setNote}
                days={days}
                onDays={setDays}
                hint={sendHint}
                canSend={canSend}
                onSend={() => void start()}
                locked={run.phase !== "form"}
              />
            </div>
            <MyGifts
              entries={links}
              canRefund={false}
              onRefund={async () => "Expired gifts can be refunded directly on GiftVault via Stellar CLI or Freighter."}
              fixture={null}
            />
          </div>
          <aside className="send-side" data-mode={run.phase}>
            {side}
          </aside>
        </div>
      </main>
      <WalletModal
        isOpen={showWalletModal}
        onClose={() => setShowWalletModal(false)}
        onConnected={(info) => setConnectedWallet(info)}
      />
      <Grain />
    </div>
  );
}
