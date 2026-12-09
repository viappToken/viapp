import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address,
  Asset,
  Contract,
  Keypair,
  Networks,
  Operation,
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
const HORIZON_URL = "https://horizon-testnet.stellar.org";
const TESTNET_USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const TESTNET_USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const CCTP_ENTRY_ID = "CCJHRLQF4UND4CVZOZXUSJQZJLH2JG3IQLP7KBKQLVLPLWSCISFTF7J7";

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

function buildBuyReqScVal({
  user,
  amount,
  destinationDomain,
  routeMode,
  mintRecipientHex,
  ticker,
  minSharesWad,
  maxFee,
  minFinalityThreshold,
  approvalExpirationLedger,
  maxWrapperFee,
  deadline,
}) {
  // Soroban struct fields MUST be sorted alphabetically by key name
  const entries = [
    ["amount", nativeToScVal(BigInt(amount), { type: "i128" })],
    ["approval_expiration_ledger", nativeToScVal(approvalExpirationLedger, { type: "u32" })],
    ["deadline", nativeToScVal(BigInt(deadline), { type: "u64" })],
    ["destination_domain", nativeToScVal(destinationDomain, { type: "u32" })],
    ["max_fee", nativeToScVal(BigInt(maxFee), { type: "i128" })],
    ["max_wrapper_fee", nativeToScVal(BigInt(maxWrapperFee), { type: "i128" })],
    ["min_finality_threshold", nativeToScVal(minFinalityThreshold, { type: "u32" })],
    ["min_shares_wad", nativeToScVal(BigInt(minSharesWad), { type: "i128" })],
    ["mint_recipient", xdr.ScVal.scvBytes(Buffer.from(mintRecipientHex, "hex"))],
    ["route_mode", nativeToScVal(routeMode, { type: "u32" })],
    ["ticker", nativeToScVal(ticker, { type: "symbol" })],
    ["user", new Address(user).toScVal()],
  ];
  return xdr.ScVal.scvMap(
    entries.map(([k, v]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: v })),
  );
}

async function main() {
  const secret = execFileSync("stellar", ["keys", "show", "viapp-cctp-deployer"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  const kp = Keypair.fromSecret(secret);
  const user = kp.publicKey();
  console.log("Buyer/Deployer:", user);

  const server = new rpc.Server(RPC_URL);
  const usdcAsset = new Asset("USDC", TESTNET_USDC_ISSUER);

  // 1. Check Horizon account for USDC trustline & balance
  const acctRes = await fetch(`${HORIZON_URL}/accounts/${user}`);
  if (!acctRes.ok) throw new Error(`Account lookup failed: ${acctRes.status}`);
  const acct = await acctRes.json();
  const usdcBalEntry = (acct.balances || []).find(
    (b) => b.asset_code === "USDC" && b.asset_issuer === TESTNET_USDC_ISSUER,
  );
  const usdcBal = Number(usdcBalEntry?.balance ?? "0");
  console.log("Current Circle Testnet USDC balance:", usdcBal);

  let xlmSwapTx = null;
  if (!usdcBalEntry || usdcBal < 60) {
    console.log("Swapping 50 XLM -> Circle Testnet USDC via native Stellar SDEX...");
    const sourceAccount = await server.getAccount(user);
    const tb = new TransactionBuilder(sourceAccount, {
      fee: "200000",
      networkPassphrase: Networks.TESTNET,
    });
    if (!usdcBalEntry) {
      tb.addOperation(Operation.changeTrust({ asset: usdcAsset }));
    }
    tb.addOperation(
      Operation.pathPaymentStrictSend({
        sendAsset: Asset.native(),
        sendAmount: "50.0000000",
        destination: user,
        destAsset: usdcAsset,
        destMin: "50.0000000",
        path: [],
      }),
    );
    const tx = tb.setTimeout(180).build();
    tx.sign(kp);
    xlmSwapTx = await submitAndWait(server, tx);
    console.log(`XLM -> USDC SDEX swap SUCCESS: tx=${xlmSwapTx.hash} ledger=${xlmSwapTx.ledger}`);
  }

  const latestLedgerInfo = await server.getLatestLedger();
  const latestLedger = latestLedgerInfo.sequence;
  const deadline = Math.floor(Date.now() / 1000) + 3600;
  const cctpContract = new Contract(CCTP_ENTRY_ID);

  // 2. Flow 1: Burn 25.0000007 Circle Testnet USDC -> Base Sepolia (Domain 6) for NVDA
  // Includes sub-10-stroop digit (7) to prove canonical rounding leaves 0 residual custody
  const baseRecipientHex = "0000000000000000000000007ba41dd2041ac7eb115bbaf48184c8d35a06f4b1";
  console.log("Submitting Flow 1 (NVDA -> Base Sepolia, Domain 6, 25.0000007 USDC)...");
  const src1 = await server.getAccount(user);
  const req1 = buildBuyReqScVal({
    user,
    amount: "250000007",
    destinationDomain: 6,
    routeMode: 0,
    mintRecipientHex: baseRecipientHex,
    ticker: "NVDA",
    minSharesWad: "150000000000000000",
    maxFee: "500000",
    minFinalityThreshold: 1000,
    approvalExpirationLedger: latestLedger + 30,
    maxWrapperFee: "5000000",
    deadline,
  });
  let tx1 = new TransactionBuilder(src1, {
    fee: "200000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(cctpContract.call("buy_stock_cross_chain", req1))
    .setTimeout(180)
    .build();
  tx1 = await server.prepareTransaction(tx1);
  tx1.sign(kp);
  const flow1 = await submitAndWait(server, tx1);
  const transferId1 = flow1.returnValue ? Buffer.from(scValToNative(flow1.returnValue)).toString("hex") : null;
  console.log(`Flow 1 (NVDA -> Base Sepolia) SUCCESS: tx=${flow1.hash} ledger=${flow1.ledger} transferId=${transferId1}`);

  // 3. Flow 2: Burn 15.0000000 Circle Testnet USDC -> Solana Devnet (Domain 5) for AAPL
  const solanaRecipientHex = "4d6b8e9a1c3f5b7d9e2a4c6e8f1a3b5c7d9e1f2a3b4c5d6e7f8a9b0c1d2e3f4a";
  console.log("Submitting Flow 2 (AAPL -> Solana Devnet, Domain 5, 15.0000000 USDC)...");
  const src2 = await server.getAccount(user);
  const latestLedger2 = (await server.getLatestLedger()).sequence;
  const req2 = buildBuyReqScVal({
    user,
    amount: "150000000",
    destinationDomain: 5,
    routeMode: 1,
    mintRecipientHex: solanaRecipientHex,
    ticker: "AAPL",
    minSharesWad: "50000000000000000",
    maxFee: "500000",
    minFinalityThreshold: 1000,
    approvalExpirationLedger: latestLedger2 + 30,
    maxWrapperFee: "5000000",
    deadline,
  });
  let tx2 = new TransactionBuilder(src2, {
    fee: "200000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(cctpContract.call("buy_stock_cross_chain", req2))
    .setTimeout(180)
    .build();
  tx2 = await server.prepareTransaction(tx2);
  tx2.sign(kp);
  const flow2 = await submitAndWait(server, tx2);
  const transferId2 = flow2.returnValue ? Buffer.from(scValToNative(flow2.returnValue)).toString("hex") : null;
  console.log(`Flow 2 (AAPL -> Solana Devnet) SUCCESS: tx=${flow2.hash} ledger=${flow2.ledger} transferId=${transferId2}`);

  // 4. Verify zero principal custody invariant on ViAppCctpEntry (balance === accrued_fees)
  const usdcContract = new Contract(TESTNET_USDC_SAC);
  const balSimTx = new TransactionBuilder(await server.getAccount(user), {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(usdcContract.call("balance", new Address(CCTP_ENTRY_ID).toScVal()))
    .setTimeout(60)
    .build();
  const balSim = await server.simulateTransaction(balSimTx);
  const entryUsdcBalance =
    rpc.Api.isSimulationSuccess(balSim) && balSim.result?.retval
      ? String(scValToNative(balSim.result.retval))
      : "unknown";
  const feesSimTx = new TransactionBuilder(await server.getAccount(user), {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(cctpContract.call("accrued_fees"))
    .setTimeout(60)
    .build();
  const feesSim = await server.simulateTransaction(feesSimTx);
  const accruedFees =
    rpc.Api.isSimulationSuccess(feesSim) && feesSim.result?.retval
      ? String(scValToNative(feesSim.result.retval))
      : "unknown";
  console.log("ViAppCctpEntry USDC balance:", entryUsdcBalance, "| accrued_fees:", accruedFees);
  if (entryUsdcBalance !== accruedFees) {
    throw new Error(`Principal custody invariant violated: balance=${entryUsdcBalance} !== accrued_fees=${accruedFees}`);
  }

  // 5. Persist live on-chain proof hashes into .deployments/testnet.json
  const manifest = JSON.parse(fs.readFileSync(deployJsonPath, "utf8"));
  manifest.cctpEntry = {
    ...(manifest.cctpEntry || {}),
    contractId: CCTP_ENTRY_ID,
    usdcSac: TESTNET_USDC_SAC,
    usdcIssuer: TESTNET_USDC_ISSUER,
    proofs: {
      buyer: user,
      xlmToUsdcSdexSwapTx:
        xlmSwapTx?.hash ??
        manifest.cctpEntry?.proofs?.xlmToUsdcSdexSwapTx ??
        "9ecf0aab17e7524917d36d581aea87a094ca6550c309e368b7cdb9c6f50b7036",
      xlmToUsdcSdexSwapLedger:
        xlmSwapTx?.ledger ?? manifest.cctpEntry?.proofs?.xlmToUsdcSdexSwapLedger ?? 6150430,
      baseSepoliaNvdaBurnTx: flow1.hash,
      baseSepoliaNvdaBurnLedger: flow1.ledger,
      baseSepoliaNvdaTransferId: transferId1,
      solanaDevnetAaplBurnTx: flow2.hash,
      solanaDevnetAaplBurnLedger: flow2.ledger,
      solanaDevnetAaplTransferId: transferId2,
      entryUsdcBalanceAfterBurns: entryUsdcBalance,
      verifiedAt: new Date().toISOString(),
    },
  };
  fs.writeFileSync(deployJsonPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("Saved verified Testnet CCTP proofs to .deployments/testnet.json!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
