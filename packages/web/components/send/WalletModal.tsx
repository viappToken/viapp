"use client";

import { getAddress, isConnected, requestAccess } from "@stellar/freighter-api";
import { useEffect, useState } from "react";

export type ConnectedWalletInfo = {
  address: string;
  provider: "freighter";
};

type WalletModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onConnected: (info: ConnectedWalletInfo) => void;
};

export function WalletModal({ isOpen, onClose, onConnected }: WalletModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setIsConnecting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFreighter = async () => {
    setError(null);
    setIsConnecting(true);
    try {
      const conn = await isConnected();
      if (!conn.isConnected) {
        setError("Freighter wallet extension not detected. Install it from freighter.app and switch to Stellar Testnet.");
        return;
      }
      const access = await requestAccess();
      if (access.error) {
        setError(access.error);
        return;
      }
      const addr = access.address || (await getAddress()).address;
      if (addr && addr.startsWith("G")) {
        onConnected({ address: addr, provider: "freighter" });
        onClose();
        return;
      }
      setError("Could not read Stellar public key from Freighter.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect Freighter.");
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="send-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="send-modal-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="send-modal-close" onClick={onClose} aria-label="Close modal">
          ✕
        </button>

        <h3 className="send-modal-title">Connect Stellar Wallet</h3>
        <p className="send-modal-subtitle">
          Sign Soroban GiftVault transactions directly from your non-custodial Stellar wallet.
        </p>

        {error && (
          <p className="send-pending-text" style={{ color: "#ef4444", marginBottom: "16px" }}>
            {error}
          </p>
        )}

        <div className="send-modal-list">
          <button
            type="button"
            className="send-modal-option"
            onClick={() => void handleFreighter()}
            disabled={isConnecting}
          >
            <div className="send-modal-option-left">
              <span className="send-modal-icon">🚀</span>
              <div className="send-modal-text">
                <span className="send-modal-name">Freighter Wallet</span>
                <span className="send-modal-desc">Native Stellar &amp; Soroban browser extension</span>
              </div>
            </div>
            <span className="send-modal-badge send-modal-badge-stellar">Stellar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
