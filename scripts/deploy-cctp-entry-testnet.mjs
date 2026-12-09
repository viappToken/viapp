import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const wasmPath = path.join(root, "packages/contracts/cctp-entry/target/wasm32v1-none/release/viapp_cctp_entry.wasm");
const deployJsonPath = path.join(root, ".deployments/testnet.json");

// Verified Stellar Testnet contracts (Circle Testnet USDC SAC + Testnet CCTP Messenger)
const TESTNET_USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const TESTNET_CCTP_MESSENGER = "CBNVUPC44B2JWP3MUSC2VIGRLT2WA6EM4L657HCTXISVFIQ33XMURETI";

function run(args) {
  return execFileSync("stellar", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

async function main() {
  if (!fs.existsSync(wasmPath)) {
    throw new Error(`Missing WASM at ${wasmPath}`);
  }

  // 1. Create / reuse a Testnet deployer identity funded via Friendbot
  const alias = "viapp-cctp-deployer";
  try {
    run(["keys", "address", alias]);
  } catch {
    run(["keys", "generate", alias, "--network", "testnet", "--fund"]);
  }
  const deployerAddr = run(["keys", "address", alias]);
  console.log("Deployer:", deployerAddr);

  // Ensure Friendbot funded
  await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(deployerAddr)}`).catch(() => undefined);

  // 2. Upload WASM
  const wasmHash = run([
    "contract",
    "upload",
    "--wasm",
    wasmPath,
    "--source-account",
    alias,
    "--network",
    "testnet",
  ]);
  console.log("WASM Hash:", wasmHash);

  // 3. Deploy ViAppCctpEntry with __constructor
  const contractId = run([
    "contract",
    "deploy",
    "--wasm-hash",
    wasmHash,
    "--source-account",
    alias,
    "--network",
    "testnet",
    "--",
    "--admin",
    deployerAddr,
    "--usdc",
    TESTNET_USDC_SAC,
    "--token_messenger",
    TESTNET_CCTP_MESSENGER,
    "--fee_recipient",
    deployerAddr,
    "--fee_bps",
    "25",
    "--min_fee",
    "3000000",
    "--min_transfer",
    "10000000",
    "--max_transfer",
    "10000000000000",
  ]);
  console.log("ViAppCctpEntry Contract ID:", contractId);

  // 4. Enable Domain 6 (Base Sepolia, EVM-style) and Domain 5 (Solana Devnet)
  run([
    "contract",
    "invoke",
    "--id",
    contractId,
    "--source-account",
    alias,
    "--network",
    "testnet",
    "--",
    "set_domain",
    "--domain",
    "6",
    "--evm_style",
    "true",
    "--forward",
    "true",
    "--max_forward_fee",
    "20000000",
    "--enabled",
    "true",
  ]);
  console.log("Enabled Domain 6 (Base Sepolia)");

  run([
    "contract",
    "invoke",
    "--id",
    contractId,
    "--source-account",
    alias,
    "--network",
    "testnet",
    "--",
    "set_domain",
    "--domain",
    "5",
    "--evm_style",
    "false",
    "--forward",
    "true",
    "--max_forward_fee",
    "20000000",
    "--enabled",
    "true",
  ]);
  console.log("Enabled Domain 5 (Solana Devnet)");

  // 5. Verify live on-chain quote() call on Stellar Testnet
  const quoteOut = run([
    "contract",
    "invoke",
    "--id",
    contractId,
    "--source-account",
    alias,
    "--network",
    "testnet",
    "--",
    "quote",
    "--amount",
    "250000000",
    "--destination_domain",
    "6",
    "--forward_fee",
    "500000",
  ]);
  console.log("Live On-Chain Quote (25 USDC -> Base Sepolia):", quoteOut);

  // 6. Save to .deployments/testnet.json
  const existing = fs.existsSync(deployJsonPath) ? JSON.parse(fs.readFileSync(deployJsonPath, "utf8")) : {};
  existing.cctpEntry = {
    contractId,
    wasmHash,
    usdcSac: TESTNET_USDC_SAC,
    tokenMessenger: TESTNET_CCTP_MESSENGER,
    domainsEnabled: [6, 5],
    deployedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(deployJsonPath), { recursive: true });
  fs.writeFileSync(deployJsonPath, JSON.stringify(existing, null, 2) + "\n");
  console.log("Saved to .deployments/testnet.json");
}

main().catch((err) => {
  console.error(err?.stderr?.toString?.() || err);
  process.exit(1);
});
