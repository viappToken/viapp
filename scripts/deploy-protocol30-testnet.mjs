import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const deployJsonPath = path.join(root, ".deployments/testnet.json");

const RPC_URL = "https://soroban-testnet.stellar.org";
const TESTNET_USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const ALIAS = "viapp-cctp-deployer";

const STELLAR_BIN =
  process.platform === "win32" && fs.existsSync("C:\\Users\\User\\.cargo\\bin\\stellar.exe")
    ? "C:\\Users\\User\\.cargo\\bin\\stellar.exe"
    : "stellar";
const WASM_DIR = path.join(root, "packages/contracts/dist-wasm");

function runStellar(args) {
  return execFileSync(STELLAR_BIN, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function submitAndWait(server, tx) {
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`sendTransaction ERROR: ${JSON.stringify(sent.errorResult ?? sent)}`);
  }
  const hash = sent.hash;
  for (let i = 0; i < 40; i += 1) {
    const res = await server.getTransaction(hash);
    if (res.status === "SUCCESS") {
      return { hash, ledger: res.ledger, returnValue: res.returnValue };
    }
    if (res.status === "FAILED") {
      throw new Error(`Transaction ${hash} FAILED`);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`Timeout waiting for tx ${hash}`);
}

async function invokeTx(server, kp, contractId, method, args) {
  const src = await server.getAccount(kp.publicKey());
  let tx = new TransactionBuilder(src, { fee: "250000", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(180)
    .build();
  tx = await server.prepareTransaction(tx);
  tx.sign(kp);
  return submitAndWait(server, tx);
}

async function main() {
  const secret = runStellar(["keys", "show", ALIAS]);
  const kp = Keypair.fromSecret(secret);
  const admin = kp.publicKey();
  const server = new rpc.Server(RPC_URL);
  console.log("Protocol 30 Deployer:", admin);

  // 1. Deploy ViAppPriceOracle (3-source median: Reflector + Pyth + RedStone, 900s max age, 250 bps = 2.5% max spread)
  const oracleWasm = path.join(WASM_DIR, "viapp_price_oracle.wasm");
  const oracleWasmHash = runStellar(["contract", "upload", "--wasm", oracleWasm, "--source-account", ALIAS, "--network", "testnet"]);
  const oracleId = runStellar([
    "contract", "deploy", "--wasm-hash", oracleWasmHash, "--source-account", ALIAS, "--network", "testnet", "--",
    "--admin", admin, "--max_age_secs", "900", "--max_spread_bps", "250",
  ]);
  console.log("ViAppPriceOracle:", oracleId, "| bytes:", fs.statSync(oracleWasm).size);

  // Live on-chain proof: push 3-source NVDA trio ($130.10 / $130.45 / $130.80 -> spread ~53 bps <= 250 bps)
  const oraclePushTx = await invokeTx(server, kp, oracleId, "push_trio", [
    new Address(admin).toScVal(),
    nativeToScVal("NVDA", { type: "symbol" }),
    nativeToScVal(13_010_000_000n, { type: "i128" }),
    nativeToScVal(13_045_000_000n, { type: "i128" }),
    nativeToScVal(13_080_000_000n, { type: "i128" }),
  ]);
  console.log(`Oracle push_trio(NVDA) SUCCESS: tx=${oraclePushTx.hash} ledger=${oraclePushTx.ledger}`);

  // 2. Deploy ViAppDepositRouter (Protocol 30 CAP-0084 muxed contract auto-buy deposit router)
  const routerWasm = path.join(WASM_DIR, "viapp_deposit_router.wasm");
  const routerWasmHash = runStellar(["contract", "upload", "--wasm", routerWasm, "--source-account", ALIAS, "--network", "testnet"]);
  const routerId = runStellar([
    "contract", "deploy", "--wasm-hash", routerWasmHash, "--source-account", ALIAS, "--network", "testnet", "--",
    "--admin", admin, "--usdc", TESTNET_USDC_SAC, "--settler", admin,
  ]);
  console.log("ViAppDepositRouter:", routerId, "| bytes:", fs.statSync(routerWasm).size);

  // Live on-chain proof: register_route(NVDA -> Base Sepolia) + route_deposit(5 USDC) + settle_routed(5 USDC)
  const baseRecipBytes = Buffer.from("0000000000000000000000007ba41dd2041ac7eb115bbaf48184c8d35a06f4b1", "hex");
  const regRouteTx = await invokeTx(server, kp, routerId, "register_route", [
    new Address(admin).toScVal(),
    nativeToScVal("NVDA", { type: "symbol" }),
    nativeToScVal(6, { type: "u32" }),
    xdr.ScVal.scvBytes(baseRecipBytes),
    nativeToScVal(10_000_000n, { type: "i128" }),
    nativeToScVal(1n, { type: "u64" }),
  ]);
  const muxedId = BigInt(scValToNative(regRouteTx.returnValue));
  console.log(`DepositRouter register_route(NVDA) SUCCESS: tx=${regRouteTx.hash} muxedId=${muxedId}`);

  const routeDepTx = await invokeTx(server, kp, routerId, "route_deposit", [
    new Address(admin).toScVal(),
    nativeToScVal(muxedId, { type: "u64" }),
    nativeToScVal(50_000_000n, { type: "i128" }), // 5 USDC
  ]);
  console.log(`DepositRouter route_deposit(5 USDC) SUCCESS: tx=${routeDepTx.hash} ledger=${routeDepTx.ledger}`);

  const settleDepTx = await invokeTx(server, kp, routerId, "settle_routed", [
    new Address(admin).toScVal(),
    nativeToScVal(muxedId, { type: "u64" }),
    nativeToScVal(50_000_000n, { type: "i128" }),
    new Address(admin).toScVal(),
  ]);
  console.log(`DepositRouter settle_routed(5 USDC) SUCCESS: tx=${settleDepTx.hash} ledger=${settleDepTx.ledger}`);

  // 3. Deploy ViAppAgentPolicy (Delegated Stock-Buying Agent Policy with hard daily USD cap & allowlisted tickers)
  const policyWasm = path.join(WASM_DIR, "viapp_agent_policy.wasm");
  const policyWasmHash = runStellar(["contract", "upload", "--wasm", policyWasm, "--source-account", ALIAS, "--network", "testnet"]);
  const policyId = runStellar([
    "contract", "deploy", "--wasm-hash", policyWasmHash, "--source-account", ALIAS, "--network", "testnet", "--",
    "--admin", admin,
  ]);
  console.log("ViAppAgentPolicy:", policyId, "| bytes:", fs.statSync(policyWasm).size);

  // Live on-chain proof: set_policy ($50/day cap, $25/tx max, [NVDA, AAPL, TSLA]) + authorize_execution ($5 NVDA)
  const expiresAt = BigInt(Math.floor(Date.now() / 1000) + 30 * 86400);
  const setPolicyTx = await invokeTx(server, kp, policyId, "set_policy", [
    new Address(admin).toScVal(),
    new Address(admin).toScVal(),
    nativeToScVal(500_000_000n, { type: "i128" }),
    nativeToScVal(250_000_000n, { type: "i128" }),
    xdr.ScVal.scvVec([
      nativeToScVal("NVDA", { type: "symbol" }),
      nativeToScVal("AAPL", { type: "symbol" }),
      nativeToScVal("TSLA", { type: "symbol" }),
    ]),
    nativeToScVal(expiresAt, { type: "u64" }),
  ]);
  console.log(`AgentPolicy set_policy SUCCESS: tx=${setPolicyTx.hash} ledger=${setPolicyTx.ledger}`);

  const authExecTx = await invokeTx(server, kp, policyId, "authorize_execution", [
    new Address(admin).toScVal(),
    new Address(admin).toScVal(),
    nativeToScVal("NVDA", { type: "symbol" }),
    nativeToScVal(50_000_000n, { type: "i128" }),
    nativeToScVal(6, { type: "u32" }),
  ]);
  console.log(`AgentPolicy authorize_execution($5 NVDA) SUCCESS: tx=${authExecTx.hash} ledger=${authExecTx.ledger}`);

  // 4. Record all Protocol 30 verified builds & live Testnet proofs in .deployments/testnet.json
  const manifest = JSON.parse(fs.readFileSync(deployJsonPath, "utf8"));
  manifest.protocolVersion = 30;
  manifest.sorobanSdkVersion = "30.0.0";
  manifest.protocol30 = {
    deployedAt: new Date().toISOString(),
    deployer: admin,
    verifiedBuilds: {
      giftVaultSha256: sha256File(path.join(WASM_DIR, "viapp_gift_vault.wasm")),
      landRegistrySha256: sha256File(path.join(WASM_DIR, "viapp_land_registry.wasm")),
      cctpEntrySha256: sha256File(path.join(WASM_DIR, "viapp_cctp_entry.wasm")),
      priceOracleSha256: sha256File(oracleWasm),
      depositRouterSha256: sha256File(routerWasm),
      agentPolicySha256: sha256File(policyWasm),
    },
    priceOracle: {
      contractId: oracleId,
      wasmHash: oracleWasmHash,
      wasmBytes: fs.statSync(oracleWasm).size,
      maxAgeSecs: 900,
      maxSpreadBps: 250,
      proofPushTrioNvdaTx: oraclePushTx.hash,
      proofPushTrioNvdaLedger: oraclePushTx.ledger,
    },
    depositRouter: {
      contractId: routerId,
      wasmHash: routerWasmHash,
      wasmBytes: fs.statSync(routerWasm).size,
      sampleMuxedId: muxedId.toString(),
      proofRegisterRouteTx: regRouteTx.hash,
      proofRouteDepositTx: routeDepTx.hash,
      proofRouteDepositLedger: routeDepTx.ledger,
      proofSettleRoutedTx: settleDepTx.hash,
    },
    agentPolicy: {
      contractId: policyId,
      wasmHash: policyWasmHash,
      wasmBytes: fs.statSync(policyWasm).size,
      proofSetPolicyTx: setPolicyTx.hash,
      proofAuthorizeExecTx: authExecTx.hash,
      proofAuthorizeExecLedger: authExecTx.ledger,
    },
  };
  fs.writeFileSync(deployJsonPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("Saved all Protocol 30 contracts & proofs to .deployments/testnet.json!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
