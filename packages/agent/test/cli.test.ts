import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { buildLink, newStellarClaimKey } from "@viapp/core";
import { runCli } from "../src/cli.js";

describe("@viapp/agent Stellar CLI", () => {
  it("prints help text including Full Orbit Protocol 30 commands", async () => {
    const res = await runCli(["help"]);
    expect(res.code).toBe(0);
    expect(res.output).toContain("Protocol 30");
    expect(res.output).toContain("buy --ticker NVDA --usdc 5");
    expect(res.output).toContain("deposit-address");
  });

  it("lists all 9 Stellar stock SACs", async () => {
    const res = await runCli(["stocks"]);
    expect(res.code).toBe(0);
    const data = JSON.parse(res.output);
    expect(data.stocks).toHaveLength(9);
    expect(data.stocks[0].contractId).toMatch(/^C[A-Z2-7]{55}$/);
  });

  it("computes a Stellar quote for a valid G-address", async () => {
    const kp = Keypair.random();
    const res = await runCli(["quote", "NVDA", "25", kp.publicKey()]);
    expect(res.code).toBe(0);
    const data = JSON.parse(res.output);
    expect(data.ok).toBe(true);
    expect(data.chain).toBe("stellar");
    expect(data.stock.code).toBe("NVDA");
  });

  it("derives a Protocol 30 CAP-0084 W... muxed contract deposit address", async () => {
    const kp = Keypair.random();
    const res = await runCli([
      "deposit-address",
      "--owner",
      kp.publicKey(),
      "--ticker",
      "NVDA",
      "--recipient",
      "0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1",
    ]);
    expect(res.code).toBe(0);
    const data = JSON.parse(res.output);
    expect(data.ok).toBe(true);
    expect(data.muxedContractAddress.startsWith("W")).toBe(true);
    expect(data.muxedContractAddress.length).toBe(69);
  });

  it("runs multi-oracle guarded stock checkout via 'viapp buy'", async () => {
    const res = await runCli([
      "buy",
      "--ticker",
      "NVDA",
      "--usdc",
      "5",
      "--venue",
      "base",
      "--recipient",
      "0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1",
    ]);
    expect(res.code).toBe(0);
    const data = JSON.parse(res.output);
    expect(data.ok).toBe(true);
    expect(data.protocolVersion).toBe(30);
    expect(data.oracleGuard.status).toBe("verified");
    expect(data.quote.ticker).toBe("NVDA");
    expect(data.quote.netUsdcBridged).toBeGreaterThan(4);
  });

  it("verifies a valid Stellar gift link locally without exposing the secret", async () => {
    const claim = newStellarClaimKey();
    const link = buildLink("https://viapp.example", 42n, claim.privateKey);
    const res = await runCli(["verify-link", link]);
    expect(res.code).toBe(0);
    const data = JSON.parse(res.output);
    expect(data.ok).toBe(true);
    expect(data.giftId).toBe("42");
    expect(res.output).not.toContain(claim.privateKey);
  });
});
