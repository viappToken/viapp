import { describe, expect, it } from "vitest";
import {
  buildVenueQuotesForStock,
  MULTI_VENUE_EQUITY_MAP,
  validateClaimWalletForChain,
  validateRecipientForChain,
} from "../src/multi-venue.js";

describe("Multi-Chain Stock Quoting & Strict Chain Compatibility (Base Mainnet + Solana + Stellar Coming Soon)", () => {
  it("maps all 9 core US stocks to Base Mainnet and Solana xStocks", () => {
    const tickers = ["AAPL", "NVDA", "TSLA", "MSFT", "AMZN", "GOOGL", "META", "SPY", "QQQ"];
    for (const t of tickers) {
      expect(MULTI_VENUE_EQUITY_MAP[t]?.base?.ticker).toBeTruthy();
      expect(MULTI_VENUE_EQUITY_MAP[t]?.solana?.ticker).toBe(`${t}x`);
    }
  });

  it("builds quotes with Base Mainnet and Solana active, and Stellar marked coming_soon", () => {
    const quotes = buildVenueQuotesForStock(
      "NVDA",
      "CAX6GMJ7R4SKDEPHDFPJJMGYXNBWNFUOLDZZIQUV3PMRIMDRGUEY3RZV",
      "142.20",
      { baseUsd: { NVDA: "145.10" }, solanaUsd: { NVDA: "145.50" } },
    );
    expect(quotes).toHaveLength(3);
    expect(quotes[0]?.venue).toBe("base_mainnet");
    expect(quotes[0]?.status).toBe("active");
    expect(quotes[0]?.priceUsd).toBe("145.10");
    expect(quotes[1]?.venue).toBe("solana_xstocks");
    expect(quotes[1]?.status).toBe("active");
    expect(quotes[1]?.priceUsd).toBe("145.50");
    expect(quotes[2]?.venue).toBe("stellar_coming_soon");
    expect(quotes[2]?.status).toBe("coming_soon");
  });

  it("strictly enforces chain compatibility for Base Mainnet recipients", () => {
    const evm = "0x742d35Cc6634C0532925a3b844Bc454e4438f44e";
    const sol = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
    const xlm = "GBD5W3V2R7C4X2J6L2M3N2P3Q4R5S6T7U2V3W2X3Y4Z5A6B7C2D3B6SL";

    expect(validateRecipientForChain(evm, "base_mainnet")).toEqual({
      ok: true,
      kind: "wallet",
      normalized: evm,
    });
    expect(validateRecipientForChain("Friend@Example.com", "base_mainnet")).toEqual({
      ok: true,
      kind: "email",
      normalized: "friend@example.com",
    });

    const solOnBase = validateRecipientForChain(sol, "base_mainnet");
    expect(solOnBase.ok).toBe(false);
    if (!solOnBase.ok) expect(solOnBase.code).toBe("wrong_chain_solana");

    const xlmOnBase = validateRecipientForChain(xlm, "base_mainnet");
    expect(xlmOnBase.ok).toBe(false);
    if (!xlmOnBase.ok) expect(xlmOnBase.code).toBe("wrong_chain_stellar");
  });

  it("strictly enforces chain compatibility for Solana recipients", () => {
    const evm = "0x742d35Cc6634C0532925a3b844Bc454e4438f44e";
    const sol = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
    const xlm = "GBD5W3V2R7C4X2J6L2M3N2P3Q4R5S6T7U2V3W2X3Y4Z5A6B7C2D3B6SL";

    expect(validateRecipientForChain(sol, "solana_xstocks")).toEqual({
      ok: true,
      kind: "wallet",
      normalized: sol,
    });

    const evmOnSol = validateRecipientForChain(evm, "solana_xstocks");
    expect(evmOnSol.ok).toBe(false);
    if (!evmOnSol.ok) expect(evmOnSol.code).toBe("wrong_chain_evm");

    const xlmOnSol = validateRecipientForChain(xlm, "solana_xstocks");
    expect(xlmOnSol.ok).toBe(false);
    if (!xlmOnSol.ok) expect(xlmOnSol.code).toBe("wrong_chain_stellar");
  });

  it("blocks Stellar Coming Soon selection for direct stock settlement", () => {
    const res = validateRecipientForChain("alice@example.com", "stellar_coming_soon");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("chain_coming_soon");
  });

  it("strictly validates claim wallet on the receiving end", () => {
    expect(validateClaimWalletForChain("0x742d35Cc6634C0532925a3b844Bc454e4438f44e", "base_mainnet").ok).toBe(true);
    expect(validateClaimWalletForChain("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", "base_mainnet").ok).toBe(false);
    expect(validateClaimWalletForChain("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", "solana_xstocks").ok).toBe(true);
    expect(validateClaimWalletForChain("0x742d35Cc6634C0532925a3b844Bc454e4438f44e", "solana_xstocks").ok).toBe(false);
  });
});
