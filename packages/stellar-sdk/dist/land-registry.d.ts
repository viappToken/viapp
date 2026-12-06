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
export declare class LandRegistryClient {
    readonly contractId: string;
    readonly rpcUrl: string;
    readonly networkPassphrase: string;
    constructor(config: LandRegistryClientConfig);
    private server;
    private simulateRead;
    nextDeedId(): Promise<bigint>;
    nextGrantId(): Promise<bigint>;
    getDeed(deedId: bigint): Promise<OnChainLandDeed | null>;
    getGrant(grantId: bigint): Promise<OnChainCopyGrant | null>;
    verifyDocumentHash(deedId: bigint, docHashHex: string): Promise<{
        matches: boolean;
        status: DeedStatusName;
        owner: string;
        notary: string | null;
        attestedAt: string;
    } | null>;
    prepareRegisterDeed(params: {
        owner: string;
        parcelHashHex: string;
        docHashHex: string;
        encryptedCid: string;
        jurisdiction: string;
        parcelRef: string;
        areaSqm: bigint;
        sacToken?: string | null;
    }): Promise<string>;
    prepareAttestDeed(notary: string, deedId: bigint): Promise<string>;
    prepareIssueCertifiedCopy(params: {
        issuer: string;
        deedId: bigint;
        grantKind: GrantKindName;
        claimKeyPublic: string;
        expirySec: bigint;
        sealedDocKeyHex: string;
        sealedNoteHex: string;
        keyProofHex: string;
    }): Promise<string>;
    submitSignedTx(signedXdr: string): Promise<{
        txHash: string;
        returnValue?: unknown;
    }>;
}
