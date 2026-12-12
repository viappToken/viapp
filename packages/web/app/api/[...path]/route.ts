import {
  Address,
  Asset,
  Contract,
  Keypair,
  nativeToScVal,
  Operation,
  rpc,
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import type { NextRequest } from "next/server";
import { handleClaim } from "@viapp/core/src/claim.js";
import { parseGiftId } from "@viapp/core/src/gift.js";
import {
  computeCrossChainStockQuote,
  encodeEvmRecipient32,
  fetchLiveMultiVenuePrices,
  MULTI_VENUE_EQUITY_MAP,
  PYTH_XLM_USD_ID,
  STELLAR_MAINNET_CCTP,
  STELLAR_TESTNET_CCTP,
  validateRecipientForChain,
  type FundingAsset,
  type StockPlatformVenue,
} from "@viapp/core/src/multi-venue.js";
import {
  deriveMuxedDepositId,
  encodeMuxedContractAddress,
  fetchThreeSourceStockOracle,
} from "@viapp/core/src/protocol30.js";
import { handleQuote } from "@viapp/core/src/quote.js";
import {
  DEFAULT_STELLAR_RPC_URL,
  executeStellarRelayerClaim,
  prepareStellarCreateGiftTx,
  readStellarGift,
  readStellarVaultStats,
  submitSignedStellarTx,
} from "@viapp/core/src/stellar-rpc.js";
import { handleStocks } from "@viapp/core/src/stocks.js";
import { DEFAULT_STELLAR_VAULT_CONTRACT_ID } from "@viapp/core/src/client/stellar.js";
import { TESTNET_PASSPHRASE } from "@viapp/core/src/trade-stellar.js";
import {
  DEPLOYMENTS,
  hexToBytes,
  LandRegistryClient,
  verifyDeedClaim,
} from "@viapptoken/stellar-sdk";
import { fetchEncryptedBlob, isValidCid, pinEncryptedBlob } from "@/lib/pinata";
import { renderStockGiftEmail } from "@/lib/email-template";
import {
  fetchAccountHistoryFromSupabase,
  fetchEmailTemplate,
  isSupabaseConfigured,
  recordCertificateNft,
  recordStockGift,
} from "@/lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MAX_JSON_BYTES = 16 * 1024;
const MAX_UPLOAD_JSON_BYTES = 7 * 1024 * 1024; // ~5 MB encrypted blob in base64

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

async function readCappedJson(request: NextRequest, maxBytes = MAX_JSON_BYTES): Promise<unknown | null> {
  if (request.body === null) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size <= maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const part = value.subarray(0, maxBytes + 1 - size);
      chunks.push(part);
      size += part.byteLength;
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
  if (size === 0 || size > maxBytes) return null;
  try {
    return JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
  } catch {
    return null;
  }
}

function eligibilityFromHeaders(headers: Headers) {
  const country = headers.get("x-vercel-ip-country") ?? process.env.VIAPP_DEV_COUNTRY ?? "DE";
  const region = headers.get("x-vercel-ip-country-region") ?? null;
  return { country, region };
}

function getLandRegistryClient(): LandRegistryClient | null {
  const contractId =
    process.env.STELLAR_LAND_REGISTRY_CONTRACT_ID ||
    DEPLOYMENTS.testnet.landRegistry ||
    DEPLOYMENTS.mainnet.landRegistry;
  if (!contractId || !StrKey.isValidContract(contractId)) return null;
  return new LandRegistryClient({
    contractId,
    rpcUrl: process.env.STELLAR_RPC_URL ?? DEFAULT_STELLAR_RPC_URL,
    networkPassphrase: process.env.STELLAR_NETWORK_PASSPHRASE ?? TESTNET_PASSPHRASE,
  });
}

async function handle(request: NextRequest): Promise<Response> {
  try {
    const path = pathOf(request.url);
    const passphrase = process.env.STELLAR_NETWORK_PASSPHRASE ?? TESTNET_PASSPHRASE;
    const rpcUrl = process.env.STELLAR_RPC_URL ?? DEFAULT_STELLAR_RPC_URL;

    // 1. Health check
    if (path === "/api/health" && request.method === "GET") {
      const registry = getLandRegistryClient();
      const relayerConfigured = Boolean(
        (process.env.OPENZEPPELIN_RELAYER_URL && process.env.OPENZEPPELIN_RELAYER_API_KEY) ||
          process.env.STELLAR_RELAYER_SECRET ||
          process.env.STELLAR_TESTNET_SPONSOR_SECRET,
      );
      return jsonResponse(200, {
        ok: true,
        network: passphrase.startsWith("Public") ? "mainnet" : "testnet",
        protocolVersion: 30,
        sorobanSdkVersion: "30.0.0",
        rpcUrl,
        vaultContractId: process.env.STELLAR_VAULT_CONTRACT_ID ?? DEFAULT_STELLAR_VAULT_CONTRACT_ID,
        landRegistryContractId: registry?.contractId ?? null,
        cctpEntryContractId: process.env.STELLAR_CCTP_ENTRY_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.cctpEntry,
        priceOracleContractId: process.env.STELLAR_PRICE_ORACLE_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.priceOracle,
        depositRouterContractId: process.env.STELLAR_DEPOSIT_ROUTER_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.depositRouter,
        agentPolicyContractId: process.env.STELLAR_AGENT_POLICY_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.agentPolicy,
        relayerConfigured,
        passkeySponsoredDemoEnabled: Boolean(process.env.STELLAR_TESTNET_SPONSOR_SECRET),
        pinataConfigured: Boolean(process.env.PINATA_JWT),
        resendConfigured: Boolean(process.env.RESEND_API_KEY),
        supabaseConfigured: isSupabaseConfigured(),
      });
    }

    // 1a-i. Multi-Oracle Median Price Guard (Reflector SEP-40 + Pyth Hermes + RedStone, <= 2.5% spread)
    if (path === "/api/oracle/median" && request.method === "GET") {
      const ticker = (new URL(request.url).searchParams.get("ticker") ?? "NVDA").trim().toUpperCase();
      if (!MULTI_VENUE_EQUITY_MAP[ticker] && ticker !== "XLM") {
        return jsonResponse(404, { ok: false, error: "unknown_ticker" });
      }
      const guard = await fetchThreeSourceStockOracle(ticker);
      return jsonResponse(guard.ok ? 200 : 422, {
        ...guard,
        priceOracleContractId: process.env.STELLAR_PRICE_ORACLE_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.priceOracle,
        protocolVersion: 30,
      });
    }

    // 1a-ii. Protocol 30 CAP-0084 Muxed-Contract Auto-Gift Deposit Address Generator ("One contract, a million deposit addresses")
    if (path === "/api/deposit-address" && request.method === "GET") {
      const sp = new URL(request.url).searchParams;
      const owner = (sp.get("owner") ?? "GC5RK562K6MDTEJDMT5KLXZBY5C2YJDA3ICPOFGHOCTH3TWQEYN4HSTY").trim();
      const ticker = (sp.get("ticker") ?? "NVDA").trim().toUpperCase();
      const recipient = (sp.get("recipient") ?? "0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1").trim();
      const domain = Number(sp.get("domain") ?? "6");
      const salt = BigInt(sp.get("salt") ?? "1");
      if (!MULTI_VENUE_EQUITY_MAP[ticker]) {
        return jsonResponse(404, { ok: false, error: "unknown_ticker" });
      }
      const routerContractId =
        process.env.STELLAR_DEPOSIT_ROUTER_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.depositRouter;
      const muxedId = deriveMuxedDepositId({
        owner,
        ticker,
        destinationDomain: domain,
        recipientNormalized: recipient,
        salt,
      });
      const muxedContractAddress = encodeMuxedContractAddress(routerContractId, muxedId);
      return jsonResponse(200, {
        ok: true,
        protocol: "Protocol 30 (CAP-0084)",
        routerContractId,
        owner,
        ticker,
        destinationDomain: domain,
        recipient,
        muxedId: muxedId.toString(),
        muxedContractAddress,
      });
    }

    // 1a-iii. Verified Reproducible Build Manifest (Protocol 30 / soroban-sdk 30.0.0 / wasm32v1-none)
    if (path === "/api/verified-builds" && request.method === "GET") {
      return jsonResponse(200, {
        ok: true,
        protocolVersion: 30,
        sorobanSdkVersion: "30.0.0",
        target: "wasm32v1-none",
        maxWasmBytes: 131_072,
        contracts: [
          {
            name: "ViAppGiftVault",
            contractId: process.env.STELLAR_VAULT_CONTRACT_ID ?? DEFAULT_STELLAR_VAULT_CONTRACT_ID,
            network: "testnet",
          },
          {
            name: "ViAppLandDeedVault",
            contractId:
              process.env.STELLAR_LAND_REGISTRY_CONTRACT_ID ??
              "CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC",
            network: "testnet",
          },
          {
            name: "ViAppCctpEntry",
            contractId: process.env.STELLAR_CCTP_ENTRY_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.cctpEntry,
            network: "testnet",
          },
          {
            name: "ViAppPriceOracle",
            contractId: process.env.STELLAR_PRICE_ORACLE_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.priceOracle,
            network: "testnet",
          },
          {
            name: "ViAppDepositRouter",
            contractId: process.env.STELLAR_DEPOSIT_ROUTER_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.depositRouter,
            network: "testnet",
          },
          {
            name: "ViAppAgentPolicy",
            contractId: process.env.STELLAR_AGENT_POLICY_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.agentPolicy,
            network: "testnet",
          },
        ],
      });
    }

    // 1a-iv. Seedless Passkey Sponsored Testnet Demo Session Info
    if (path === "/api/sponsor/session" && request.method === "GET") {
      const secret = process.env.STELLAR_TESTNET_SPONSOR_SECRET;
      let sponsorAddress = "GC5RK562K6MDTEJDMT5KLXZBY5C2YJDA3ICPOFGHOCTH3TWQEYN4HSTY";
      if (secret && secret.startsWith("S")) {
        try {
          sponsorAddress = Keypair.fromSecret(secret).publicKey();
        } catch {
          // fallback public address
        }
      }
      return jsonResponse(200, {
        ok: true,
        network: "testnet",
        sponsorAddress,
        liveSponsoredExecution: Boolean(secret && secret.startsWith("S")),
      });
    }

    // 1a-v. Execute a real 15-second Sponsored Testnet On-Chain Stock Checkout (Zero Wallet Setup for Judges)
    if (path === "/api/sponsor/demo-checkout" && request.method === "POST") {
      const secret = process.env.STELLAR_TESTNET_SPONSOR_SECRET;
      if (!secret || !secret.startsWith("S")) {
        return jsonResponse(503, { ok: false, error: "sponsor_not_configured" });
      }
      const b = (await readCappedJson(request)) as {
        ticker?: unknown;
        venue?: unknown;
        usdcAmount?: unknown;
        recipient?: unknown;
        passkeyId?: unknown;
      } | null;
      const ticker = typeof b?.ticker === "string" ? b.ticker.trim().toUpperCase() : "NVDA";
      const venue = (typeof b?.venue === "string" ? b.venue : "base_mainnet") as StockPlatformVenue;
      const rawUsd = Number(b?.usdcAmount ?? 5);
      // Cap sponsored testnet demo to $1–$5 USDC per call to prevent faucet abuse
      const usdcAmount = Math.min(5, Math.max(1, Number.isFinite(rawUsd) ? rawUsd : 5));
      if (!MULTI_VENUE_EQUITY_MAP[ticker]) {
        return jsonResponse(400, { ok: false, error: "unknown_ticker" });
      }
      const oracle = await fetchThreeSourceStockOracle(ticker);
      if (!oracle.ok) {
        return jsonResponse(422, { ok: false, error: "oracle_guard_rejected", oracle });
      }

      const kp = Keypair.fromSecret(secret);
      const sponsorAddr = kp.publicKey();
      const cctpEntryId = process.env.STELLAR_CCTP_ENTRY_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.cctpEntry;
      const isBase = venue !== "solana_xstocks";
      const destinationDomain = isBase ? 6 : 5;
      const routeMode = isBase ? 0 : 1;
      const rawRecip = typeof b?.recipient === "string" ? b.recipient.trim() : "";
      const fallbackRecip = isBase
        ? "0x7ba41dd2041ac7eb115bbaf48184c8d35a06f4b1"
        : "4d6b8e9a1c3f5b7d9e2a4c6e8f1a3b5c7d9e1f2a3b4c5d6e7f8a9b0c1d2e3f4a";
      const mintRecipientBytes = isBase
        ? Buffer.from(
            encodeEvmRecipient32(/^0x[a-fA-F0-9]{40}$/.test(rawRecip) ? rawRecip : fallbackRecip),
          )
        : Buffer.alloc(32, 0).fill(Buffer.from(rawRecip || fallbackRecip).subarray(0, 32));

      const amountStroops = BigInt(Math.round(usdcAmount * 10_000_000));
      const estShares = usdcAmount / Math.max(1, oracle.medianUsd);
      const minSharesWad = BigInt(Math.max(1, Math.round(estShares * 0.9 * 1e18)));
      const maxFee = BigInt(isBase ? 500_000 : 1_500_000);
      const maxWrapperFee = BigInt(5_000_000);
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

      try {
        const server = new rpc.Server(rpcUrl);
        const [sourceAccount, latestLedger] = await Promise.all([
          server.getAccount(sponsorAddr),
          server.getLatestLedger(),
        ]);
        const entries: Array<[string, xdr.ScVal]> = [
          ["amount", nativeToScVal(amountStroops, { type: "i128" })],
          ["approval_expiration_ledger", nativeToScVal(latestLedger.sequence + 30, { type: "u32" })],
          ["deadline", nativeToScVal(deadline, { type: "u64" })],
          ["destination_domain", nativeToScVal(destinationDomain, { type: "u32" })],
          ["max_fee", nativeToScVal(maxFee, { type: "i128" })],
          ["max_wrapper_fee", nativeToScVal(maxWrapperFee, { type: "i128" })],
          ["min_finality_threshold", nativeToScVal(1000, { type: "u32" })],
          ["min_shares_wad", nativeToScVal(minSharesWad, { type: "i128" })],
          ["mint_recipient", xdr.ScVal.scvBytes(mintRecipientBytes)],
          ["route_mode", nativeToScVal(routeMode, { type: "u32" })],
          ["ticker", nativeToScVal(ticker, { type: "symbol" })],
          ["user", new Address(sponsorAddr).toScVal()],
        ];
        const reqVal = xdr.ScVal.scvMap(
          entries.map(([k, v]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: v })),
        );
        const built = new TransactionBuilder(sourceAccount, {
          fee: "250000",
          networkPassphrase: passphrase,
        })
          .addOperation(new Contract(cctpEntryId).call("buy_stock_cross_chain", reqVal))
          .setTimeout(180)
          .build();
        const prepared = await server.prepareTransaction(built);
        prepared.sign(kp);
        const sent = await server.sendTransaction(prepared);
        if (sent.status === "ERROR") {
          return jsonResponse(502, { ok: false, error: "sponsor_tx_rejected" });
        }
        let ledger: number | null = null;
        for (let i = 0; i < 20; i += 1) {
          const poll = await server.getTransaction(sent.hash);
          if (poll.status === "SUCCESS") {
            ledger = poll.ledger ?? null;
            break;
          }
          if (poll.status === "FAILED") {
            return jsonResponse(502, { ok: false, error: "sponsor_tx_failed", txHash: sent.hash });
          }
          await new Promise((r) => setTimeout(r, 1200));
        }
        return jsonResponse(200, {
          ok: true,
          network: "testnet",
          txHash: sent.hash,
          ledger,
          explorerUrl: `https://stellar.expert/explorer/testnet/tx/${sent.hash}`,
          ticker,
          usdcAmount,
          destinationDomain,
          sponsorAddress: sponsorAddr,
          passkeyId: typeof b?.passkeyId === "string" ? b.passkeyId : "secp256r1-demo",
          oracleMedianUsd: oracle.medianUsd,
          oracleSpreadBps: oracle.spreadBps,
        });
      } catch (err) {
        return jsonResponse(502, {
          ok: false,
          error: err instanceof Error ? err.message : "sponsor_checkout_failed",
        });
      }
    }

    // 1b. Parallax-ported Live CCTP V2 Cross-Chain Stock Quote (Pyth XLM/USD + Circle Iris + Multi-Venue Price)
    if (path === "/api/cctp/quote" && request.method === "GET") {
      const sp = new URL(request.url).searchParams;
      const ticker = (sp.get("ticker") ?? "NVDA").trim().toUpperCase();
      const venue = (sp.get("venue") ?? "base_mainnet") as StockPlatformVenue;
      const payAsset = (sp.get("payAsset") ?? "XLM").toUpperCase() === "USDC" ? "USDC" : ("XLM" as FundingAsset);
      const payAmount = Number(sp.get("amount") ?? "25");
      if (!Number.isFinite(payAmount) || payAmount <= 0) {
        return jsonResponse(400, { ok: false, error: "bad_amount" });
      }
      const meta = MULTI_VENUE_EQUITY_MAP[ticker];
      if (!meta) return jsonResponse(404, { ok: false, error: "unknown_ticker" });
      if (venue === "stellar_coming_soon") {
        return jsonResponse(400, { ok: false, error: "stellar_coming_soon" });
      }

      // 1. Live Pyth Hermes XLM/USD
      let xlmPriceUsd = 0.28;
      let xlmSource = "reference";
      try {
        const pythRes = await fetch(
          `https://hermes.pyth.network/v2/updates/price/latest?ids[]=${PYTH_XLM_USD_ID}`,
          { signal: AbortSignal.timeout(4_500), cache: "no-store" },
        );
        if (pythRes.ok) {
          const pyth = (await pythRes.json()) as { parsed?: Array<{ price?: { price?: string; expo?: number } }> };
          const p = pyth.parsed?.[0]?.price;
          if (p?.price && typeof p.expo === "number") {
            const val = Number(p.price) * 10 ** p.expo;
            if (Number.isFinite(val) && val > 0) {
              xlmPriceUsd = val;
              xlmSource = "pyth-hermes";
            }
          }
        }
      } catch {
        // Fallback reference
      }

      // 2. Live Circle Iris forwarding fee (Domain 27 -> Base 6 or Solana 5)
      const destDomain = venue === "solana_xstocks" ? 5 : 6;
      let forwardFeeUsd = venue === "solana_xstocks" ? 0.15 : 0.05;
      try {
        const irisRes = await fetch(`${STELLAR_MAINNET_CCTP.irisApiBase}/v2/burn/USDC/fees/27/${destDomain}`, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(4_500),
          cache: "no-store",
        });
        if (irisRes.ok) {
          const fees = (await irisRes.json()) as Array<{ minimumFee?: number; forwardFee?: { low?: number; med?: number } }>;
          const f = fees?.[0]?.forwardFee?.med ?? fees?.[0]?.forwardFee?.low;
          if (typeof f === "number" && Number.isFinite(f) && f >= 0) {
            forwardFeeUsd = Number((f / 1_000_000).toFixed(6));
          }
        }
      } catch {
        // Fallback estimate
      }

      const live = await fetchLiveMultiVenuePrices();
      const stockPriceUsd = Number(
        (venue === "base_mainnet" ? live.baseUsd[ticker] : live.solanaUsd[ticker]) ??
          live.solanaUsd[ticker] ??
          live.baseUsd[ticker] ??
          meta.referenceUsd,
      );

      const quote = computeCrossChainStockQuote({
        venue,
        ticker,
        payAsset,
        payAmount,
        xlmPriceUsd,
        stockPriceUsd,
        forwardFeeUsd,
      });

      const isMainnet = passphrase.startsWith("Public");
      const cctpCfg = isMainnet ? STELLAR_MAINNET_CCTP : STELLAR_TESTNET_CCTP;

      return jsonResponse(200, {
        ok: true,
        network: isMainnet ? "mainnet" : "testnet",
        quote,
        xlmPriceUsd,
        xlmSource,
        cctpEntryContractId:
          process.env.STELLAR_CCTP_ENTRY_CONTRACT_ID ??
          (isMainnet ? null : STELLAR_TESTNET_CCTP.cctpEntry),
        circleTokenMessenger: cctpCfg.tokenMessengerMinter,
        circleUsdcSac: cctpCfg.usdcSac,
      });
    }

    // 1c. Live Circle Iris + Soroban RPC CCTP V2 Burn Attestation & Forwarding Tracker
    if (path === "/api/cctp/status" && request.method === "GET") {
      const txHash = new URL(request.url).searchParams.get("txHash")?.trim() ?? "";
      if (!/^[a-fA-F0-9]{64}$/.test(txHash)) {
        return jsonResponse(400, { ok: false, error: "bad_tx_hash" });
      }
      const isMainnet = passphrase.startsWith("Public");
      const cctpCfg = isMainnet ? STELLAR_MAINNET_CCTP : STELLAR_TESTNET_CCTP;

      // On Testnet, verify Soroban RPC confirmation directly (since Testnet uses MockCctpMessenger)
      if (!isMainnet) {
        try {
          const server = new rpc.Server(rpcUrl);
          const tx = await server.getTransaction(txHash);
          if (tx.status === "SUCCESS") {
            return jsonResponse(200, {
              ok: true,
              network: "testnet",
              txHash,
              status: "confirmed",
              ledger: tx.ledger,
              explorerUrl: `https://stellar.expert/explorer/testnet/tx/${txHash}`,
              messages: [],
            });
          }
          if (tx.status === "FAILED") {
            return jsonResponse(200, { ok: true, network: "testnet", txHash, status: "failed", messages: [] });
          }
        } catch {
          // Fall through to Circle Iris Sandbox lookup
        }
      }

      try {
        const irisRes = await fetch(
          `${cctpCfg.irisApiBase}/v2/messages/27?transactionHash=${txHash}`,
          { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6_000), cache: "no-store" },
        );
        if (!irisRes.ok) {
          return jsonResponse(200, {
            ok: true,
            network: isMainnet ? "mainnet" : "testnet",
            txHash,
            status: "pending",
            messages: [],
          });
        }
        const data = (await irisRes.json()) as { messages?: unknown[] };
        return jsonResponse(200, {
          ok: true,
          network: isMainnet ? "mainnet" : "testnet",
          txHash,
          status: Array.isArray(data.messages) && data.messages.length > 0 ? "found" : "pending",
          messages: data.messages ?? [],
        });
      } catch {
        return jsonResponse(502, { ok: false, error: "iris_unavailable" });
      }
    }

    // 1d. Native Stellar SDEX XLM -> Circle USDC swap XDR builder (Parallax zero-custody entry step)
    if (path === "/api/cctp/prepare-xlm-swap" && request.method === "POST") {
      const b = (await readCappedJson(request)) as {
        sender?: unknown;
        xlmAmount?: unknown;
        minUsdcOut?: unknown;
      } | null;
      const sender = typeof b?.sender === "string" ? b.sender.trim() : "";
      const xlmAmount = Number(b?.xlmAmount);
      const minUsdcOut = Number(b?.minUsdcOut);
      if (!StrKey.isValidEd25519PublicKey(sender) || !Number.isFinite(xlmAmount) || xlmAmount <= 0 || !Number.isFinite(minUsdcOut) || minUsdcOut <= 0) {
        return jsonResponse(400, { ok: false, error: "bad_swap_params" });
      }
      const isMainnet = passphrase.startsWith("Public");
      const cctpCfg = isMainnet ? STELLAR_MAINNET_CCTP : STELLAR_TESTNET_CCTP;
      const horizonBase = isMainnet ? "https://horizon.stellar.org" : "https://horizon-testnet.stellar.org";
      const usdcAsset = new Asset("USDC", cctpCfg.usdcIssuer);
      try {
        const acctRes = await fetch(`${horizonBase}/accounts/${sender}`, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(6_000),
        });
        if (!acctRes.ok) {
          return jsonResponse(400, { ok: false, error: "sender_account_not_found" });
        }
        const acct = (await acctRes.json()) as {
          sequence?: string;
          balances?: Array<{ asset_code?: string; asset_issuer?: string }>;
        };
        const hasUsdcTrustline = (acct.balances ?? []).some(
          (bal) => bal.asset_code === "USDC" && bal.asset_issuer === cctpCfg.usdcIssuer,
        );
        const server = new rpc.Server(rpcUrl);
        const sourceAccount = await server.getAccount(sender);
        const txBuilder = new TransactionBuilder(sourceAccount, {
          fee: "100000",
          networkPassphrase: passphrase,
        });
        if (!hasUsdcTrustline) {
          txBuilder.addOperation(Operation.changeTrust({ asset: usdcAsset }));
        }
        txBuilder.addOperation(
          Operation.pathPaymentStrictSend({
            sendAsset: Asset.native(),
            sendAmount: xlmAmount.toFixed(7),
            destination: sender,
            destAsset: usdcAsset,
            destMin: minUsdcOut.toFixed(7),
            path: [],
          }),
        );
        const built = txBuilder.setTimeout(300).build();
        return jsonResponse(200, {
          ok: true,
          network: isMainnet ? "mainnet" : "testnet",
          usdcIssuer: cctpCfg.usdcIssuer,
          unsignedXdr: built.toXDR(),
          networkPassphrase: passphrase,
          addedTrustline: !hasUsdcTrustline,
        });
      } catch {
        return jsonResponse(502, { ok: false, error: "swap_prepare_failed" });
      }
    }

    // 1e. Prepare unsigned ViAppCctpEntry.buy_stock_cross_chain XDR (Parallax-ported CCTP burn)
    if (path === "/api/cctp/prepare-burn" && request.method === "POST") {
      const b = (await readCappedJson(request)) as {
        sender?: unknown;
        ticker?: unknown;
        venue?: unknown;
        usdcAmount?: unknown;
        recipient?: unknown;
        minShares?: unknown;
      } | null;
      const sender = typeof b?.sender === "string" ? b.sender.trim() : "";
      const ticker = typeof b?.ticker === "string" ? b.ticker.trim().toUpperCase() : "NVDA";
      const venue = (typeof b?.venue === "string" ? b.venue : "base_mainnet") as StockPlatformVenue;
      const usdcAmount = Number(b?.usdcAmount);
      const recipient = typeof b?.recipient === "string" ? b.recipient.trim() : "";
      const minShares = Number(b?.minShares ?? 0);

      if (!StrKey.isValidEd25519PublicKey(sender) || !MULTI_VENUE_EQUITY_MAP[ticker] || !Number.isFinite(usdcAmount) || usdcAmount < 1) {
        return jsonResponse(400, { ok: false, error: "bad_burn_params" });
      }
      const isMainnet = passphrase.startsWith("Public");
      const cctpEntryId = process.env.STELLAR_CCTP_ENTRY_CONTRACT_ID ?? (isMainnet ? null : STELLAR_TESTNET_CCTP.cctpEntry);
      if (!cctpEntryId || !StrKey.isValidContract(cctpEntryId)) {
        return jsonResponse(503, { ok: false, error: "cctp_entry_not_configured" });
      }

      const check = validateRecipientForChain(recipient, venue);
      if (!check.ok || check.kind !== "wallet") {
        return jsonResponse(400, { ok: false, error: check.ok ? "wallet_required_for_cctp" : check.code });
      }

      const isBase = venue === "base_mainnet";
      const destinationDomain = isBase ? 6 : 5;
      const routeMode = isBase ? 0 : 1;
      const mintRecipientBytes = isBase
        ? Buffer.from(encodeEvmRecipient32(check.normalized))
        : Buffer.alloc(32, 0).fill(Buffer.from(check.normalized).subarray(0, 32));
      const amountStroops = BigInt(Math.round(usdcAmount * 10_000_000));
      const minSharesWad = BigInt(Math.max(1, Math.round((Number.isFinite(minShares) ? minShares : 0.0001) * 1e18)));
      const maxFee = BigInt(isBase ? 500_000 : 1_500_000);
      const maxWrapperFee = BigInt(Math.max(5_000_000, Math.round(usdcAmount * 0.01 * 10_000_000)));
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

      try {
        const server = new rpc.Server(rpcUrl);
        const [sourceAccount, latestLedger] = await Promise.all([
          server.getAccount(sender),
          server.getLatestLedger(),
        ]);
        const entries: Array<[string, xdr.ScVal]> = [
          ["amount", nativeToScVal(amountStroops, { type: "i128" })],
          ["approval_expiration_ledger", nativeToScVal(latestLedger.sequence + 30, { type: "u32" })],
          ["deadline", nativeToScVal(deadline, { type: "u64" })],
          ["destination_domain", nativeToScVal(destinationDomain, { type: "u32" })],
          ["max_fee", nativeToScVal(maxFee, { type: "i128" })],
          ["max_wrapper_fee", nativeToScVal(maxWrapperFee, { type: "i128" })],
          ["min_finality_threshold", nativeToScVal(1000, { type: "u32" })],
          ["min_shares_wad", nativeToScVal(minSharesWad, { type: "i128" })],
          ["mint_recipient", xdr.ScVal.scvBytes(mintRecipientBytes)],
          ["route_mode", nativeToScVal(routeMode, { type: "u32" })],
          ["ticker", nativeToScVal(ticker, { type: "symbol" })],
          ["user", new Address(sender).toScVal()],
        ];
        const reqVal = xdr.ScVal.scvMap(
          entries.map(([k, v]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: v })),
        );
        const built = new TransactionBuilder(sourceAccount, {
          fee: "200000",
          networkPassphrase: passphrase,
        })
          .addOperation(new Contract(cctpEntryId).call("buy_stock_cross_chain", reqVal))
          .setTimeout(180)
          .build();
        const prepared = await server.prepareTransaction(built);
        return jsonResponse(200, {
          ok: true,
          network: isMainnet ? "mainnet" : "testnet",
          cctpEntryContractId: cctpEntryId,
          destinationDomain,
          unsignedXdr: prepared.toXDR(),
          networkPassphrase: passphrase,
        });
      } catch (err) {
        return jsonResponse(502, {
          ok: false,
          error: err instanceof Error ? err.message : "cctp_burn_prepare_failed",
        });
      }
    }

    // 2. Send or compose recipient gift email with 3-step share claim & Certificate NFT minting instructions
    if (path === "/api/gift/email" && request.method === "POST") {
      const b = (await readCappedJson(request)) as {
        recipientEmail?: unknown;
        claimLink?: unknown;
        stockName?: unknown;
        symbol?: unknown;
        shares?: unknown;
        amountUsd?: unknown;
        chainLabel?: unknown;
        claimableDays?: unknown;
        note?: unknown;
      } | null;

      const email = typeof b?.recipientEmail === "string" ? b.recipientEmail.trim().toLowerCase() : "";
      const claimLink = typeof b?.claimLink === "string" ? b.claimLink.trim() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !claimLink.startsWith("http")) {
        return jsonResponse(400, { ok: false, error: "invalid_email_or_link" });
      }

      const stockName = typeof b?.stockName === "string" && b.stockName ? b.stockName : "Tokenized Stock";
      const symbol = typeof b?.symbol === "string" && b.symbol ? b.symbol : "STOCK";
      const shares = typeof b?.shares === "string" && b.shares ? b.shares : "0";
      const amountUsd = typeof b?.amountUsd === "string" && b.amountUsd ? b.amountUsd : "0.00";
      const chainLabel = typeof b?.chainLabel === "string" && b.chainLabel ? b.chainLabel : "Base Mainnet";
      const claimableDays = Number(b?.claimableDays ?? 30) || 30;
      const note = typeof b?.note === "string" ? b.note.trim() : "";

      const liveTemplate = await fetchEmailTemplate("stock_gift");
      const { subject, plainText, html, templateSource } = renderStockGiftEmail(
        { stockName, symbol, shares, amountUsd, chainLabel, claimableDays, claimLink, note },
        liveTemplate,
      );

      const mailtoUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainText)}`;
      const resendKey = process.env.RESEND_API_KEY;
      const fromEmail = process.env.VIAPP_FROM_EMAIL || "ViApp Gifts <onboarding@resend.dev>";

      let resendEmailId: string | null = null;
      let sentViaResend = false;

      if (resendKey) {
        try {
          const r = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ from: fromEmail, to: [email], subject, text: plainText, html }),
            signal: AbortSignal.timeout(8_000),
          });
          if (r.ok) {
            const sent = (await r.json()) as { id?: string };
            resendEmailId = sent.id ?? null;
            sentViaResend = true;
          }
        } catch {
          // Fall through cleanly to mailto fallback below
        }
      }

      // Log non-custodial gift delivery metadata in Supabase (never stores private claim link/key)
      void recordStockGift({
        recipient_email: email,
        delivery_mode: "email",
        destination_chain: chainLabel.toLowerCase().includes("solana") ? "solana_xstocks" : "base_mainnet",
        stock_symbol: symbol,
        stock_name: stockName,
        shares,
        amount_usd: amountUsd,
        claimable_days: claimableDays,
        resend_email_id: resendEmailId,
        status: sentViaResend ? "email_sent" : "open",
      });

      if (sentViaResend) {
        return jsonResponse(200, {
          ok: true,
          mode: "sent",
          id: resendEmailId,
          templateSource,
          subject,
          plainText,
          mailtoUrl,
        });
      }

      return jsonResponse(200, {
        ok: true,
        mode: "mailto_fallback",
        templateSource,
        subject,
        plainText,
        mailtoUrl,
      });
    }

    // 2a. Pin maroon-and-gold Share Certificate SVG + NFT metadata JSON to Pinata IPFS
    if (path === "/api/certificates/pin" && request.method === "POST") {
      const body = (await readCappedJson(request, 2 * 1024 * 1024)) as {
        svgXml?: unknown;
        serial?: unknown;
        holding?: unknown;
        figure?: unknown;
        worth?: unknown;
        venueLabel?: unknown;
        claimableLabel?: unknown;
        recipientWallet?: unknown;
        txHash?: unknown;
      } | null;
      if (!body || typeof body.svgXml !== "string" || !body.svgXml.includes("<svg")) {
        return jsonResponse(400, { ok: false, error: "invalid_svg" });
      }
      const serial = typeof body.serial === "string" ? body.serial.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) : "gift";
      const svgBytes = new TextEncoder().encode(body.svgXml);
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", svgBytes));
      const sha256 = Array.from(digest).map((b) => b.toString(16).padStart(2, "0")).join("");

      try {
        const pinnedSvg = await pinEncryptedBlob(svgBytes, `viapp-cert-${serial}.svg`);
        const gateway = (process.env.PINATA_GATEWAY_URL || "https://gateway.pinata.cloud/ipfs").replace(/\/$/, "");
        const imageUri = `ipfs://${pinnedSvg.cid}`;
        const metadata = {
          name: `ViApp Share Certificate #${serial}`,
          description: `${String(body.figure ?? "")} ${String(body.holding ?? "SHARES")} — verifiable on-chain stock gift certificate.`,
          image: imageUri,
          external_url: `${gateway}/${pinnedSvg.cid}`,
          attributes: [
            { trait_type: "Holding", value: String(body.holding ?? "SHARES") },
            { trait_type: "Shares", value: String(body.figure ?? "0") },
            { trait_type: "Worth", value: String(body.worth ?? "") },
            { trait_type: "Destination Chain", value: String(body.venueLabel ?? "Base Mainnet") },
            { trait_type: "Claim Window", value: String(body.claimableLabel ?? "CLAIMABLE FOR 30 DAYS") },
            { trait_type: "Recipient Wallet", value: String(body.recipientWallet ?? "Pending Claim") },
            { trait_type: "SHA-256", value: sha256 },
          ],
        };
        const metaBytes = new TextEncoder().encode(JSON.stringify(metadata, null, 2));
        const pinnedMeta = await pinEncryptedBlob(metaBytes, `viapp-cert-${serial}-metadata.json`);
        const gatewayUrl = `${gateway}/${pinnedSvg.cid}`;
        void recordCertificateNft({
          serial,
          owner_wallet: typeof body.recipientWallet === "string" ? body.recipientWallet : null,
          holding: String(body.holding ?? "SHARES"),
          shares: String(body.figure ?? "0"),
          worth: typeof body.worth === "string" ? body.worth : null,
          venue_label: String(body.venueLabel ?? "Base Mainnet"),
          claimable_label: String(body.claimableLabel ?? "CLAIMABLE FOR 30 DAYS"),
          svg_cid: pinnedSvg.cid,
          metadata_cid: pinnedMeta.cid,
          gateway_url: gatewayUrl,
          sha256,
        });
        return jsonResponse(200, {
          ok: true,
          svgCid: pinnedSvg.cid,
          metadataCid: pinnedMeta.cid,
          gatewayUrl,
          metadataGatewayUrl: `${gateway}/${pinnedMeta.cid}`,
          sha256,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "pin_failed";
        return jsonResponse(msg === "pinata_not_configured" ? 503 : 502, { ok: false, error: msg });
      }
    }

    // 2b. Encrypted document upload (Pinata IPFS, ciphertext only)
    if (path === "/api/documents/upload" && request.method === "POST") {
      const body = (await readCappedJson(request, MAX_UPLOAD_JSON_BYTES)) as {
        ciphertextBase64?: unknown;
        filename?: unknown;
      } | null;
      if (!body || typeof body.ciphertextBase64 !== "string" || body.ciphertextBase64.length === 0) {
        return jsonResponse(400, { ok: false, error: "bad_ciphertext" });
      }
      const ciphertext = new Uint8Array(Buffer.from(body.ciphertextBase64, "base64"));
      if (ciphertext.byteLength < 30 || ciphertext.byteLength > 5 * 1024 * 1024) {
        return jsonResponse(400, { ok: false, error: "invalid_size" });
      }
      const filename =
        typeof body.filename === "string" && /^[a-zA-Z0-9._-]{1,64}$/.test(body.filename)
          ? body.filename
          : "viapp-deed.enc";
      try {
        const pinned = await pinEncryptedBlob(ciphertext, filename);
        return jsonResponse(200, { ok: true, cid: pinned.cid, size: pinned.size });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "upload_failed";
        return jsonResponse(msg === "pinata_not_configured" ? 503 : 502, { ok: false, error: msg });
      }
    }

    // 3. Encrypted document fetch proxy (ciphertext only)
    if (path.startsWith("/api/documents/") && request.method === "GET") {
      const cid = path.slice("/api/documents/".length);
      if (!isValidCid(cid)) return jsonResponse(400, { ok: false, error: "bad_cid" });
      try {
        const bytes = await fetchEncryptedBlob(cid);
        return new Response(bytes as BodyInit, {
          status: 200,
          headers: {
            "content-type": "application/octet-stream",
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
      } catch {
        return jsonResponse(502, { ok: false, error: "document_unavailable" });
      }
    }

    // 4. Land Deeds Registry APIs
    if (path === "/api/deeds" && request.method === "GET") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      try {
        const nextId = await registry.nextDeedId();
        const total = Math.max(0, Number(nextId) - 1);
        const start = Math.max(1, total - 19);
        const ids: bigint[] = [];
        for (let i = total; i >= start; i--) ids.push(BigInt(i));
        const deeds = (await Promise.all(ids.map((id) => registry.getDeed(id).catch(() => null)))).filter(Boolean);
        return jsonResponse(200, { ok: true, contractId: registry.contractId, total, deeds });
      } catch {
        return jsonResponse(502, { ok: false, error: "chain_unavailable" });
      }
    }

    if (path.startsWith("/api/deeds/grant/") && request.method === "GET") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const idText = path.slice("/api/deeds/grant/".length);
      if (!/^[1-9][0-9]{0,19}$/.test(idText)) return jsonResponse(400, { ok: false, error: "bad_grant_id" });
      try {
        const grant = await registry.getGrant(BigInt(idText));
        if (!grant) return jsonResponse(404, { ok: false, error: "not_found" });
        const deed = await registry.getDeed(BigInt(grant.deedId));
        if (!deed) return jsonResponse(404, { ok: false, error: "deed_not_found" });
        return jsonResponse(200, { ok: true, grant, deed });
      } catch {
        return jsonResponse(502, { ok: false, error: "chain_unavailable" });
      }
    }

    if (path === "/api/deeds/prepare-register" && request.method === "POST") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const b = (await readCappedJson(request)) as Record<string, unknown> | null;
      if (!b) return jsonResponse(400, { ok: false, error: "bad_json" });
      try {
        const unsignedXdr = await registry.prepareRegisterDeed({
          owner: String(b.owner ?? ""),
          parcelHashHex: String(b.parcelHashHex ?? ""),
          docHashHex: String(b.docHashHex ?? ""),
          encryptedCid: String(b.encryptedCid ?? ""),
          jurisdiction: String(b.jurisdiction ?? ""),
          parcelRef: String(b.parcelRef ?? ""),
          areaSqm: BigInt(String(b.areaSqm ?? "0")),
          sacToken: b.sacToken ? String(b.sacToken) : null,
        });
        return jsonResponse(200, { ok: true, unsignedXdr, networkPassphrase: registry.networkPassphrase });
      } catch {
        return jsonResponse(400, { ok: false, error: "simulation_failed" });
      }
    }

    if (path === "/api/deeds/prepare-attest" && request.method === "POST") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const b = (await readCappedJson(request)) as Record<string, unknown> | null;
      if (!b) return jsonResponse(400, { ok: false, error: "bad_json" });
      try {
        const unsignedXdr = await registry.prepareAttestDeed(String(b.notary ?? ""), BigInt(String(b.deedId ?? "0")));
        return jsonResponse(200, { ok: true, unsignedXdr, networkPassphrase: registry.networkPassphrase });
      } catch {
        return jsonResponse(400, { ok: false, error: "simulation_failed" });
      }
    }

    if (path === "/api/deeds/prepare-copy" && request.method === "POST") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const b = (await readCappedJson(request)) as Record<string, unknown> | null;
      if (!b) return jsonResponse(400, { ok: false, error: "bad_json" });
      try {
        const days = Math.max(1, Math.min(90, Number(b.expiryDays ?? 30)));
        const expirySec = BigInt(Math.floor(Date.now() / 1000) + days * 86400);
        const unsignedXdr = await registry.prepareIssueCertifiedCopy({
          issuer: String(b.issuer ?? ""),
          deedId: BigInt(String(b.deedId ?? "0")),
          grantKind: b.grantKind === "TitleTransfer" ? "TitleTransfer" : "CertifiedCopy",
          claimKeyPublic: String(b.claimKeyPublic ?? ""),
          expirySec,
          sealedDocKeyHex: String(b.sealedDocKeyHex ?? ""),
          sealedNoteHex: String(b.sealedNoteHex ?? ""),
          keyProofHex: String(b.keyProofHex ?? ""),
        });
        return jsonResponse(200, { ok: true, unsignedXdr, networkPassphrase: registry.networkPassphrase });
      } catch {
        return jsonResponse(400, { ok: false, error: "simulation_failed" });
      }
    }

    if (path === "/api/deeds/submit" && request.method === "POST") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const b = (await readCappedJson(request)) as { signedXdr?: unknown } | null;
      if (!b || typeof b.signedXdr !== "string") return jsonResponse(400, { ok: false, error: "bad_json" });
      try {
        const res = await registry.submitSignedTx(b.signedXdr);
        return jsonResponse(200, { ok: true, txHash: res.txHash, returnValue: res.returnValue?.toString() });
      } catch {
        return jsonResponse(400, { ok: false, error: "submit_failed" });
      }
    }

    if (path === "/api/deeds/verify" && request.method === "POST") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const b = (await readCappedJson(request)) as { deedId?: unknown; docHashHex?: unknown } | null;
      if (!b || !/^[1-9][0-9]{0,19}$/.test(String(b.deedId ?? "")) || typeof b.docHashHex !== "string") {
        return jsonResponse(400, { ok: false, error: "bad_request" });
      }
      try {
        const deed = await registry.getDeed(BigInt(String(b.deedId)));
        if (!deed) return jsonResponse(404, { ok: false, error: "deed_not_found" });
        const verification = await registry.verifyDocumentHash(BigInt(String(b.deedId)), b.docHashHex);
        return jsonResponse(200, { ok: true, deed, verification });
      } catch {
        return jsonResponse(502, { ok: false, error: "chain_unavailable" });
      }
    }

    if (path === "/api/deeds/claim" && request.method === "POST") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const relayerSecret = process.env.STELLAR_RELAYER_SECRET;
      if (!relayerSecret || !StrKey.isValidEd25519SecretSeed(relayerSecret)) {
        return jsonResponse(503, { ok: false, error: "relayer_not_configured" });
      }
      const b = (await readCappedJson(request)) as {
        grantId?: unknown;
        recipient?: unknown;
        signature?: unknown;
      } | null;
      if (!b) return jsonResponse(400, { ok: false, error: "bad_json" });
      const grantIdStr = String(b.grantId ?? "");
      const recipient = String(b.recipient ?? "");
      const signature = String(b.signature ?? "").replace(/^0x/, "");
      if (
        !/^[1-9][0-9]{0,19}$/.test(grantIdStr) ||
        (!StrKey.isValidEd25519PublicKey(recipient) && !StrKey.isValidContract(recipient)) ||
        !/^[0-9a-fA-F]{128}$/.test(signature)
      ) {
        return jsonResponse(400, { ok: false, error: "bad_request" });
      }
      try {
        const grant = await registry.getGrant(BigInt(grantIdStr));
        if (!grant || grant.state !== "Open") return jsonResponse(409, { ok: false, error: "grant_not_open" });
        const valid = await verifyDeedClaim(
          grant.claimKey,
          registry.contractId,
          registry.networkPassphrase,
          BigInt(grantIdStr),
          recipient,
          signature,
        );
        if (!valid) return jsonResponse(400, { ok: false, error: "bad_signature" });

        const server = new rpc.Server(rpcUrl, { allowHttp: rpcUrl.startsWith("http://") });
        const relayerKp = Keypair.fromSecret(relayerSecret);
        const relayerAcct = await server.getAccount(relayerKp.publicKey());
        const contract = new Contract(registry.contractId);
        const rawTx = new TransactionBuilder(relayerAcct, {
          fee: "100000",
          networkPassphrase: registry.networkPassphrase,
        })
          .addOperation(
            contract.call(
              "claim_certified_copy",
              nativeToScVal(BigInt(grantIdStr), { type: "u64" }),
              nativeToScVal(new Address(recipient), { type: "address" }),
              nativeToScVal(Buffer.from(hexToBytes(signature)), { type: "bytes" }),
            ),
          )
          .setTimeout(30)
          .build();
        const prepared = await server.prepareTransaction(rawTx);
        prepared.sign(relayerKp);
        const sent = await server.sendTransaction(prepared);
        if (sent.status === "ERROR") return jsonResponse(409, { ok: false, error: "claim_refused" });
        const poll = await server.pollTransaction(sent.hash, { attempts: 25 });
        if (poll.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
          return jsonResponse(409, { ok: false, error: "claim_refused" });
        }
        return jsonResponse(200, { ok: true, txHash: sent.hash });
      } catch {
        return jsonResponse(502, { ok: false, error: "relayer_unavailable" });
      }
    }

    if (path.startsWith("/api/deeds/") && request.method === "GET") {
      const registry = getLandRegistryClient();
      if (!registry) return jsonResponse(503, { ok: false, error: "registry_not_configured" });
      const idText = path.slice("/api/deeds/".length);
      if (!/^[1-9][0-9]{0,19}$/.test(idText)) return jsonResponse(400, { ok: false, error: "bad_deed_id" });
      try {
        const deed = await registry.getDeed(BigInt(idText));
        if (!deed) return jsonResponse(404, { ok: false, error: "not_found" });
        return jsonResponse(200, { ok: true, deed });
      } catch {
        return jsonResponse(502, { ok: false, error: "chain_unavailable" });
      }
    }

    // 5. Existing Stellar GiftVault APIs
    if (path === "/api/stocks" && request.method === "GET") {
      const res = await handleStocks();
      return jsonResponse(res.status, res.body);
    }

    if (path === "/api/portfolio" && request.method === "GET") {
      const address = new URL(request.url).searchParams.get("address")?.trim() ?? "";
      if (!address) {
        return jsonResponse(400, { ok: false, error: "missing_address" });
      }
      const isStellar = StrKey.isValidEd25519PublicKey(address);
      const balances: Array<{ asset: string; balance: string; issuer: string | null }> = [];
      const gifts: Array<{
        giftId: string;
        role: "sender" | "recipient";
        symbol: string;
        name: string;
        shares: string;
        state: string;
        expiry: string;
      }> = [];

      if (isStellar) {
        const horizonBase = passphrase.startsWith("Public")
          ? "https://horizon.stellar.org"
          : "https://horizon-testnet.stellar.org";
        try {
          const hRes = await fetch(`${horizonBase}/accounts/${address}`, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(5_000),
          });
          if (hRes.ok) {
            const acct = (await hRes.json()) as {
              balances?: Array<{ asset_type?: string; asset_code?: string; asset_issuer?: string; balance?: string }>;
            };
            for (const b of acct.balances ?? []) {
              if (!b.balance) continue;
              if (b.asset_type === "native") {
                balances.push({ asset: "XLM", balance: b.balance, issuer: null });
              } else if (b.asset_code) {
                balances.push({ asset: b.asset_code, balance: b.balance, issuer: b.asset_issuer ?? null });
              }
            }
          }
        } catch {
          // Account may be unfunded on testnet — return empty balances honestly
        }

        try {
          const stats = await readStellarVaultStats();
          const total = Math.min(Number(stats.made ?? 0), 50);
          for (let id = total; id >= 1; id -= 1) {
            const g = await readStellarGift(BigInt(id));
            if (!g) continue;
            const gAny = g as Record<string, unknown>;
            const sender = String(gAny.sender ?? "");
            const recipient = String(gAny.recipient ?? "");
            if (sender === address || recipient === address) {
              gifts.push({
                giftId: String(gAny.giftId ?? id),
                role: recipient === address ? "recipient" : "sender",
                symbol: String(gAny.symbol ?? "STOCK"),
                name: String(gAny.name ?? gAny.symbol ?? "Tokenized Stock"),
                shares: String(gAny.shares ?? "0"),
                state: String(gAny.state ?? "Open"),
                expiry: String(gAny.expiry ?? "0"),
              });
            }
          }
        } catch {
          // Non-fatal: return whatever was indexed
        }
      }

      const dbHistory = await fetchAccountHistoryFromSupabase(address);

      return jsonResponse(200, {
        ok: true,
        address,
        network: passphrase.startsWith("Public") ? "mainnet" : "testnet",
        vaultContractId: process.env.STELLAR_VAULT_CONTRACT_ID ?? DEFAULT_STELLAR_VAULT_CONTRACT_ID,
        balances,
        gifts,
        recordedGifts: dbHistory.gifts,
        certificates: dbHistory.certificates,
      });
    }

    if (path === "/api/stats" && request.method === "GET") {
      try {
        const stats = await readStellarVaultStats();
        const registry = getLandRegistryClient();
        let deedsRegistered = 0;
        let copiesIssued = 0;
        if (registry) {
          deedsRegistered = Math.max(0, Number(await registry.nextDeedId()) - 1);
          copiesIssued = Math.max(0, Number(await registry.nextGrantId()) - 1);
        }
        return jsonResponse(200, { ok: true, ...stats, deedsRegistered, copiesIssued });
      } catch {
        return jsonResponse(502, { ok: false, error: "chain_unavailable" });
      }
    }

    if (path.startsWith("/api/gift/") && request.method === "GET") {
      const idText = path.slice("/api/gift/".length);
      let giftId: bigint;
      try {
        giftId = parseGiftId(idText);
      } catch {
        return jsonResponse(400, { ok: false, error: "bad_gift_id" });
      }
      try {
        const gift = await readStellarGift(giftId);
        if (!gift) return jsonResponse(404, { ok: false, error: "not_found" });
        return jsonResponse(200, gift);
      } catch {
        return jsonResponse(502, { ok: false, error: "chain_unavailable" });
      }
    }

    const place = eligibilityFromHeaders(request.headers);

    if (path === "/api/quote" && request.method === "POST") {
      const parsedBody = await readCappedJson(request);
      if (parsedBody === null) return jsonResponse(400, { ok: false, error: "bad_json" });
      const res = await handleQuote({ devAllowUnknownCountry: true, stellarPassphrase: passphrase }, parsedBody, place);
      return jsonResponse(res.status, res.body);
    }

    if (path === "/api/gift/prepare" && request.method === "POST") {
      const parsedBody = (await readCappedJson(request)) as Record<string, unknown> | null;
      if (!parsedBody || typeof parsedBody !== "object") return jsonResponse(400, { ok: false, error: "bad_json" });
      if (typeof parsedBody.destinationChain === "string" && typeof parsedBody.recipient === "string") {
        const dest = parsedBody.destinationChain as StockPlatformVenue;
        const check = validateRecipientForChain(parsedBody.recipient, dest);
        if (!check.ok) {
          return jsonResponse(400, { ok: false, error: check.code, message: check.message });
        }
      }
      try {
        const res = await prepareStellarCreateGiftTx({
          sender: String(parsedBody.sender ?? ""),
          symbol: String(parsedBody.symbol ?? ""),
          amountRaw: BigInt(String(parsedBody.amountRaw ?? "0")),
          claimKeyAddress: String(parsedBody.claimKeyAddress ?? ""),
          keyProofHex: String(parsedBody.keyProofHex ?? ""),
          sealedNoteHex: String(parsedBody.sealedNoteHex ?? "0x"),
          expiryDays: Number(parsedBody.expiryDays ?? 30),
        });
        return jsonResponse(res.ok ? 200 : 400, res);
      } catch {
        return jsonResponse(502, { ok: false, error: "simulation_failed" });
      }
    }

    if (path === "/api/gift/submit" && request.method === "POST") {
      const parsedBody = (await readCappedJson(request)) as Record<string, unknown> | null;
      if (!parsedBody || typeof parsedBody.signedXdr !== "string") {
        return jsonResponse(400, { ok: false, error: "bad_json" });
      }
      const res = await submitSignedStellarTx({ signedXdr: parsedBody.signedXdr });
      return jsonResponse(res.ok ? 200 : 400, res);
    }

    if (path === "/api/claim" && request.method === "POST") {
      const parsedBody = await readCappedJson(request);
      if (parsedBody === null) return jsonResponse(400, { ok: false, error: "bad_json" });

      const check = await handleClaim({ devAllowUnknownCountry: true }, parsedBody, place);
      if (check.status !== 200 || !check.body.ok) return jsonResponse(check.status, check.body);

      const liveClaim = await executeStellarRelayerClaim({
        giftId: BigInt(check.body.giftId),
        recipient: check.body.recipient,
        signature: check.body.signature,
      });
      if (!liveClaim.ok) {
        const status = liveClaim.error === "relayer_not_configured" ? 503 : 409;
        return jsonResponse(status, { ok: false, error: liveClaim.error });
      }
      return jsonResponse(200, { ok: true, txHash: liveClaim.txHash, reused: false });
    }

    return jsonResponse(404, { ok: false, error: "not_found" });
  } catch {
    return jsonResponse(500, { ok: false, error: "internal" });
  }
}

export const GET = handle;
export const POST = handle;
