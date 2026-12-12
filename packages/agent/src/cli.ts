#!/usr/bin/env node
import {
  computeCrossChainStockQuote,
  DEFAULT_STELLAR_VAULT_CONTRACT_ID,
  deriveMuxedDepositId,
  encodeMuxedContractAddress,
  fetchThreeSourceStockOracle,
  getStellarStocks,
  handleStellarQuote,
  MULTI_VENUE_EQUITY_MAP,
  parseLink,
  readStellarGift,
  readStellarVaultStats,
  STELLAR_TESTNET_CCTP,
  TESTNET_PASSPHRASE,
  validateRecipientForChain,
  type StockPlatformVenue,
} from "@viapp/core";

export interface CliResult {
  code: number;
  output: string;
}

function parseFlags(args: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        out[key] = true;
      } else {
        out[key] = next;
        i += 1;
      }
    }
  }
  return out;
}

export async function runCli(argv: string[]): Promise<CliResult> {
  const [cmd, ...rest] = argv;

  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    return {
      code: 0,
      output: [
        "viapp — Stellar Protocol 30 RWA Stock Checkout, Muxed Router & GiftVault CLI",
        "",
        "Commands:",
        "  buy --ticker NVDA --usdc 5 [--venue base|solana] [--recipient 0x...]  Multi-oracle guarded stock checkout",
        "  oracle --ticker NVDA                                                  3-source median price guard audit",
        "  deposit-address --owner G... --ticker NVDA --recipient 0x...          Derive Protocol 30 W... muxed address",
        "  stocks                                                                List deployed Stellar SAC stock catalog",
        "  quote <symbol> <usd> <G...>                                           Compute a Stellar stock gift quote",
        "  verify-link <url>                                                     Validate a /g/stellar/:id#S... gift link",
        "  stats                                                                 Read live GiftVault counts from RPC",
        "  gift <id>                                                             Read a gift record from GiftVault",
      ].join("\n"),
    };
  }

  if (cmd === "buy") {
    const flags = parseFlags(rest);
    const ticker = String(flags.ticker ?? "NVDA").trim().toUpperCase();
    const usdc = Number(flags.usdc ?? flags.amount ?? "5");
    const venueRaw = String(flags.venue ?? "base").toLowerCase();
    const venue: StockPlatformVenue = venueRaw.startsWith("sol") ? "solana_xstocks" : "base_mainnet";
    const recipient = typeof flags.recipient === "string" ? flags.recipient.trim() : null;

    if (!MULTI_VENUE_EQUITY_MAP[ticker]) {
      return { code: 1, output: JSON.stringify({ ok: false, error: `Unknown ticker: ${ticker}` }, null, 2) };
    }
    if (!Number.isFinite(usdc) || usdc < 1) {
      return { code: 1, output: JSON.stringify({ ok: false, error: "Amount --usdc must be >= 1" }, null, 2) };
    }
    if (recipient) {
      const check = validateRecipientForChain(recipient, venue);
      if (!check.ok) {
        return { code: 1, output: JSON.stringify({ ok: false, error: check.message }, null, 2) };
      }
    }

    const oracle = await fetchThreeSourceStockOracle(ticker);
    if (!oracle.ok) {
      return {
        code: 1,
        output: JSON.stringify(
          { ok: false, error: "oracle_guard_rejected", reason: oracle.reason, oracle },
          null,
          2,
        ),
      };
    }

    const quote = computeCrossChainStockQuote({
      venue,
      ticker,
      payAsset: "USDC",
      payAmount: usdc,
      xlmPriceUsd: 0.28,
      stockPriceUsd: oracle.medianUsd,
    });

    return {
      code: 0,
      output: JSON.stringify(
        {
          ok: true,
          mode: "stellar_testnet_cctp_checkout",
          protocolVersion: 30,
          cctpEntryContractId: STELLAR_TESTNET_CCTP.cctpEntry,
          usdcSac: STELLAR_TESTNET_CCTP.usdcSac,
          recipient: recipient ?? "(preview — pass --recipient 0x... to bind destination wallet)",
          oracleGuard: {
            status: oracle.status,
            medianUsd: oracle.medianUsd,
            spreadBps: oracle.spreadBps,
            maxSpreadBps: oracle.maxSpreadBps,
            feeds: oracle.feeds,
          },
          quote,
          nextStep:
            "POST https://web-rust-three-93.vercel.app/api/cctp/prepare-burn with { sender, ticker, venue, usdcAmount, recipient } to sign & submit via Freighter/Varial or Stellar CLI.",
        },
        null,
        2,
      ),
    };
  }

  if (cmd === "oracle") {
    const flags = parseFlags(rest);
    const ticker = String(flags.ticker ?? rest[0] ?? "NVDA").trim().toUpperCase();
    const oracle = await fetchThreeSourceStockOracle(ticker);
    return { code: oracle.ok ? 0 : 1, output: JSON.stringify(oracle, null, 2) };
  }

  if (cmd === "deposit-address") {
    const flags = parseFlags(rest);
    const owner = String(flags.owner ?? "").trim();
    const ticker = String(flags.ticker ?? "NVDA").trim().toUpperCase();
    const recipient = String(flags.recipient ?? "").trim();
    const domain = Number(flags.domain ?? "6");
    const routerContract = String(
      flags.router ?? process.env.STELLAR_DEPOSIT_ROUTER_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.depositRouter,
    ).trim();

    if (!owner || !recipient) {
      return {
        code: 1,
        output: "Usage: viapp deposit-address --owner <G...> --ticker NVDA --recipient <0x...> [--domain 6]",
      };
    }
    const muxedId = deriveMuxedDepositId({
      owner,
      ticker,
      destinationDomain: domain,
      recipientNormalized: recipient,
      salt: 1n,
    });
    const muxedAddress = encodeMuxedContractAddress(routerContract, muxedId);
    return {
      code: 0,
      output: JSON.stringify(
        {
          ok: true,
          protocol: "Protocol 30 (CAP-0084)",
          routerContractId: routerContract,
          ticker,
          destinationDomain: domain,
          muxedId: muxedId.toString(),
          muxedContractAddress: muxedAddress,
        },
        null,
        2,
      ),
    };
  }

  if (cmd === "stocks") {
    const stocks = getStellarStocks(TESTNET_PASSPHRASE);
    return { code: 0, output: JSON.stringify({ vault: DEFAULT_STELLAR_VAULT_CONTRACT_ID, stocks }, null, 2) };
  }

  if (cmd === "quote") {
    const [stock, usdAmount, wallet] = rest;
    if (!stock || !usdAmount || !wallet) {
      return { code: 1, output: "Usage: viapp quote <symbol> <usdAmount> <stellarPublicKey>" };
    }
    const res = handleStellarQuote({ stock, usdAmount, wallet, networkPassphrase: TESTNET_PASSPHRASE });
    return { code: res.status === 200 ? 0 : 1, output: JSON.stringify(res.body, null, 2) };
  }

  if (cmd === "verify-link") {
    const [url] = rest;
    if (!url) return { code: 1, output: "Usage: viapp verify-link <giftUrl>" };
    try {
      const parsed = parseLink(url);
      return {
        code: 0,
        output: JSON.stringify({ ok: true, origin: parsed.origin, giftId: parsed.giftId.toString(), chain: parsed.chain }),
      };
    } catch (err) {
      return { code: 1, output: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "invalid" }) };
    }
  }

  if (cmd === "stats") {
    const stats = await readStellarVaultStats();
    return { code: 0, output: JSON.stringify(stats, null, 2) };
  }

  if (cmd === "gift") {
    const [idText] = rest;
    if (!idText || !/^[1-9][0-9]*$/.test(idText)) {
      return { code: 1, output: "Usage: viapp gift <giftId>" };
    }
    const gift = await readStellarGift(BigInt(idText));
    if (!gift) return { code: 1, output: JSON.stringify({ ok: false, error: "not_found" }) };
    return { code: 0, output: JSON.stringify(gift, null, 2) };
  }

  return { code: 1, output: `Unknown command: ${cmd}. Run 'viapp help' for usage.` };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  runCli(process.argv.slice(2)).then((res) => {
    console.log(res.output);
    process.exit(res.code);
  });
}
