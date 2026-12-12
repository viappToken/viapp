import { STELLAR_TESTNET_CCTP } from "@viapp/core/src/multi-venue.js";
import { DEFAULT_STELLAR_VAULT_CONTRACT_ID } from "@viapp/core/src/client/stellar.js";

export const dynamic = "force-dynamic";

export async function GET() {
  const toml = [
    'VERSION="2.2.0"',
    'NETWORK_PASSPHRASE="Test SDF Network ; September 2015"',
    'HORIZON_URL="https://horizon-testnet.stellar.org"',
    'SOROBAN_RPC_URL="https://soroban-testnet.stellar.org"',
    "",
    "[DOCUMENTATION]",
    'ORG_NAME="ViApp RWA Protocol"',
    'ORG_URL="https://web-rust-three-93.vercel.app"',
    'ORG_GITHUB="https://github.com/viappToken/viapp"',
    'ORG_DESCRIPTION="Protocol 30 Real-World Asset gifting, muxed deposit routing, multi-oracle price guard, and GPS-anchored encrypted real estate title deeds on Stellar."',
    "",
    "[VIAPP_PROTOCOL_30_CONTRACTS]",
    `GIFT_VAULT="${process.env.STELLAR_VAULT_CONTRACT_ID ?? DEFAULT_STELLAR_VAULT_CONTRACT_ID}"`,
    `LAND_DEED_VAULT="${process.env.STELLAR_LAND_REGISTRY_CONTRACT_ID ?? "CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC"}"`,
    `CCTP_ENTRY="${process.env.STELLAR_CCTP_ENTRY_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.cctpEntry}"`,
    `PRICE_ORACLE="${process.env.STELLAR_PRICE_ORACLE_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.priceOracle}"`,
    `DEPOSIT_ROUTER="${process.env.STELLAR_DEPOSIT_ROUTER_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.depositRouter}"`,
    `AGENT_POLICY="${process.env.STELLAR_AGENT_POLICY_CONTRACT_ID ?? STELLAR_TESTNET_CCTP.agentPolicy}"`,
    "",
  ].join("\n");

  return new Response(toml, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=300",
    },
  });
}
