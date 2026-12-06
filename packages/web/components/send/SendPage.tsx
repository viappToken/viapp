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
            <div className="send-form send-form-card">
              <ConnectRow wallet={wallet} />

              {/* Step 1: Funding Asset (XLM or USDC on Stellar) */}
              <div className="send-step-group">
                <p className="send-section-label">1. PAY FROM (STELLAR)</p>
                <div className="send-pay-grid">
                  {(["XLM", "USDC"] as const).map((asset) => {
                    const active = fundingAsset === asset;
                    return (
                      <button
                        key={asset}
                        type="button"
                        onClick={() => setFundingAsset(asset)}
                        className={`send-choice-card${active ? " send-choice-card-active" : ""}`}
                      >
                        <div className="send-choice-title">{asset}</div>
                        <div className="send-choice-sub">
                          {asset === "XLM" ? "Stellar XLM → SDEX" : "Stellar USDC direct"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Select Destination Chain (Base Mainnet, Solana, Stellar Coming Soon) */}
              <div className="send-step-group">
                <p className="send-section-label">2. DESTINATION CHAIN</p>
                <div className="send-chain-grid">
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
                        className={`send-choice-card${active ? " send-choice-card-active" : ""}${card.comingSoon ? " send-choice-card-soon" : ""}`}
                      >
                        <div className="send-choice-head">
                          <span className="send-choice-title">{card.title}</span>
                          {card.comingSoon ? <span className="send-soon-badge">SOON</span> : null}
                        </div>
                        <div className="send-choice-sub">
                          {quote ? `${quote.ticker} · $${quote.priceUsd}` : card.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Recipient Email or Wallet Address (Strict Chain Enforcement) */}
              <div className="send-step-group">
                <p className="send-section-label">
                  3. RECIPIENT EMAIL OR {selectedVenue === "base_mainnet" ? "BASE (0x...)" : "SOLANA"} WALLET
                </p>
                <input
                  type="text"
                  value={recipientInput}
                  onChange={(e) => setRecipientInput(e.target.value)}
                  placeholder={
                    selectedVenue === "base_mainnet"
                      ? "friend@email.com or 0x742d...f44e"
                      : "friend@email.com or Solana address"
                  }
                  aria-label="Recipient email or compatible wallet address"
                  className={`send-recipient-input${
                    recipientInput.trim() === ""
                      ? ""
                      : recipientCheck.ok
                        ? " send-recipient-ok"
                        : " send-recipient-err"
                  }`}
                />
                {recipientInput.trim() !== "" ? (
                  recipientCheck.ok ? (
                    <p className="send-recipient-msg send-recipient-msg-ok">
                      {recipientCheck.kind === "email"
                        ? `✓ Email verified — claim link strictly enforces a ${selectedVenue === "base_mainnet" ? "Base Mainnet (0x...)" : "Solana"} wallet.`
                        : `✓ Valid ${selectedVenue === "base_mainnet" ? "Base Mainnet (EVM)" : "Solana"} wallet address.`}
                    </p>
                  ) : (
                    <p role="alert" className="send-recipient-msg send-recipient-msg-err">
                      ✕ {recipientCheck.message}
                    </p>
                  )
                ) : (
                  <p className="send-hint" style={{ marginTop: 8 }}>
                    Strict chain compatibility active: mismatched addresses are blocked automatically.
                  </p>
                )}
              </div>

              <SendFields
                activeVenue={selectedVenue}
                fundingAsset={fundingAsset}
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
