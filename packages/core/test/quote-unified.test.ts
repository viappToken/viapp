import { describe, expect, it } from "vitest";
import { handleQuote } from "../src/quote.js";
import { handleStocks } from "../src/stocks.js";

const VALID_STELLAR_WALLET = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

describe("Stellar Quote and Stocks routing", () => {
  it("lists all 9 Stellar stock SACs with explicit priceSource", async () => {
    const res = await handleStocks({ networkPassphrase: TESTNET_PASSPHRASE, skipLiveFetch: true });
    expect(res.status).toBe(200);
    expect(res.body.chain).toBe("stellar");
    expect(res.body.priceSource).toBe("testnet_reference");
    expect(res.body.stocks.length).toBeGreaterThanOrEqual(9);
    expect(res.body.stocks.find((s) => s.code === "AAPL")).toBeDefined();
    expect(res.body.stocks.find((s) => s.code === "COIN")).toBeDefined();
  });

  it("routes handleQuote to Stellar for valid tickers", async () => {
    const res = await handleQuote(
      { devAllowUnknownCountry: true, stellarPassphrase: TESTNET_PASSPHRASE },
      { chain: "stellar", stock: "TSLA", usdAmount: "25", wallet: VALID_STELLAR_WALLET },
      { country: "DE", region: "BY" },
    );
    expect(res.status).toBe(200);
    if (res.status === 200 && res.body.ok) {
      expect(res.body.chain).toBe("stellar");
      expect(res.body.stock.code).toBe("TSLA");
      expect(res.body.expectedShares).toBeDefined();
    }
  });

  it("quotes NVDA and META on Stellar without requiring chain parameter", async () => {
    const resNvda = await handleQuote(
      { devAllowUnknownCountry: true, stellarPassphrase: TESTNET_PASSPHRASE },
      { stock: "NVDA", usdAmount: "30", wallet: VALID_STELLAR_WALLET },
      { country: "DE", region: null },
    );
    expect(resNvda.status).toBe(200);
    if (resNvda.status === 200 && resNvda.body.ok) {
      expect(resNvda.body.stock.code).toBe("NVDA");
      expect(resNvda.body.stock.priceSource).toBe("testnet_reference");
    }

    const resMeta = await handleQuote(
      { devAllowUnknownCountry: true, stellarPassphrase: TESTNET_PASSPHRASE },
      { stock: "META", usdAmount: "40", wallet: VALID_STELLAR_WALLET },
      { country: "DE", region: null },
    );
    expect(resMeta.status).toBe(200);
    if (resMeta.status === 200 && resMeta.body.ok) {
      expect(resMeta.body.stock.code).toBe("META");
    }
  });
});
