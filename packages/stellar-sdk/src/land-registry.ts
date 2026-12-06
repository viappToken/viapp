import {
  Account,
  Address,
  Contract,
  nativeToScVal,
  rpc,
  scValToNative,
  StrKey,
  TimeoutInfinite,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { bytesToHex, hexToBytes } from "./crypto.js";
import { STELLAR_NETWORKS } from "./deployments.js";

const READONLY_ACCOUNT = "GAZWESWQPZOIH2EH3IL37THBLKGLAC5FCHTLMWAXJGLKJPT4NRRIHN6B";

export type DeedStatusName = "Draft" | "Attested" | "Revoked";
export type GrantKindName = "CertifiedCopy" | "TitleTransfer";
export type GrantStateName = "Open" | "Claimed" | "Revoked";

export interface OnChainLandDeed {
  deedId: string;
  owner: string;
  parcelHashHex: string;
  docHashHex: string;
  encryptedCid: string;
  jurisdiction: string;
  parcelRef: string;
  areaSqm: string;
  sacToken: string | null;
  status: DeedStatusName;
  notary: string | null;
  attestedAt: string;
  createdAt: string;
}

export interface OnChainCopyGrant {
  grantId: string;
  deedId: string;
  issuer: string;
  grantKind: GrantKindName;
  claimKey: string;
  sealedDocKeyHex: string;
  sealedNoteHex: string;
  expiry: string;
  state: GrantStateName;
  claimedBy: string | null;
  claimedAt: string;
}

export interface LandRegistryClientConfig {
  contractId: string;
  rpcUrl?: string;
  networkPassphrase?: string;
}

function enumName<T extends string>(val: unknown, map: Record<number, T>, fallback: T): T {
  if (typeof val === "number" && map[val]) return map[val]!;
  if (typeof val === "string") return val as T;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0] as T;
  return fallback;
}

function asBytes(val: unknown): Uint8Array {
  if (val instanceof Uint8Array) return new Uint8Array(val.buffer, val.byteOffset, val.byteLength);
  return new Uint8Array(0);
}

export class LandRegistryClient {
  readonly contractId: string;
  readonly rpcUrl: string;
  readonly networkPassphrase: string;

  constructor(config: LandRegistryClientConfig) {
    this.contractId = config.contractId;
    this.rpcUrl = config.rpcUrl ?? STELLAR_NETWORKS.testnet.rpcUrl;
    this.networkPassphrase = config.networkPassphrase ?? STELLAR_NETWORKS.testnet.passphrase;
  }

  private server(): rpc.Server {
    return new rpc.Server(this.rpcUrl, { allowHttp: this.rpcUrl.startsWith("http://") });
  }

  private async simulateRead(method: string, args: xdr.ScVal[]): Promise<xdr.ScVal | null> {
    const contract = new Contract(this.contractId);
    const tx = new TransactionBuilder(new Account(READONLY_ACCOUNT, "0"), {
      fee: "100",
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(contract.call(method, ...args))
      .setTimeout(TimeoutInfinite)
      .build();
    const sim = await this.server().simulateTransaction(tx);
    if (rpc.Api.isSimulationSuccess(sim) && sim.result?.retval) {
      return sim.result.retval;
    }
    return null;
  }

  async nextDeedId(): Promise<bigint> {
    const val = await this.simulateRead("next_deed_id", []);
    return val ? BigInt(scValToNative(val)) : 1n;
  }

  async nextGrantId(): Promise<bigint> {
    const val = await this.simulateRead("next_grant_id", []);
    return val ? BigInt(scValToNative(val)) : 1n;
  }

  async getDeed(deedId: bigint): Promise<OnChainLandDeed | null> {
    const val = await this.simulateRead("get_deed", [nativeToScVal(deedId, { type: "u64" })]);
    if (!val || val.switch().name === "scvVoid") return null;
    const d = scValToNative(val) as Record<string, unknown> | null;
    if (!d) return null;
    return {
      deedId: String(d.deed_id ?? deedId),
      owner: String(d.owner ?? ""),
      parcelHashHex: bytesToHex(asBytes(d.parcel_hash)),
      docHashHex: bytesToHex(asBytes(d.doc_hash)),
      encryptedCid: String(d.encrypted_cid ?? ""),
      jurisdiction: String(d.jurisdiction ?? ""),
      parcelRef: String(d.parcel_ref ?? ""),
      areaSqm: String(d.area_sqm ?? "0"),
      sacToken: d.sac_token ? String(d.sac_token) : null,
      status: enumName(d.status, { 1: "Draft", 2: "Attested", 3: "Revoked" }, "Draft"),
      notary: d.notary ? String(d.notary) : null,
      attestedAt: String(d.attested_at ?? "0"),
      createdAt: String(d.created_at ?? "0"),
    };
  }

  async getGrant(grantId: bigint): Promise<OnChainCopyGrant | null> {
    const val = await this.simulateRead("get_grant", [nativeToScVal(grantId, { type: "u64" })]);
    if (!val || val.switch().name === "scvVoid") return null;
    const g = scValToNative(val) as Record<string, unknown> | null;
    if (!g) return null;
    const pkBytes = asBytes(g.claim_key);
    return {
      grantId: String(g.grant_id ?? grantId),
      deedId: String(g.deed_id ?? "0"),
      issuer: String(g.issuer ?? ""),
      grantKind: enumName(g.grant_kind, { 1: "CertifiedCopy", 2: "TitleTransfer" }, "CertifiedCopy"),
      claimKey: pkBytes.length === 32 ? StrKey.encodeEd25519PublicKey(Buffer.from(pkBytes)) : "",
      sealedDocKeyHex: bytesToHex(asBytes(g.sealed_doc_key)),
      sealedNoteHex: bytesToHex(asBytes(g.sealed_note)),
      expiry: String(g.expiry ?? "0"),
      state: enumName(g.state, { 1: "Open", 2: "Claimed", 3: "Revoked" }, "Open"),
      claimedBy: g.claimed_by ? String(g.claimed_by) : null,
      claimedAt: String(g.claimed_at ?? "0"),
    };
  }

  async verifyDocumentHash(
    deedId: bigint,
    docHashHex: string,
  ): Promise<{ matches: boolean; status: DeedStatusName; owner: string; notary: string | null; attestedAt: string } | null> {
    const val = await this.simulateRead("verify_document", [
      nativeToScVal(deedId, { type: "u64" }),
      nativeToScVal(Buffer.from(hexToBytes(docHashHex)), { type: "bytes" }),
    ]);
    if (!val || val.switch().name === "scvVoid") return null;
    const res = scValToNative(val) as Record<string, unknown> | null;
    if (!res) return null;
    return {
      matches: Boolean(res.matches),
      status: enumName(res.status, { 1: "Draft", 2: "Attested", 3: "Revoked" }, "Draft"),
      owner: String(res.owner ?? ""),
      notary: res.notary ? String(res.notary) : null,
      attestedAt: String(res.attested_at ?? "0"),
    };
  }

  async prepareRegisterDeed(params: {
    owner: string;
    parcelHashHex: string;
    docHashHex: string;
    encryptedCid: string;
    jurisdiction: string;
    parcelRef: string;
    areaSqm: bigint;
    sacToken?: string | null;
  }): Promise<string> {
    const server = this.server();
    const acct = await server.getAccount(params.owner);
    const contract = new Contract(this.contractId);
    const sacScVal = params.sacToken
      ? nativeToScVal(new Address(params.sacToken), { type: "address" })
      : xdr.ScVal.scvVoid();

    const rawTx = new TransactionBuilder(acct, {
      fee: "100000",
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        contract.call(
          "register_deed",
          nativeToScVal(new Address(params.owner), { type: "address" }),
          nativeToScVal(Buffer.from(hexToBytes(params.parcelHashHex)), { type: "bytes" }),
          nativeToScVal(Buffer.from(hexToBytes(params.docHashHex)), { type: "bytes" }),
          nativeToScVal(params.encryptedCid, { type: "string" }),
          nativeToScVal(params.jurisdiction, { type: "string" }),
          nativeToScVal(params.parcelRef, { type: "string" }),
          nativeToScVal(params.areaSqm, { type: "u64" }),
          sacScVal,
        ),
      )
      .setTimeout(300)
      .build();
    const prepared = await server.prepareTransaction(rawTx);
    return prepared.toXDR();
  }

  async prepareAttestDeed(notary: string, deedId: bigint): Promise<string> {
    const server = this.server();
    const acct = await server.getAccount(notary);
    const contract = new Contract(this.contractId);
    const rawTx = new TransactionBuilder(acct, {
      fee: "100000",
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        contract.call(
          "attest_deed",
          nativeToScVal(new Address(notary), { type: "address" }),
          nativeToScVal(deedId, { type: "u64" }),
        ),
      )
      .setTimeout(300)
      .build();
    const prepared = await server.prepareTransaction(rawTx);
    return prepared.toXDR();
  }

  async prepareIssueCertifiedCopy(params: {
    issuer: string;
    deedId: bigint;
    grantKind: GrantKindName;
    claimKeyPublic: string;
    expirySec: bigint;
    sealedDocKeyHex: string;
    sealedNoteHex: string;
    keyProofHex: string;
  }): Promise<string> {
    const server = this.server();
    const acct = await server.getAccount(params.issuer);
    const contract = new Contract(this.contractId);
    const kindVal = params.grantKind === "TitleTransfer" ? 2 : 1;
    const rawTx = new TransactionBuilder(acct, {
      fee: "100000",
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        contract.call(
          "issue_certified_copy",
          nativeToScVal(new Address(params.issuer), { type: "address" }),
          nativeToScVal(params.deedId, { type: "u64" }),
          nativeToScVal(kindVal, { type: "u32" }),
          nativeToScVal(Buffer.from(StrKey.decodeEd25519PublicKey(params.claimKeyPublic)), { type: "bytes" }),
          nativeToScVal(params.expirySec, { type: "u64" }),
          nativeToScVal(Buffer.from(hexToBytes(params.sealedDocKeyHex)), { type: "bytes" }),
          nativeToScVal(Buffer.from(hexToBytes(params.sealedNoteHex)), { type: "bytes" }),
          nativeToScVal(Buffer.from(hexToBytes(params.keyProofHex)), { type: "bytes" }),
        ),
      )
      .setTimeout(300)
      .build();
    const prepared = await server.prepareTransaction(rawTx);
    return prepared.toXDR();
  }

  async submitSignedTx(signedXdr: string): Promise<{ txHash: string; returnValue?: unknown }> {
    const server = this.server();
    const tx = new Transaction(signedXdr, this.networkPassphrase);
    const sent = await server.sendTransaction(tx);
    if (sent.status === "ERROR") throw new Error("Soroban RPC rejected transaction.");
    const poll = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (poll.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new Error(`Transaction failed with status ${poll.status}`);
    }
    return {
      txHash: sent.hash,
      returnValue: poll.returnValue ? scValToNative(poll.returnValue) : undefined,
    };
  }
}
