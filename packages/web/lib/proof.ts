// Deployed Stellar Testnet Soroban GiftVault contract behind ViApp.
export const STELLAR_VAULT_ID = "CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4";
export const STELLAR_ISSUER_ID = "GAJZNVL4IOXRII77S22CHDW7E2UWICAMWLFMX22B3YW2PVBQ7RLNNNFN";
export const STELLAR_RELAYER_ID = "GANCS3FFF5TPPCBCNO4MFTMEIMDK4BO2LJYTEBG57F3DNX7JRYJ5WTKH";

/** A hash or address formatted: CDG2MI...CBD4. */
export function shortHex(value: string): string {
  const clean = value.startsWith("0x") ? value.slice(2) : value;
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

export function txUrl(hash: string): string {
  const clean = hash.startsWith("0x") ? hash.slice(2) : hash;
  return `https://stellar.expert/explorer/testnet/tx/${clean}`;
}

export function addressUrl(address: string): string {
  if (address.startsWith("C")) {
    return `https://stellar.expert/explorer/testnet/contract/${address}`;
  }
  return `https://stellar.expert/explorer/testnet/account/${address}`;
}

/** The vault's Soroban contract on StellarExpert (Testnet). */
export function sourceUrl(address: string): string {
  const target = address.startsWith("C") ? address : STELLAR_VAULT_ID;
  return `https://stellar.expert/explorer/testnet/contract/${target}`;
}
