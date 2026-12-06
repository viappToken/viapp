export declare function bytesToHex(bytes: Uint8Array): string;
export declare function hexToBytes(hex: string): Uint8Array;
export declare function sha256Bytes(data: Uint8Array): Promise<Uint8Array>;
export declare function sha256Hex(data: Uint8Array): Promise<string>;
export declare function computeParcelHash(jurisdiction: string, parcelRef: string): Promise<Uint8Array>;
export interface EncryptedDocument {
    /** Ciphertext blob: [0x01][12-byte IV][AES-256-GCM ciphertext + 16-byte tag] */
    ciphertext: Uint8Array;
    /** Raw 32-byte AES-256 document key */
    docKey: Uint8Array;
    /** SHA-256 hash of the original plaintext document (anchored on Soroban) */
    docHash: Uint8Array;
    /** Lowercase hex of docHash */
    docHashHex: string;
}
/**
 * Encrypts a land title / real estate PDF or image 100% locally in the browser or Node
 * before uploading ciphertext to IPFS/Pinata.
 */
export declare function encryptDocument(plaintext: Uint8Array): Promise<EncryptedDocument>;
/**
 * Decrypts ciphertext locally and verifies that sha256(plaintext) === expectedDocHashHex.
 * Throws if tampered or wrong key.
 */
export declare function decryptAndVerifyDocument(ciphertext: Uint8Array, docKey: Uint8Array, expectedDocHashHex: string): Promise<{
    plaintext: Uint8Array;
    verified: boolean;
    actualHashHex: string;
}>;
/** Wraps the 32-byte AES document key using the ephemeral Ed25519 claim secret so it can live on-chain. */
export declare function wrapDocKey(claimSecret: string, docKey: Uint8Array): Promise<Uint8Array>;
/** Unwraps `sealed_doc_key` from Soroban using the recipient's URL-fragment `#claimSecret`. */
export declare function unwrapDocKey(claimSecret: string, sealedDocKey: Uint8Array): Promise<Uint8Array>;
export declare function newClaimKey(): {
    secret: string;
    publicKey: string;
};
export declare function buildDeedLink(origin: string, grantId: bigint | number | string, claimSecret: string): string;
export declare function parseDeedLink(href: string): {
    origin: string;
    grantId: bigint;
    claimSecret: string;
};
export declare function deedRegisterDigest(registryContractId: string, networkPassphrase: string, issuer: string): Promise<Uint8Array>;
export declare function signDeedRegisterProof(claimSecret: string, registryContractId: string, networkPassphrase: string, issuer: string): Promise<string>;
export declare function verifyDeedRegisterProof(claimPublicKey: string, registryContractId: string, networkPassphrase: string, issuer: string, proofHex: string): Promise<boolean>;
export declare function deedClaimDigest(registryContractId: string, networkPassphrase: string, grantId: bigint, recipient: string): Promise<Uint8Array>;
export declare function signDeedClaim(claimSecret: string, registryContractId: string, networkPassphrase: string, grantId: bigint, recipient: string): Promise<string>;
export declare function verifyDeedClaim(claimPublicKey: string, registryContractId: string, networkPassphrase: string, grantId: bigint, recipient: string, signatureHex: string): Promise<boolean>;
