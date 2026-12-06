"use client";

import { Keypair } from "@stellar/stellar-sdk";
import { getAddress, isConnected } from "@stellar/freighter-api";
import {
  decryptAndVerifyDocument,
  DEPLOYMENTS,
  hexToBytes,
  parseDeedLink,
  signDeedClaim,
  STELLAR_NETWORKS,
  unwrapDocKey,
} from "@viapptoken/stellar-sdk";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SiteNav } from "@/components/nav/SiteNav";
import { shortHex, txUrl } from "@/lib/proof";

type GrantBundle = {
  grant: {
    grantId: string;
    deedId: string;
    issuer: string;
    grantKind: "CertifiedCopy" | "TitleTransfer";
    sealedDocKeyHex: string;
    state: "Open" | "Claimed" | "Revoked";
    claimedBy: string | null;
  };
  deed: {
    deedId: string;
    owner: string;
    docHashHex: string;
    encryptedCid: string;
    jurisdiction: string;
    parcelRef: string;
    areaSqm: string;
    status: "Draft" | "Attested" | "Revoked";
    notary: string | null;
  };
};

export default function ClaimCertifiedDeedPage() {
  const params = useParams<{ id: string }>();
  const grantId = params?.id ?? "";

  const [claimSecret, setClaimSecret] = useState<string | null>(null);
  const [bundle, setBundle] = useState<GrantBundle | null>(null);
  const [recipient, setRecipient] = useState<string | null>(null);
  const [claimTx, setClaimTx] = useState<string | null>(null);
  const [verifiedPdfUrl, setVerifiedPdfUrl] = useState<string | null>(null);
  const [hashVerified, setHashVerified] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Immediately strip #claimSecret from URL bar and hold in sessionStorage
    const storageKey = `viapp:deed:${grantId}`;
    let secret: string | null = null;
    try {
      const parsed = parseDeedLink(window.location.href);
      if (parsed.grantId.toString() === grantId) {
        secret = parsed.claimSecret;
        window.sessionStorage.setItem(storageKey, secret);
      }
    } catch {
      secret = window.sessionStorage.getItem(storageKey);
    }
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    setClaimSecret(secret);

    fetch(`/api/deeds/grant/${grantId}`)
      .then((r) => r.json())
      .then((d: { ok?: boolean; grant?: GrantBundle["grant"]; deed?: GrantBundle["deed"]; error?: string }) => {
        if (d.ok && d.grant && d.deed) setBundle({ grant: d.grant, deed: d.deed });
        else setError(d.error ?? "Certified deed grant not found.");
      })
      .catch(() => setError("Could not reach Stellar RPC."));
  }, [grantId]);

  const connectRecipient = async () => {
    try {
      const conn = await isConnected();
      if (conn.isConnected) {
        const addr = await getAddress();
        if (addr.address) {
          setRecipient(addr.address);
          return;
        }
      }
    } catch {
      // Fallback to fresh local Stellar wallet
    }
    setRecipient(Keypair.random().publicKey());
  };

  const claimAndDecrypt = async () => {
    if (!bundle || !claimSecret) return;
    setBusy(true);
    setError(null);
    try {
      let target = recipient;
      if (!target) {
        target = Keypair.random().publicKey();
        setRecipient(target);
      }

      // 1. If grant is still Open, claim gaslessly on Soroban
      if (bundle.grant.state === "Open") {
        const health = (await (await fetch("/api/health")).json()) as { landRegistryContractId?: string };
        const registryId = health.landRegistryContractId ?? DEPLOYMENTS.testnet.landRegistry;
        const sig = await signDeedClaim(
          claimSecret,
          registryId,
          STELLAR_NETWORKS.testnet.passphrase,
          BigInt(bundle.grant.grantId),
          target,
        );
        const claimRes = await fetch("/api/deeds/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ grantId: bundle.grant.grantId, recipient: target, signature: sig }),
        });
        const claimJson = (await claimRes.json()) as { ok?: boolean; txHash?: string; error?: string };
        if (claimRes.ok && claimJson.ok && claimJson.txHash) {
          setClaimTx(claimJson.txHash);
        }
      }

      // 2. Unwrap AES document key locally & fetch encrypted ciphertext from Pinata proxy
      const docKey = await unwrapDocKey(claimSecret, hexToBytes(bundle.grant.sealedDocKeyHex));
      const encRes = await fetch(`/api/documents/${bundle.deed.encryptedCid}`);
      if (!encRes.ok) throw new Error("Could not fetch encrypted land document from IPFS.");
      const ciphertext = new Uint8Array(await encRes.arrayBuffer());

      // 3. Decrypt locally & verify SHA-256 against Soroban ledger hash
      const decrypted = await decryptAndVerifyDocument(ciphertext, docKey, bundle.deed.docHashHex);
      setHashVerified(decrypted.verified);
      if (decrypted.verified) {
        const blob = new Blob([decrypted.plaintext as BlobPart], { type: "application/pdf" });
        setVerifiedPdfUrl(URL.createObjectURL(blob));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Claim or decryption failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0b0a09", color: "#f5efe6" }}>
      <SiteNav page="home" />
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "96px 24px 80px" }}>
        <p style={{ fontSize: 12, letterSpacing: "0.2em", color: "#c9a86a" }}>
          CERTIFIED LAND DOCUMENT · STELLAR SOROBAN
        </p>
        <h1 style={{ fontSize: 36, fontFamily: "Georgia, serif", marginTop: 8 }}>
          {bundle ? bundle.deed.parcelRef : `Certified Deed Grant #${grantId}`}
        </h1>

        {error && <p style={{ color: "#e57373" }}>{error}</p>}

        {bundle && (
          <div style={{ border: "1px solid #2a241d", background: "#13110e", borderRadius: 10, padding: 24, marginTop: 20 }}>
            <p style={{ color: "#b5aca0", fontSize: 14 }}>
              Grant Type: <strong style={{ color: "#c9a86a" }}>{bundle.grant.grantKind}</strong> · Deed Status:{" "}
              <strong>{bundle.deed.status}</strong> · Jurisdiction: <strong>{bundle.deed.jurisdiction}</strong> · Area:{" "}
              <strong>{bundle.deed.areaSqm} m²</strong>
            </p>
            <p style={{ fontFamily: "monospace", fontSize: 12, color: "#8c8376", wordBreak: "break-all" }}>
              On-Chain SHA-256: {bundle.deed.docHashHex}
              <br />
              Encrypted IPFS CID: {bundle.deed.encryptedCid}
            </p>

            {!claimSecret ? (
              <p style={{ color: "#e57373", marginTop: 16 }}>
                Missing claim secret fragment (#S...). Ask the sender for the complete link.
              </p>
            ) : (
              <div style={{ marginTop: 20, display: "flex", gap: 12, flexWrap: "wrap" }}>
                {!recipient && (
                  <button
                    type="button"
                    onClick={() => void connectRecipient()}
                    style={{
                      padding: "10px 16px",
                      border: "1px solid #3d352a",
                      background: "transparent",
                      color: "#f5efe6",
                      borderRadius: 6,
                      cursor: "pointer",
                    }}
                  >
                    Connect Freighter (Optional)
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void claimAndDecrypt()}
                  style={{
                    padding: "12px 20px",
                    background: "#c9a86a",
                    color: "#0b0a09",
                    fontWeight: 700,
                    borderRadius: 6,
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {busy ? "Verifying & Decrypting…" : "Claim, Decrypt & Verify Land Certificate"}
                </button>
              </div>
            )}

            {recipient && <p style={{ fontSize: 12, color: "#9c9386", marginTop: 12 }}>Recipient: {shortHex(recipient)}</p>}
            {claimTx && (
              <p style={{ fontSize: 13, marginTop: 10 }}>
                On-chain claim receipt:{" "}
                <a href={txUrl(claimTx)} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a86a" }}>
                  {shortHex(claimTx)} on StellarExpert
                </a>
              </p>
            )}

            {hashVerified === true && verifiedPdfUrl && (
              <div style={{ marginTop: 20, padding: 16, border: "1px solid #2b4c3b", background: "#0e1d16", borderRadius: 8 }}>
                <p style={{ color: "#6ee7b7", fontWeight: 700, margin: 0 }}>
                  ✓ VERIFIED AGAINST SOROBAN LEDGER (SHA-256 EXACT MATCH)
                </p>
                <a
                  href={verifiedPdfUrl}
                  download={`${bundle.deed.parcelRef}.pdf`}
                  style={{ display: "inline-block", marginTop: 12, color: "#c9a86a", fontWeight: 600 }}
                >
                  Download Decrypted Land Certificate PDF →
                </a>
              </div>
            )}
            {hashVerified === false && (
              <p style={{ color: "#fca5a5", marginTop: 16, fontWeight: 700 }}>
                ✗ HASH MISMATCH — Document does not match the Soroban ledger record!
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
