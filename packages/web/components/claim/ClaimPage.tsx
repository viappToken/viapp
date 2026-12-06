"use client";

import "./zodNoEval";
import { useEffect, useState } from "react";
import { ClaimFlow } from "./ClaimFlow";
import { takeClaimKey, type ClaimKeyResult } from "./claimKey";
import "./claim.css";

export function ClaimPage({ giftId }: { giftId: string; nonce?: string }) {
  const [boot, setBoot] = useState<ClaimKeyResult | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setBoot(takeClaimKey(giftId)), 0);
    return () => window.clearTimeout(timer);
  }, [giftId]);

  if (boot === null) return <div className="claim-page" data-boot="waiting" />;
  return <ClaimFlow giftId={giftId} boot={boot} />;
}
