import { Keypair, StrKey } from "@stellar/stellar-sdk";
const VERSION_BYTE = 0x01;
const IV_BYTES = 12;
export function bytesToHex(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
        out += bytes[i].toString(16).padStart(2, "0");
    }
    return out;
}
export function hexToBytes(hex) {
    const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
    if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
        throw new Error("Invalid hex string");
    }
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) {
        out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
}
function getSubtle() {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle)
        throw new Error("Web Crypto subtle API is unavailable in this environment.");
    return subtle;
}
export async function sha256Bytes(data) {
    const buf = await getSubtle().digest("SHA-256", data);
    return new Uint8Array(buf);
}
export async function sha256Hex(data) {
    return bytesToHex(await sha256Bytes(data));
}
export async function computeParcelHash(jurisdiction, parcelRef) {
    const normalized = `${jurisdiction.trim().toUpperCase()}:${parcelRef.trim().toUpperCase()}`;
    return sha256Bytes(new TextEncoder().encode(normalized));
}
/**
 * Encrypts a land title / real estate PDF or image 100% locally in the browser or Node
 * before uploading ciphertext to IPFS/Pinata.
 */
export async function encryptDocument(plaintext) {
    const subtle = getSubtle();
    const docHash = await sha256Bytes(plaintext);
    const docKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const cryptoKey = await subtle.importKey("raw", docKey, "AES-GCM", false, ["encrypt"]);
    const encrypted = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, plaintext));
    const ciphertext = new Uint8Array(1 + IV_BYTES + encrypted.length);
    ciphertext[0] = VERSION_BYTE;
    ciphertext.set(iv, 1);
    ciphertext.set(encrypted, 1 + IV_BYTES);
    return {
        ciphertext,
        docKey,
        docHash,
        docHashHex: bytesToHex(docHash),
    };
}
/**
 * Decrypts ciphertext locally and verifies that sha256(plaintext) === expectedDocHashHex.
 * Throws if tampered or wrong key.
 */
export async function decryptAndVerifyDocument(ciphertext, docKey, expectedDocHashHex) {
    if (ciphertext.length < 1 + IV_BYTES + 17 || ciphertext[0] !== VERSION_BYTE) {
        throw new Error("Malformed encrypted document envelope.");
    }
    const subtle = getSubtle();
    const iv = ciphertext.slice(1, 1 + IV_BYTES);
    const body = ciphertext.slice(1 + IV_BYTES);
    const cryptoKey = await subtle.importKey("raw", docKey, "AES-GCM", false, ["decrypt"]);
    const plaintext = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv }, cryptoKey, body));
    const actualHashHex = await sha256Hex(plaintext);
    const cleanExpected = expectedDocHashHex.replace(/^0x/, "").toLowerCase();
    return {
        plaintext,
        verified: actualHashHex === cleanExpected,
        actualHashHex,
    };
}
async function deriveKeyWrappingKey(claimSecret) {
    if (!StrKey.isValidEd25519SecretSeed(claimSecret)) {
        throw new Error("Invalid Stellar Ed25519 claim secret.");
    }
    const subtle = getSubtle();
    const rawSeed = StrKey.decodeEd25519SecretSeed(claimSecret);
    const base = await subtle.importKey("raw", rawSeed, "HKDF", false, ["deriveKey"]);
    return subtle.deriveKey({
        name: "HKDF",
        hash: "SHA-256",
        salt: new TextEncoder().encode("viapp-deed-dockey-v1"),
        info: new TextEncoder().encode("aes-256-gcm"),
    }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
/** Wraps the 32-byte AES document key using the ephemeral Ed25519 claim secret so it can live on-chain. */
export async function wrapDocKey(claimSecret, docKey) {
    const kwk = await deriveKeyWrappingKey(claimSecret);
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const wrapped = new Uint8Array(await getSubtle().encrypt({ name: "AES-GCM", iv }, kwk, docKey));
    const out = new Uint8Array(1 + IV_BYTES + wrapped.length);
    out[0] = VERSION_BYTE;
    out.set(iv, 1);
    out.set(wrapped, 1 + IV_BYTES);
    return out;
}
/** Unwraps `sealed_doc_key` from Soroban using the recipient's URL-fragment `#claimSecret`. */
export async function unwrapDocKey(claimSecret, sealedDocKey) {
    if (sealedDocKey.length < 1 + IV_BYTES + 17 || sealedDocKey[0] !== VERSION_BYTE) {
        throw new Error("Invalid sealed_doc_key format.");
    }
    const kwk = await deriveKeyWrappingKey(claimSecret);
    const iv = sealedDocKey.slice(1, 1 + IV_BYTES);
    const body = sealedDocKey.slice(1 + IV_BYTES);
    const raw = await getSubtle().decrypt({ name: "AES-GCM", iv }, kwk, body);
    return new Uint8Array(raw);
}
export function newClaimKey() {
    const kp = Keypair.random();
    return { secret: kp.secret(), publicKey: kp.publicKey() };
}
export function buildDeedLink(origin, grantId, claimSecret) {
    const url = new URL(origin);
    if (!StrKey.isValidEd25519SecretSeed(claimSecret))
        throw new Error("Invalid claim secret");
    return `${url.origin}/d/stellar/${grantId.toString()}#${claimSecret}`;
}
export function parseDeedLink(href) {
    const url = new URL(href);
    const match = /^\/d\/stellar\/([1-9][0-9]{0,19})$/.exec(url.pathname);
    if (!match)
        throw new Error("Not a ViApp certified deed link.");
    const secret = url.hash.slice(1);
    if (!StrKey.isValidEd25519SecretSeed(secret))
        throw new Error("Damaged claim secret in link.");
    return { origin: url.origin, grantId: BigInt(match[1]), claimSecret: secret };
}
export async function deedRegisterDigest(registryContractId, networkPassphrase, issuer) {
    const networkHash = await sha256Bytes(new TextEncoder().encode(networkPassphrase));
    const prefix = new TextEncoder().encode("viapp:deed:register:");
    const contractBytes = new TextEncoder().encode(registryContractId);
    const issuerBytes = new TextEncoder().encode(issuer);
    const combined = new Uint8Array(prefix.length + networkHash.length + contractBytes.length + issuerBytes.length);
    let off = 0;
    combined.set(prefix, off);
    off += prefix.length;
    combined.set(networkHash, off);
    off += networkHash.length;
    combined.set(contractBytes, off);
    off += contractBytes.length;
    combined.set(issuerBytes, off);
    return sha256Bytes(combined);
}
export async function signDeedRegisterProof(claimSecret, registryContractId, networkPassphrase, issuer) {
    const kp = Keypair.fromSecret(claimSecret);
    const digest = await deedRegisterDigest(registryContractId, networkPassphrase, issuer);
    return bytesToHex(new Uint8Array(kp.sign(Buffer.from(digest))));
}
export async function verifyDeedRegisterProof(claimPublicKey, registryContractId, networkPassphrase, issuer, proofHex) {
    try {
        const kp = Keypair.fromPublicKey(claimPublicKey);
        const digest = await deedRegisterDigest(registryContractId, networkPassphrase, issuer);
        return kp.verify(Buffer.from(digest), Buffer.from(hexToBytes(proofHex)));
    }
    catch {
        return false;
    }
}
export async function deedClaimDigest(registryContractId, networkPassphrase, grantId, recipient) {
    const networkHash = await sha256Bytes(new TextEncoder().encode(networkPassphrase));
    const prefix = new TextEncoder().encode("viapp:deed:claim:");
    const contractBytes = new TextEncoder().encode(registryContractId);
    const idBuf = new Uint8Array(8);
    new DataView(idBuf.buffer).setBigUint64(0, grantId, false);
    const recipientBytes = new TextEncoder().encode(recipient);
    const combined = new Uint8Array(prefix.length + networkHash.length + contractBytes.length + idBuf.length + recipientBytes.length);
    let off = 0;
    combined.set(prefix, off);
    off += prefix.length;
    combined.set(networkHash, off);
    off += networkHash.length;
    combined.set(contractBytes, off);
    off += contractBytes.length;
    combined.set(idBuf, off);
    off += idBuf.length;
    combined.set(recipientBytes, off);
    return sha256Bytes(combined);
}
export async function signDeedClaim(claimSecret, registryContractId, networkPassphrase, grantId, recipient) {
    const kp = Keypair.fromSecret(claimSecret);
    const digest = await deedClaimDigest(registryContractId, networkPassphrase, grantId, recipient);
    return bytesToHex(new Uint8Array(kp.sign(Buffer.from(digest))));
}
export async function verifyDeedClaim(claimPublicKey, registryContractId, networkPassphrase, grantId, recipient, signatureHex) {
    try {
        const kp = Keypair.fromPublicKey(claimPublicKey);
        const digest = await deedClaimDigest(registryContractId, networkPassphrase, grantId, recipient);
        return kp.verify(Buffer.from(digest), Buffer.from(hexToBytes(signatureHex)));
    }
    catch {
        return false;
    }
}
