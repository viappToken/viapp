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

type DeliveryMode = "email" | "wallet";

const CHAIN_CARDS: Array<{
  venue: StockPlatformVenue;
  title: string;
  subtitle: string;
  comingSoon?: boolean;
}> = [
  {
    venue: "base_mainnet",
    title: "Base Mainnet",
    subtitle: "Tokenized *c stocks",
  },
  {
    venue: "solana_xstocks",
    title: "Solana",
    subtitle: "xStocks SPL tokens",
  },
  {
    venue: "stellar_coming_soon",
    title: "Stellar",
    subtitle: "Native SAC shares",
    comingSoon: true,
  },
];

export function SendPage() {
  const stocks = useStocks("stellar");
  const [fundingAsset, setFundingAsset] = useState<FundingAsset>("XLM");
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<StockPlatformVenue>("base_mainnet");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("email");
  const [emailInput, setEmailInput] = useState("");
  const [walletInput, setWalletInput] = useState("");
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

  const activeRecipientRaw = deliveryMode === "email" ? emailInput : walletInput;

  const recipientValidation = useMemo(() => {
    const raw = activeRecipientRaw.trim();
    if (!raw) {
      return {
        ok: false as const,
        message:
          deliveryMode === "email"
            ? "Enter your recipient's email address."
            : `Enter a valid ${selectedVenue === "base_mainnet" ? "Base Mainnet (0x...)" : "Solana"} wallet address.`,
      };
    }
    const baseCheck = validateRecipientForChain(raw, selectedVenue);
    if (!baseCheck.ok) {
      return { ok: false as const, message: baseCheck.message };
    }
    if (deliveryMode === "email" && baseCheck.kind !== "email") {
      return {
        ok: false as const,
        message: "That looks like a wallet address — switch to 'Send to Wallet' to send directly to a wallet.",
      };
    }
    if (deliveryMode === "wallet" && baseCheck.kind !== "wallet") {
      return {
        ok: false as const,
        message: "That looks like an email — switch to 'Send to Email' to send via email.",
      };
    }
    return baseCheck;
  }, [activeRecipientRaw, deliveryMode, selectedVenue]);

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
    recipientValidation.ok &&
    storage === "ok" &&
    run.phase === "form";

  const baseHint = sendHintFor({ running: run.phase !== "form", storage, connected, stock, amountOk });
  const sendHint = baseHint ?? (!recipientValidation.ok ? recipientValidation.message : null);

  const start = async () => {
    if (!canSend || stock === null || address === null || !recipientValidation.ok) return;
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
          recipient: recipientValidation.normalized,
          recipientKind: recipientValidation.kind,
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
          `Could not simulate create_gift (${prep.ok ? "" : prep.error ?? "rpc_error"}). Ensure your connected wallet holds ${fundingAsset}.`,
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
          signed.error ?? "Wallet declined signing the transaction.",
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
        fundingLabel={`FUNDED VIA ${fundingAsset}`}
        claimableDays={days}
        recipientLabel={
          recipientValidation.ok
            ? `${recipientValidation.normalized} (${deliveryMode === "email" ? "Email Delivery" : "Direct Wallet"})`
            : undefined
        }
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
          emailContext={
            deliveryMode === "email" && recipientValidation.ok && stock
              ? {
                  recipientEmail: recipientValidation.normalized,
                  stockName: stockName ?? stock.symbol,
                  symbol: activeVenueQuote?.ticker ?? stock.symbol,
                  shares: shares.toFixed(4),
                  amountUsd: amount.toFixed(2),
                  chainLabel: selectedVenue === "base_mainnet" ? "Base Mainnet" : "Solana",
                  claimableDays: days,
                  note,
                }
              : null
          }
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
          <p className="send-label">HOLIDAY GIFTING · VIAPP IS YOUR SANTA</p>
          <h1 className="send-title">
            Give someone
            <br />
            <span className="send-title-italic" style={{ fontFamily: displayItalic.style.fontFamily }}>
              their first stock.
            </span>
          </h1>
          <p className="send-subtitle">
            Gift real-world assets this season with a verifiable maroon-and-gold Share Certificate.
          </p>
        </header>

        <div className="send-cols">
          <div className="send-form-col">
            <div className="send-form send-form-card">
              <ConnectRow wallet={wallet} />

              {/* Separated Delivery Configurations: Send to Email vs Send to Wallet */}
              <div className="send-step-group">
                <p className="send-section-label">HOW WOULD YOU LIKE TO SEND?</p>
                <div className="send-delivery-tabs" role="tablist" aria-label="Delivery method">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === "email"}
                    onClick={() => setDeliveryMode("email")}
                    className={`send-delivery-tab${deliveryMode === "email" ? " send-delivery-tab-active" : ""}`}
                  >
                    <span className="send-delivery-title">Send to Email</span>
                    <span className="send-delivery-sub">Gift link + Certificate</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === "wallet"}
                    onClick={() => setDeliveryMode("wallet")}
                    className={`send-delivery-tab${deliveryMode === "wallet" ? " send-delivery-tab-active" : ""}`}
                  >
                    <span className="send-delivery-title">Send to Wallet</span>
                    <span className="send-delivery-sub">Direct on-chain transfer</span>
                  </button>
                </div>
              </div>

              {/* Pay With (XLM or USDC) */}
              <div className="send-step-group">
                <p className="send-section-label">PAY WITH</p>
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
                          {asset === "XLM" ? "Pay from XLM balance" : "Pay from USDC balance"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Destination Network (Base Mainnet, Solana, Stellar Coming Soon) */}
              <div className="send-step-group">
                <p className="send-section-label">DESTINATION NETWORK</p>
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

              {/* Dedicated Recipient Input for the Selected Mode */}
              <div className="send-step-group">
                {deliveryMode === "email" ? (
                  <>
                    <p className="send-section-label">RECIPIENT EMAIL ADDRESS</p>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="friend@email.com"
                      aria-label="Recipient email address"
                      className={`send-recipient-input${
                        emailInput.trim() === ""
                          ? ""
                          : recipientValidation.ok
                            ? " send-recipient-ok"
                            : " send-recipient-err"
                      }`}
                    />
                    {emailInput.trim() !== "" ? (
                      recipientValidation.ok ? (
                        <p className="send-recipient-msg send-recipient-msg-ok">
                          ✓ Email ready — recipient will claim their{" "}
                          {selectedVenue === "base_mainnet" ? "Base Mainnet" : "Solana"} shares and Share Certificate.
                        </p>
                      ) : (
                        <p role="alert" className="send-recipient-msg send-recipient-msg-err">
                          ✕ {recipientValidation.message}
                        </p>
                      )
                    ) : (
                      <p className="send-hint" style={{ marginTop: 8 }}>
                        Your recipient receives a private gift link and claims into a compatible{" "}
                        {selectedVenue === "base_mainnet" ? "Base Mainnet" : "Solana"} wallet.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="send-section-label">
                      RECIPIENT {selectedVenue === "base_mainnet" ? "BASE MAINNET (0x...)" : "SOLANA"} WALLET ADDRESS
                    </p>
                    <input
                      type="text"
                      value={walletInput}
                      onChange={(e) => setWalletInput(e.target.value)}
                      placeholder={
                        selectedVenue === "base_mainnet"
                          ? "0x742d35Cc6634C0532925a3b844Bc454e4438f44e"
                          : "Solana base58 wallet address"
                      }
                      aria-label="Recipient compatible wallet address"
                      className={`send-recipient-input${
                        walletInput.trim() === ""
                          ? ""
                          : recipientValidation.ok
                            ? " send-recipient-ok"
                            : " send-recipient-err"
                      }`}
                    />
                    {walletInput.trim() !== "" ? (
                      recipientValidation.ok ? (
                        <p className="send-recipient-msg send-recipient-msg-ok">
                          ✓ Verified {selectedVenue === "base_mainnet" ? "Base Mainnet (0x...)" : "Solana"} wallet address.
                        </p>
                      ) : (
                        <p role="alert" className="send-recipient-msg send-recipient-msg-err">
                          ✕ {recipientValidation.message}
                        </p>
                      )
                    ) : (
                      <p className="send-hint" style={{ marginTop: 8 }}>
                        Only {selectedVenue === "base_mainnet" ? "Base Mainnet (0x...)" : "Solana base58"} addresses are accepted for this network.
                      </p>
                    )}
                  </>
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
