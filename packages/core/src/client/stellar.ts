import {
  Account,
  Address,
  Contract,
  nativeToScVal,
  TimeoutInfinite,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";

/**
 * Deployed and initialized Soroban GiftVault contract on Stellar Testnet.
 * Explorer: https://stellar.expert/explorer/testnet/contract/CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4
 */
export const DEFAULT_STELLAR_VAULT_CONTRACT_ID =
  "CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4";

export interface CreateGiftParams {
  sender: string;
  tokenAddress: string;
  amount: bigint;
  claimKey: Uint8Array;
  expiry: bigint;
  sealedNote: Uint8Array;
  keyProof: Uint8Array;
  vaultContractId: string;
}

export interface ClaimGiftParams {
  relayer: string;
  giftId: bigint;
  recipient: string;
  signature: Uint8Array;
  vaultContractId: string;
}

export interface RefundGiftParams {
  caller: string;
  giftId: bigint;
  vaultContractId: string;
}

export function buildCreateGiftOp(params: CreateGiftParams): xdr.Operation {
  const contract = new Contract(params.vaultContractId);
  return contract.call(
    "create_gift",
    nativeToScVal(new Address(params.sender), { type: "address" }),
    nativeToScVal(new Address(params.tokenAddress), { type: "address" }),
    nativeToScVal(params.amount, { type: "i128" }),
    nativeToScVal(params.claimKey, { type: "bytes" }),
    nativeToScVal(params.expiry, { type: "u64" }),
    nativeToScVal(params.sealedNote, { type: "bytes" }),
    nativeToScVal(params.keyProof, { type: "bytes" }),
  );
}

export function buildClaimOp(params: ClaimGiftParams): xdr.Operation {
  const contract = new Contract(params.vaultContractId);
  return contract.call(
    "claim",
    nativeToScVal(params.giftId, { type: "u64" }),
    nativeToScVal(new Address(params.recipient), { type: "address" }),
    nativeToScVal(params.signature, { type: "bytes" }),
  );
}

export function buildRefundOp(params: RefundGiftParams): xdr.Operation {
  const contract = new Contract(params.vaultContractId);
  return contract.call(
    "refund",
    nativeToScVal(params.giftId, { type: "u64" }),
  );
}

export interface BuildTxOptions {
  sourceAccount: Account;
  networkPassphrase: string;
  baseFee?: string;
}

export function buildCreateGiftTx(
  params: CreateGiftParams,
  options: BuildTxOptions,
): Transaction {
  return new TransactionBuilder(options.sourceAccount, {
    fee: options.baseFee ?? "100000",
    networkPassphrase: options.networkPassphrase,
  })
    .addOperation(buildCreateGiftOp(params))
    .setTimeout(TimeoutInfinite)
    .build();
}

export function buildClaimTx(
  params: ClaimGiftParams,
  options: BuildTxOptions,
): Transaction {
  return new TransactionBuilder(options.sourceAccount, {
    fee: options.baseFee ?? "100000",
    networkPassphrase: options.networkPassphrase,
  })
    .addOperation(buildClaimOp(params))
    .setTimeout(TimeoutInfinite)
    .build();
}

export function buildRefundTx(
  params: RefundGiftParams,
  options: BuildTxOptions,
): Transaction {
  return new TransactionBuilder(options.sourceAccount, {
    fee: options.baseFee ?? "100000",
    networkPassphrase: options.networkPassphrase,
  })
    .addOperation(buildRefundOp(params))
    .setTimeout(TimeoutInfinite)
    .build();
}
