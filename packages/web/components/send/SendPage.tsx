"use client";

import "@/components/claim/zodNoEval";
import { signTransaction } from "@stellar/freighter-api";
import { buildLink, newStellarClaimKey, sealNote, stellarSignKeyProof } from "@viapp/core/src/gift.js";
import { DEFAULT_STELLAR_VAULT_CONTRACT_ID } from "@viapp/core/src/client/stellar.js";
import {
  validateRecipientForChain,
  type FundingAsset,
  type StockPlatformVenue,
} from "@viapp/core/src/multi-venue.js";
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

const CHAIN_CARDS: Array<{
  venue: StockPlatformVenue;
  title: string;
  subtitle: string;
  addressHint: string;
  comingSoon?: boolean;
}> = [
  {
    venue: "base_mainnet",
    title: "Base Mainnet",
    subtitle: "Tokenized *c stocks",
    addressHint: "0x... EVM wallet or Email",
  },
  {
    venue: "solana_xstocks",
    title: "Solana",
    subtitle: "xStocks SPL tokens",
    addressHint: "Solana base58 wallet or Email",
  },
  {
    venue: "stellar_coming_soon",
    title: "Stellar",
    subtitle: "Native SAC shares",
    addressHint: "Coming Soon",
    comingSoon: true,
  },
];

export function SendPage() {
  const stocks = useStocks("stellar");
  const [fundingAsset, setFundingAsset] = useState<FundingAsset>("XLM");
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<StockPlatformVenue>("base_mainnet");
  const [recipientInput, setRecipientInput] = useState("");
  const [choice, setChoice] = useState<AmountChoice>("25");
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
  const venueLabel = activeVenueQuote
    ? `${activeVenueQuote.chainName} · ${activeVenueQuote.ticker}`
    : selectedVenue === "base_mainnet"
      ? "BASE MAINNET"
      : "SOLANA";

  const recipientCheck = useMemo(
    () => validateRecipientForChain(recipientInput, selectedVenue),
    [recipientInput, selectedVenue],
  );

  const amountText = cleanAmount(choice === "other" ? otherText : choice);
  const amount = Number(amountText);
  const amountOk = Number.isFinite(amount) && amount >= MIN_USD && amount <= MAX_USD;
  const shares = amountOk && price !== null ? amount / price : 0;
  const connected = address !== null;
  const canSend =
    connected &&
    stock !== null &&
    isTradable(stock) &&
    amountOk &&
    recipientCheck.ok &&
    storage === "ok" &&
    run.phase === "form";

  const baseHint = sendHintFor({ running: run.phase !== "form", storage, connected, stock, amountOk });
  const sendHint = baseHint ?? (!recipientCheck.ok ? recipientCheck.message : null);

  const start = async () => {
    if (!canSend || stock === null || address === null || !recipientCheck.ok) return;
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

      setRun((current) => advanceRun(current, { kind: "prepare" }));
      const prepRes = await window.fetch("/api/gift/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender,
          symbol,
          fundingAsset,
          destinationChain: selectedVenue,
          recipient: recipientCheck.normalized,
          recipientKind: recipientCheck.kind,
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
          `Could not simulate create_gift (${prep.ok ? "" : prep.error ?? "rpc_error"}). Ensure your Stellar wallet holds ${fundingAsset}.`,
          "Nothing was spent.",
        );
      }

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
          : new SendGiftError("wallet_failed", "Could not create stock gift on-chain.", "Nothing was spent.");
      setRun((current) => stopRun(current, sendErr));
    }
  };

  const wallet: WalletView =
    address !== null
      ? { kind: "connected", address, balances: null, onDisconnect: () => setConnectedWallet(null) }
      : { kind: "disconnected", onConnect: () => setShowWalletModal(true) };

  const side =
    run.phase === "form" ? (
      <Preview
        stockName={stockName}
        shares={shares}
        amount={amountOk ? amount : 0}
        note={note}
        venueLabel={venueLabel}
        fundingLabel={`FUNDED VIA ${fundingAsset} ON STELLAR`}
        claimableDays={days}
        recipientLabel={recipientCheck.ok ? `${recipientCheck.normalized} (${recipientCheck.kind === "email" ? "Email Claim" : "Direct Wallet"})` : undefined}
      />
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
          <p className="send-label">SEND A STOCK GIFT · XLM / USDC → BASE &amp; SOLANA</p>
          <h1 className="send-title">
            Send someone
            <br />
            <span className="send-title-italic" style={{ fontFamily: displayItalic.style.fontFamily }}>
              their first stock.
            </span>
          </h1>
          <div className="send-flow-stepper" aria-label="Gift flow">
            <span className="send-flow-step send-flow-step-active">1. {fundingAsset} on Stellar</span>
            <span className="send-flow-arrow" aria-hidden="true">&gt;&gt;</span>
            <span className="send-flow-step send-flow-step-active">
              2. {selectedVenue === "base_mainnet" ? "Base Mainnet" : "Solana"}
            </span>
            <span className="send-flow-arrow" aria-hidden="true">&gt;&gt;</span>
            <span className="send-flow-step send-flow-step-active">3. Email or Wallet</span>
            <span className="send-flow-arrow" aria-hidden="true">&gt;&gt;</span>
            <span className="send-flow-step send-flow-step-active">4. Share + NFT Cert</span>
          </div>
        </header>

        <div className="send-cols">
          <div className="send-form-col">
            <div className="send-form">
              <ConnectRow wallet={wallet} />

              {/* Step 1: Funding Asset (XLM or USDC on Stellar) */}
              <div style={{ marginBottom: 16 }}>
                <p className="send-label send-label-small" style={{ marginBottom: 8 }}>
                  1. PAY FROM (STELLAR FUNDING RAIL)
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {(["XLM", "USDC"] as const).map((asset) => {
                    const active = fundingAsset === asset;
                    return (
                      <button
                        key={asset}
                        type="button"
                        onClick={() => setFundingAsset(asset)}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 6,
                          border: active ? "1px solid var(--gold, #d4af6a)" : "1px solid rgba(255,255,255,0.12)",
                          background: active ? "rgba(212, 175, 106, 0.16)" : "rgba(255,255,255,0.03)",
                          color: "#f6efe6",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{asset}</div>
                        <div style={{ fontSize: 11, opacity: 0.72 }}>
                          {asset === "XLM" ? "Native Stellar XLM → SDEX route" : "Stellar USDC → direct settlement"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Select Destination Chain (Base Mainnet, Solana, Stellar Coming Soon) */}
              <div style={{ marginBottom: 16 }}>
                <p className="send-label send-label-small" style={{ marginBottom: 8 }}>
                  2. SELECT DESTINATION CHAIN
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                  {CHAIN_CARDS.map((card) => {
                    const quote = stock?.venues?.find((v) => v.venue === card.venue);
                    const active = selectedVenue === card.venue;
                    return (
                      <button
                        key={card.venue}
                        type="button"
                        disabled={card.comingSoon}
                        onClick={() => {
                          if (!card.comingSoon) setSelectedVenue(card.venue);
                        }}
                        style={{
                          padding: "9px 10px",
                          borderRadius: 6,
                          border: active
                            ? "1px solid var(--gold, #d4af6a)"
                            : "1px solid rgba(255,255,255,0.12)",
                          background: card.comingSoon
                            ? "rgba(255,255,255,0.02)"
                            : active
                              ? "rgba(212, 175, 106, 0.16)"
                              : "rgba(255,255,255,0.03)",
                          color: "#f6efe6",
                          opacity: card.comingSoon ? 0.55 : 1,
                          textAlign: "left",
                          cursor: card.comingSoon ? "not-allowed" : "pointer",
                          fontSize: 12,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                          <span style={{ fontWeight: 700 }}>{card.title}</span>
                          {card.comingSoon ? (
                            <span
                              style={{
                                fontSize: 9,
                                fontFamily: "monospace",
                                padding: "1px 5px",
                                borderRadius: 4,
                                background: "rgba(212, 175, 106, 0.2)",
                                color: "var(--gold, #d4af6a)",
                              }}
                            >
                              SOON
                            </span>
                          ) : null}
                        </div>
                        <div style={{ opacity: 0.78, fontFamily: "monospace", fontSize: 11, marginTop: 2 }}>
                          {quote
                            ? `${quote.ticker} · $${quote.priceUsd}`
                            : card.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Recipient Email or Wallet Address (Strict Chain Enforcement) */}
              <div style={{ marginBottom: 18 }}>
                <p className="send-label send-label-small" style={{ marginBottom: 8 }}>
                  3. RECIPIENT EMAIL OR {selectedVenue === "base_mainnet" ? "BASE (0x...)" : "SOLANA"} WALLET
                </p>
                <input
                  type="text"
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  placeholder={
                    selectedVenue === "base_mainnet"
                      ? "friend@email.com or 0x742d...f44e (Base Mainnet)"
                      : "friend@email.com or Solana wallet address (base58)"
                  }
                  aria-label="Recipient email or compatible wallet address"
                  style={{
                    width: "100%",
                    padding: "11px 12px",
                    borderRadius: 6,
                    background: "rgba(255,255,255,0.04)",
                    border:
                      recipientInput.trim() === ""
                        ? "1px solid rgba(255,255,255,0.16)"
                        : recipientCheck.ok
                          ? "1px solid #4ade80"
                          : "1px solid #f87171",
                    color: "#f6efe6",
                    fontFamily: "monospace",
                    fontSize: 13,
                    outline: "none",
                  }}
                />
                {recipientInput.trim() !== "" ? (
                  recipientCheck.ok ? (
                    <p style={{ marginTop: 6, fontSize: 12, color: "#86efac" }}>
                      {recipientCheck.kind === "email"
                        ? `✓ Email verified — claim link will strictly require a ${selectedVenue === "base_mainnet" ? "Base Mainnet (0x...)" : "Solana"} wallet when opened.`
                        : `✓ Valid ${selectedVenue === "base_mainnet" ? "Base Mainnet (EVM)" : "Solana"} wallet address — chain compatibility verified.`}
                    </p>
                  ) : (
                    <p role="alert" style={{ marginTop: 6, fontSize: 12, color: "#fca5a5", fontWeight: 600 }}>
                      ✕ {recipientCheck.message}
                    </p>
                  )
                ) : (
                  <p className="send-hint" style={{ marginTop: 6 }}>
                    Strict chain enforcement active: mismatched wallet addresses are blocked before signing.
                  </p>
                )}
              </div>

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
