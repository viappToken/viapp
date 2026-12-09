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
import { MIN_GIFT_USD } from "@viapp/core/src/quote.js";
import { TESTNET_PASSPHRASE } from "@viapp/core/src/trade-stellar.js";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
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
import { ConnectRow, SendFields, sendHintFor, type Days, type StorageState, type WalletView } from "./SendForm";
import { isTradable } from "./StockPicker";
import { WalletModal, type ConnectedWalletInfo } from "./WalletModal";
import { addLink, listLinks, storageChecked } from "./storage";
import "./send.css";

const MIN_USD = Number(MIN_GIFT_USD);
const DEFAULT_SYMBOL = "NVDA";
const nothingToWatch = () => () => undefined;

type DeliveryMode = "email" | "wallet";

const NETWORKS: Array<{ venue: StockPlatformVenue; label: string; comingSoon?: boolean }> = [
  { venue: "base_mainnet", label: "Base Sepolia (Testnet)" },
  { venue: "solana_xstocks", label: "Solana Devnet (Testnet)" },
  { venue: "stellar_coming_soon", label: "Stellar · Soon", comingSoon: true },
];

export function SendPage() {
  const stocks = useStocks("stellar");
  const [fundingAsset, setFundingAsset] = useState<FundingAsset>("XLM");
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedVenue, setSelectedVenue] = useState<StockPlatformVenue>("base_mainnet");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("email");
  const [emailInput, setEmailInput] = useState("");
  const [walletInput, setWalletInput] = useState("");
  const [amountInput, setAmountInput] = useState("25");
  const [note, setNote] = useState("");
  const [days, setDays] = useState<Days>(30);
  const [run, setRun] = useState<Run>({ phase: "form" });
  const [listsTick, setListsTick] = useState(0);
  const [connectedWallet, setConnectedWallet] = useState<ConnectedWalletInfo | null>(null);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [testEmailStatus, setTestEmailStatus] = useState<string | null>(null);
  const [testEmailBusy, setTestEmailBusy] = useState(false);

  const sendTestEmail = async () => {
    if (!recipientValidation.ok || deliveryMode !== "email" || !stock) return;
    setTestEmailBusy(true);
    setTestEmailStatus(null);
    try {
      const res = await window.fetch("/api/gift/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientEmail: recipientValidation.normalized,
          claimLink: `${window.location.origin}/verify?giftId=1`,
          stockName: stockName ?? stock.symbol,
          symbol: activeVenueQuote?.ticker ?? stock.symbol,
          shares: shares > 0 ? shares.toFixed(4) : "0.1800",
          amountUsd: amountOk ? amount.toFixed(2) : "25.00",
          chainLabel: selectedVenue === "base_mainnet" ? "Base Sepolia (Testnet)" : "Solana Devnet (Testnet)",
          claimableDays: days,
          note,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; mode?: string; id?: string; templateSource?: string; error?: string };
      if (!res.ok || !data.ok) {
        setTestEmailStatus(`Email failed: ${data.error ?? "unknown_error"}`);
      } else if (data.mode === "sent") {
        setTestEmailStatus(`✓ Email sent via Resend (ID: ${data.id ?? "ok"}, template: ${data.templateSource ?? "supabase"}).`);
      } else {
        setTestEmailStatus("Resend sandbox only delivers to your verified Resend account email — add a custom domain in Resend to send to any address.");
      }
    } catch {
      setTestEmailStatus("Network error testing email delivery.");
    } finally {
      setTestEmailBusy(false);
    }
  };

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
            ? "Enter the recipient's email address."
            : `Enter a compatible ${selectedVenue === "base_mainnet" ? "Base Mainnet (0x...)" : "Solana"} wallet address.`,
      };
    }
    const baseCheck = validateRecipientForChain(raw, selectedVenue);
    if (!baseCheck.ok) {
      return { ok: false as const, message: baseCheck.message };
    }
    if (deliveryMode === "email" && baseCheck.kind !== "email") {
      return {
        ok: false as const,
        message: "Wallet address detected — switch to Send to Wallet.",
      };
    }
    if (deliveryMode === "wallet" && baseCheck.kind !== "wallet") {
      return {
        ok: false as const,
        message: "Email detected — switch to Send to Email.",
      };
    }
    return baseCheck;
  }, [activeRecipientRaw, deliveryMode, selectedVenue]);

  const cleanedAmount = cleanAmount(amountInput);
  const amount = Number(cleanedAmount);
  const amountOk = Number.isFinite(amount) && amount >= MIN_USD;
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
          `Could not simulate transaction (${prep.ok ? "" : prep.error ?? "rpc_error"}). Check your Stellar Testnet wallet balance.`,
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
          signed.error ?? "Wallet declined signing.",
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
          `Submission failed (${sub.ok ? "missing_gift_id" : sub.error ?? "chain_error"}).`,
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
        recipientLabel={recipientValidation.ok ? recipientValidation.normalized : undefined}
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
          <p className="send-label">HOLIDAY GIFTING</p>
          <h1 className="send-title">
            Give someone{" "}
            <span className="send-title-italic" style={{ fontFamily: displayItalic.style.fontFamily }}>
              their first stock.
            </span>
          </h1>
          <p className="send-subtitle">
            ViApp is your Santa for real-world assets — send tokenized shares with a verifiable Share Certificate.
          </p>
        </header>

        <div className="send-cols">
          <div className="send-form-col">
            <div className="send-form send-form-card">
              <ConnectRow wallet={wallet} />

              {/* Compact Segmented Delivery Switch */}
              <div className="send-step-group">
                <p className="send-section-label">DELIVERY</p>
                <div className="send-segmented" role="tablist" aria-label="Delivery method">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === "email"}
                    onClick={() => setDeliveryMode("email")}
                    className={`send-seg-btn${deliveryMode === "email" ? " send-seg-btn-active" : ""}`}
                  >
                    Send to Email
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={deliveryMode === "wallet"}
                    onClick={() => setDeliveryMode("wallet")}
                    className={`send-seg-btn${deliveryMode === "wallet" ? " send-seg-btn-active" : ""}`}
                  >
                    Send to Wallet
                  </button>
                </div>
              </div>

              {/* Compact Pay With + Network Row */}
              <div className="send-two-col-compact">
                <div className="send-step-group">
                  <p className="send-section-label">PAY WITH</p>
                  <div className="send-segmented">
                    {(["XLM", "USDC"] as const).map((asset) => (
                      <button
                        key={asset}
                        type="button"
                        onClick={() => setFundingAsset(asset)}
                        className={`send-seg-btn${fundingAsset === asset ? " send-seg-btn-active" : ""}`}
                      >
                        {asset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="send-step-group">
                  <p className="send-section-label">NETWORK</p>
                  <div className="send-network-pills">
                    {NETWORKS.map((net) => (
                      <button
                        key={net.venue}
                        type="button"
                        disabled={net.comingSoon}
                        onClick={() => {
                          if (!net.comingSoon) setSelectedVenue(net.venue);
                        }}
                        className={`send-pill-sm${selectedVenue === net.venue ? " send-pill-sm-active" : ""}${net.comingSoon ? " send-pill-sm-disabled" : ""}`}
                      >
                        {net.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dedicated Recipient Input */}
              <div className="send-step-group">
                {deliveryMode === "email" ? (
                  <>
                    <p className="send-section-label">RECIPIENT EMAIL</p>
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
                  </>
                ) : (
                  <>
                    <p className="send-section-label">
                      RECIPIENT {selectedVenue === "base_mainnet" ? "BASE (0x...)" : "SOLANA"} WALLET
                    </p>
                    <input
                      type="text"
                      value={walletInput}
                      onChange={(e) => setWalletInput(e.target.value)}
                      placeholder={
                        selectedVenue === "base_mainnet"
                          ? "0x742d35Cc6634C0532925a3b844Bc454e4438f44e"
                          : "Solana wallet address"
                      }
                      aria-label="Recipient wallet address"
                      className={`send-recipient-input${
                        walletInput.trim() === ""
                          ? ""
                          : recipientValidation.ok
                            ? " send-recipient-ok"
                            : " send-recipient-err"
                      }`}
                    />
                  </>
                )}
                {activeRecipientRaw.trim() !== "" ? (
                  <p
                    role={recipientValidation.ok ? undefined : "alert"}
                    className={`send-recipient-msg ${recipientValidation.ok ? "send-recipient-msg-ok" : "send-recipient-msg-err"}`}
                  >
                    {recipientValidation.ok
                      ? deliveryMode === "email"
                        ? `Ready — email will include ${selectedVenue === "base_mainnet" ? "Base Sepolia" : "Solana Devnet"} claim & mint instructions.`
                        : `Verified ${selectedVenue === "base_mainnet" ? "Base Sepolia (0x...)" : "Solana Devnet"} wallet address.`
                      : recipientValidation.message}
                  </p>
                ) : null}
                {deliveryMode === "email" && recipientValidation.ok ? (
                  <div style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      disabled={testEmailBusy}
                      onClick={() => void sendTestEmail()}
                      className="send-pill-sm"
                    >
                      {testEmailBusy ? "Sending via Resend..." : "Send Test Gift Email (Resend)"}
                    </button>
                    {testEmailStatus ? (
                      <p style={{ margin: "6px 0 0", fontSize: 12, color: testEmailStatus.startsWith("✓") ? "#8cc5b7" : "#c9a45c" }}>
                        {testEmailStatus}
                      </p>
                    ) : null}
                  </div>
                ) : null}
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
                amountText={amountInput}
                onAmountText={setAmountInput}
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
              onRefund={async () => "Expired gifts can be refunded directly on GiftVault via Freighter."}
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
    </div>
  );
}
