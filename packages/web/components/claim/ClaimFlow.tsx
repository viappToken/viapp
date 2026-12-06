"use client";

import { Keypair } from "@stellar/stellar-sdk";
import { getAddress as getFreighterAddress, isConnected as isFreighterConnected } from "@stellar/freighter-api";
import { useCallback, useEffect, useRef, useState } from "react";
import { claimGift, ClaimFlowError, loadGift, type GiftView } from "@viapp/core/src/client/claim.js";
import { useStocks } from "@/lib/stocks";
import { ClaimView, type SignInView, type View } from "./ClaimView";
import { forgetClaimKey, type ClaimKeyResult } from "./claimKey";

type LoadState =
  | { status: "loading" }
  | { status: "loaded"; gift: GiftView; note: string | null; expired: boolean }
  | { status: "invalid" }
  | { status: "failed"; error: unknown };

type ClaimState =
  | { status: "idle" }
  | { status: "opening" }
  | { status: "opened"; txHash: string; address: string }
  | { status: "failed"; error: unknown; started: boolean };

const LINK_CODES = new Set(["link_damaged", "link_invalid", "not_found"]);
const RETRY_CODES = new Set(["server_unreachable", "chain_unavailable", "unconfirmed", "declined"]);
const SENT_CODES = new Set(["unconfirmed", "not_claimed", "chain_unavailable"]);
const UNKNOWN_ERROR = "Something went wrong on our side. Try again in a minute.";

const messageOf = (error: unknown): string => (error instanceof ClaimFlowError ? error.message : UNKNOWN_ERROR);
const canRetry = (error: unknown): boolean => !(error instanceof ClaimFlowError) || RETRY_CODES.has(error.code);
const wasSent = (error: unknown): boolean => error instanceof ClaimFlowError && SENT_CODES.has(error.code);

function claimDeps() {
  return { fetch: window.fetch.bind(window), origin: window.location.origin };
}

export function ClaimFlow({ giftId, boot }: { giftId: string; boot: ClaimKeyResult }) {
  const stocks = useStocks();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [claim, setClaim] = useState<ClaimState>({ status: "idle" });
  const [declared, setDeclared] = useState(false);
  const [recipient, setRecipient] = useState<{ address: string; label: string } | null>(null);
  const lastRecipient = useRef<string | null>(null);
  const key = boot.key;

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await loadGift(claimDeps(), BigInt(giftId), key);
        if (cancelled) return;
        if (!result.keyMatches) {
          setLoad({ status: "invalid" });
          return;
        }
        const now = BigInt(Math.floor(Date.now() / 1000));
        setLoad({ status: "loaded", gift: result.gift, note: result.note, expired: result.gift.expiry <= now });
      } catch (error) {
        if (cancelled) return;
        setLoad(
          error instanceof ClaimFlowError && LINK_CODES.has(error.code)
            ? { status: "invalid" }
            : { status: "failed", error },
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt, giftId, key]);

  const reloadGift = useCallback(() => {
    setLoad({ status: "loading" });
    setAttempt((count) => count + 1);
  }, []);

  const connectStellarRecipient = useCallback(async () => {
    try {
      const conn = await isFreighterConnected();
      if (conn.isConnected) {
        const addr = await getFreighterAddress();
        if (addr.address) {
          setRecipient({ address: addr.address, label: "Freighter Wallet" });
          return;
        }
      }
    } catch {
      // Fallback below: generate a fresh local Ed25519 Stellar account in browser storage
    }
    const existing = window.localStorage.getItem("viapp:recipient:pub");
    if (existing && existing.startsWith("G")) {
      setRecipient({ address: existing, label: "Browser Stellar Wallet" });
      return;
    }
    const fresh = Keypair.random();
    try {
      window.localStorage.setItem("viapp:recipient:pub", fresh.publicKey());
    } catch {
      // Memory only
    }
    setRecipient({ address: fresh.publicKey(), label: "New Browser Stellar Wallet" });
  }, []);

  const run = useCallback(
    async (recipientAddress: string) => {
      if (key === null) return;
      lastRecipient.current = recipientAddress;
      setClaim({ status: "opening" });
      try {
        const { txHash } = await claimGift(claimDeps(), {
          giftId: BigInt(giftId),
          claimKey: key,
          recipient: recipientAddress,
          declaration: true,
        });
        forgetClaimKey(giftId);
        setClaim({ status: "opened", txHash, address: recipientAddress });
      } catch (error) {
        setClaim({ status: "failed", error, started: wasSent(error) });
      }
    },
    [giftId, key],
  );

  const retryClaim = useCallback(() => {
    const addr = lastRecipient.current;
    if (addr !== null) void run(addr);
  }, [run]);

  const worthOf = (gift: GiftView): string | null => {
    if (stocks.status !== "ready") return null;
    const price = stocks.stocks.find((stock) => stock.symbol === gift.symbol)?.priceUsd ?? null;
    const shares = Number(gift.shares);
    if (price === null || !Number.isFinite(shares)) return null;
    return `WORTH ABOUT $${(shares * price).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const signIn: SignInView =
    recipient === null
      ? {
          kind: "signedOut",
          storageBlocked: boot.storageBlocked,
          onSignIn: () => void connectStellarRecipient(),
        }
      : {
          kind: "signedIn",
          who: recipient.label,
          address: recipient.address,
          onSignOut: () => setRecipient(null),
          declared,
          onDeclared: setDeclared,
          onOpen: () => {
            if (declared) void run(recipient.address);
          },
        };

  let view: View;
  if (key === null) {
    view = { screen: "invalid" };
  } else if (load.status === "loading") {
    view = { screen: "loading" };
  } else if (load.status === "invalid") {
    view = { screen: "invalid" };
  } else if (load.status === "failed") {
    view = {
      screen: "error",
      gift: null,
      worth: null,
      message: messageOf(load.error),
      started: false,
      onRetry: canRetry(load.error) ? reloadGift : null,
    };
  } else {
    const { gift, note, expired } = load;
    const worth = worthOf(gift);
    if (claim.status === "opening") {
      view = { screen: "opening", gift, worth };
    } else if (claim.status === "opened") {
      view = { screen: "opened", gift, worth, note, txHash: claim.txHash, address: claim.address };
    } else if (claim.status === "failed") {
      view = {
        screen: "error",
        gift,
        worth,
        message: messageOf(claim.error),
        started: claim.started,
        onRetry: canRetry(claim.error) ? retryClaim : null,
      };
    } else if (gift.state === "Claimed") {
      view = { screen: "claimed", gift, worth };
    } else if (gift.state === "Refunded") {
      view = { screen: "refunded", gift, worth };
    } else if (expired) {
      view = { screen: "expired", gift, worth };
    } else {
      view = { screen: "ready", gift, worth, note, signIn };
    }
  }

  return <ClaimView view={view} />;
}
