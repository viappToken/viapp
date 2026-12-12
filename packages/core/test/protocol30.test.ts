import { describe, expect, it } from "vitest";
import {
  computeMultiOracleMedian,
  decodeMuxedContractAddress,
  deriveMuxedDepositId,
  encodeMuxedContractAddress,
  isValidMuxedContractAddress,
} from "../src/protocol30.js";

const SAMPLE_CONTRACT = "CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7";

describe("Protocol 30 CAP-0084 Muxed Contract Deposit Addresses & Multi-Oracle Guard", () => {
  it("round-trips CAP-0084 W... muxed contract addresses with CRC16 checksum", () => {
    const muxedId = deriveMuxedDepositId({
      owner: "GC5RK562K6MDTEJDMT5KLXZBY5C2YJDA3ICPOFGHOCTH3TWQEYN4HSTY",
      ticker: "NVDA",
      destinationDomain: 6,
      recipientNormalized: "0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1",
      salt: 1n,
    });
    const addr = encodeMuxedContractAddress(SAMPLE_CONTRACT, muxedId);
    expect(addr.startsWith("W")).toBe(true);
    expect(addr.length).toBe(69);
    expect(isValidMuxedContractAddress(addr)).toBe(true);

    const decoded = decodeMuxedContractAddress(addr);
    expect(decoded.contractId).toBe(SAMPLE_CONTRACT);
    expect(decoded.muxedId).toBe(muxedId);

    // Tampering a single character invalidates CRC16 checksum
    const tampered = addr.slice(0, -1) + (addr.endsWith("A") ? "B" : "A");
    expect(isValidMuxedContractAddress(tampered)).toBe(false);
  });

  it("gives distinct deterministic deposit addresses per (user, ticker)", () => {
    const owner = "GC5RK562K6MDTEJDMT5KLXZBY5C2YJDA3ICPOFGHOCTH3TWQEYN4HSTY";
    const recip = "0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1";
    const idNvda = deriveMuxedDepositId({ owner, ticker: "NVDA", destinationDomain: 6, recipientNormalized: recip });
    const idAapl = deriveMuxedDepositId({ owner, ticker: "AAPL", destinationDomain: 6, recipientNormalized: recip });
    expect(idNvda).not.toBe(idAapl);
    expect(encodeMuxedContractAddress(SAMPLE_CONTRACT, idNvda)).not.toBe(
      encodeMuxedContractAddress(SAMPLE_CONTRACT, idAapl),
    );
  });

  it("computes 3-source median and rejects stale or >2.5% diverging quotes", () => {
    const now = 1_800_000_000;
    const tight = computeMultiOracleMedian(
      "NVDA",
      [
        { source: "Reflector (SEP-40)", priceUsd: 130.0, updatedAtSec: now - 10, live: true },
        { source: "Pyth Hermes", priceUsd: 130.5, updatedAtSec: now - 5, live: true },
        { source: "RedStone / Market", priceUsd: 131.0, updatedAtSec: now - 2, live: true },
      ],
      { nowSec: now },
    );
    expect(tight.ok).toBe(true);
    expect(tight.medianUsd).toBe(130.5);
    expect(tight.spreadBps).toBeLessThan(250);

    const diverging = computeMultiOracleMedian(
      "TSLA",
      [
        { source: "Reflector (SEP-40)", priceUsd: 300.0, updatedAtSec: now - 10, live: true },
        { source: "Pyth Hermes", priceUsd: 302.0, updatedAtSec: now - 5, live: true },
        { source: "RedStone / Market", priceUsd: 320.0, updatedAtSec: now - 2, live: true },
      ],
      { nowSec: now },
    );
    expect(diverging.ok).toBe(false);
    expect(diverging.status).toBe("diverging");

    const stale = computeMultiOracleMedian(
      "AAPL",
      [
        { source: "Reflector (SEP-40)", priceUsd: 225.0, updatedAtSec: now - 1200, live: true },
        { source: "Pyth Hermes", priceUsd: 225.2, updatedAtSec: now - 5, live: true },
        { source: "RedStone / Market", priceUsd: 225.4, updatedAtSec: now - 2, live: true },
      ],
      { nowSec: now },
    );
    expect(stale.ok).toBe(false);
    expect(stale.status).toBe("stale");
  });
});
