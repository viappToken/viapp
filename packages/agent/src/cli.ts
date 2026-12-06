#!/usr/bin/env node
import {
  DEFAULT_STELLAR_VAULT_CONTRACT_ID,
  getStellarStocks,
  handleStellarQuote,
  parseLink,
  readStellarGift,
  readStellarVaultStats,
  TESTNET_PASSPHRASE,
} from "@viapp/core";

export interface CliResult {
  code: number;
  output: string;
}

export async function runCli(argv: string[]): Promise<CliResult> {
  const [cmd, ...rest] = argv;

  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    return {
      code: 0,
      output: [
        "viapp — Stellar Smart Contract GiftVault CLI",
        "",
        "Commands:",
        "  stocks                       List deployed Stellar SAC stock catalog",
        "  quote <symbol> <usd> <G...>  Compute a Stellar stock gift quote",
        "  verify-link <url>            Validate a /g/stellar/:id#S... gift link locally",
        "  stats                        Read live GiftVault counts from Stellar RPC",
        "  gift <id>                    Read a gift record from Stellar GiftVault",
      ].join("\n"),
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
