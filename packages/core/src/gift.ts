import { Keypair, StrKey } from "@stellar/stellar-sdk";

export type SupportedChain = "stellar";

export type ClaimKeyPair = {
  chain: SupportedChain;
  privateKey: string;
  address: string;
};

export class LinkError extends Error {
  readonly kind: "damaged" | "invalid";

  constructor(kind: "damaged" | "invalid", message: string) {
    super(message);
    this.name = "LinkError";
    this.kind = kind;
  }
}

function bytesToHex(bytes: Uint8Array): `0x${string}` {
  let out = "0x";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out as `0x${string}`;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function isStrictHex(value: unknown): value is `0x${string}` {
  return typeof value === "string" && /^0x([0-9a-fA-F]{2})*$/.test(value);
}

/**
 * Generates a fresh one-time Stellar Ed25519 claim keypair.
 * The secret seed (S...) lives only in the URL fragment (#) and never leaves the browser.
 */
export function newClaimKey(): ClaimKeyPair {
  const kp = Keypair.random();
  return {
    chain: "stellar",
    privateKey: kp.secret(),
    address: kp.publicKey(),
  };
}

export function newStellarClaimKey(): ClaimKeyPair {
  return newClaimKey();
}

const STELLAR_SECRET_TEXT = /^S[A-Z2-7]{55}$/;

export function parseClaimKey(input: string): string {
  if (typeof input !== "string" || !STELLAR_SECRET_TEXT.test(input) || !StrKey.isValidEd25519SecretSeed(input)) {
    throw new LinkError("damaged", "The Stellar claim key in this gift link is damaged.");
  }
  return input;
}

export function detectChain(claimKey: string): SupportedChain {
  parseClaimKey(claimKey);
  return "stellar";
}

const GIFT_ID_TEXT = /^[1-9][0-9]{0,19}$/;
const UINT64_LIMIT = 1n << 64n;

export function parseGiftId(input: string): bigint {
  if (typeof input !== "string" || !GIFT_ID_TEXT.test(input)) {
    throw new LinkError("damaged", "The gift number in this link is damaged.");
  }
  const id = BigInt(input);
  if (id >= UINT64_LIMIT) {
    throw new LinkError("damaged", "The gift number in this link is damaged.");
  }
  return id;
}

const MAX_LINK_LENGTH = 2048;
const GIFT_PATH = /^\/g\/(?:stellar\/)?([^/]*)$/;

function hasAllowedScheme(url: URL): boolean {
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
}

function checkGiftId(giftId: bigint): bigint {
  return parseGiftId(typeof giftId === "bigint" ? giftId.toString() : "");
}

/**
 * Builds a canonical Stellar gift link: `${origin}/g/stellar/${giftId}#${claimSecret}`
 */
export function buildLink(
  origin: string,
  giftId: bigint,
  claimKey: string,
  _chain: SupportedChain = "stellar",
): string {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new LinkError("damaged", "The site address for gift links is not a valid URL.");
  }
  if (!hasAllowedScheme(url)) {
    throw new LinkError("invalid", "Gift links must use https, or http://localhost in development.");
  }
  if (url.href !== `${url.origin}/`) {
    throw new LinkError("invalid", "The site address for gift links must be an origin only.");
  }
  const id = checkGiftId(giftId);
  const key = parseClaimKey(claimKey);
  const link = `${url.origin}/g/stellar/${id}#${key}`;
  const check = parseLink(link);
  if (check.giftId !== id || check.claimKey !== key || check.origin !== url.origin) {
    throw new LinkError("invalid", "The gift link did not read back the way it was built.");
  }
  return link;
}

export function parseLink(url: string): { origin: string; giftId: bigint; claimKey: string; chain: SupportedChain } {
  if (typeof url !== "string" || url.length > MAX_LINK_LENGTH) {
    throw new LinkError("damaged", "This gift link is damaged.");
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new LinkError("damaged", "This gift link is damaged.");
  }
  if (!hasAllowedScheme(parsed)) {
    throw new LinkError("invalid", "Gift links must use https.");
  }
  if (parsed.hash === "") {
    throw new LinkError("damaged", "This gift link is missing its claim key.");
  }
  if (parsed.href !== `${parsed.origin}${parsed.pathname}${parsed.hash}`) {
    throw new LinkError("damaged", "This gift link is damaged.");
  }
  const path = GIFT_PATH.exec(parsed.pathname);
  if (path === null) {
    throw new LinkError("damaged", "This is not a gift link.");
  }
  const giftId = parseGiftId(path[1] ?? "");
  const claimKey = parseClaimKey(parsed.hash.slice(1));

  return {
    origin: parsed.origin,
    giftId,
    claimKey,
    chain: "stellar",
  };
}

export function claimKeyMatches(claimKey: string, storedClaimKeyAddress: string): boolean {
  try {
    const key = parseClaimKey(claimKey);
    const kp = Keypair.fromSecret(key);
    return kp.publicKey() === storedClaimKeyAddress;
  } catch {
    return false;
  }
}

function subtleCrypto() {
  const subtle = globalThis.crypto?.subtle;
  if (subtle === undefined) {
    throw new Error("Web Crypto is not available here, so cryptographic operations cannot run.");
  }
  return subtle;
}

/**
 * SHA-256 digest matching Soroban GiftVault `create_gift`:
 * sha256("viapp:register:" + sha256(networkPassphrase) + vaultContractId + sender)
 */
export async function stellarRegisterDigest(
  vaultContractId: string,
  networkPassphrase: string,
  sender: string,
): Promise<Uint8Array> {
  const subtle = subtleCrypto();
  const networkHash = new Uint8Array(await subtle.digest("SHA-256", new TextEncoder().encode(networkPassphrase)));
  const prefix = new TextEncoder().encode("viapp:register:");
  const vaultBytes = new TextEncoder().encode(vaultContractId);
  const senderBytes = new TextEncoder().encode(sender);

  const combined = new Uint8Array(prefix.length + networkHash.length + vaultBytes.length + senderBytes.length);
  let offset = 0;
  combined.set(prefix, offset); offset += prefix.length;
  combined.set(networkHash, offset); offset += networkHash.length;
  combined.set(vaultBytes, offset); offset += vaultBytes.length;
  combined.set(senderBytes, offset);

  return new Uint8Array(await subtle.digest("SHA-256", combined));
}

export async function stellarSignKeyProof(
  claimKey: string,
  vaultContractId: string,
  networkPassphrase: string,
  sender: string,
): Promise<string> {
  const key = parseClaimKey(claimKey);
  const keypair = Keypair.fromSecret(key);
  const digest = await stellarRegisterDigest(vaultContractId, networkPassphrase, sender);
  const sig = keypair.sign(Buffer.from(digest));
  return Buffer.from(sig).toString("hex");
}

export async function stellarVerifyKeyProof(
  claimPublicKey: string,
  vaultContractId: string,
  networkPassphrase: string,
  sender: string,
  proofHex: string,
): Promise<boolean> {
  try {
    const keypair = Keypair.fromPublicKey(claimPublicKey);
    const digest = await stellarRegisterDigest(vaultContractId, networkPassphrase, sender);
    return keypair.verify(Buffer.from(digest), Buffer.from(proofHex, "hex"));
  } catch {
    return false;
  }
}

/**
 * SHA-256 digest matching Soroban GiftVault `claim`:
 * sha256("viapp:claim:" + sha256(networkPassphrase) + vaultContractId + giftId (8B BE) + recipient)
 */
export async function stellarClaimDigest(
  vaultContractId: string,
  networkPassphrase: string,
  giftId: bigint,
  recipient: string,
): Promise<Uint8Array> {
  const subtle = subtleCrypto();
  const networkHash = new Uint8Array(await subtle.digest("SHA-256", new TextEncoder().encode(networkPassphrase)));
  const prefix = new TextEncoder().encode("viapp:claim:");
  const vaultBytes = new TextEncoder().encode(vaultContractId);

  const idBuf = new Uint8Array(8);
  new DataView(idBuf.buffer).setBigUint64(0, checkGiftId(giftId), false);
  const recipientBytes = new TextEncoder().encode(recipient);

  const combined = new Uint8Array(
    prefix.length + networkHash.length + vaultBytes.length + idBuf.length + recipientBytes.length,
  );
  let offset = 0;
  combined.set(prefix, offset); offset += prefix.length;
  combined.set(networkHash, offset); offset += networkHash.length;
  combined.set(vaultBytes, offset); offset += vaultBytes.length;
  combined.set(idBuf, offset); offset += idBuf.length;
  combined.set(recipientBytes, offset);

  return new Uint8Array(await subtle.digest("SHA-256", combined));
}

export async function stellarSignClaim(
  claimKey: string,
  vaultContractId: string,
  networkPassphrase: string,
  giftId: bigint,
  recipient: string,
): Promise<string> {
  const key = parseClaimKey(claimKey);
  const keypair = Keypair.fromSecret(key);
  const digest = await stellarClaimDigest(vaultContractId, networkPassphrase, giftId, recipient);
  const sig = keypair.sign(Buffer.from(digest));
  return Buffer.from(sig).toString("hex");
}

export async function stellarVerifyClaim(
  claimPublicKey: string,
  vaultContractId: string,
  networkPassphrase: string,
  giftId: bigint,
  recipient: string,
  signatureHex: string,
): Promise<boolean> {
  try {
    const keypair = Keypair.fromPublicKey(claimPublicKey);
    const digest = await stellarClaimDigest(vaultContractId, networkPassphrase, giftId, recipient);
    return keypair.verify(Buffer.from(digest), Buffer.from(signatureHex, "hex"));
  } catch {
    return false;
  }
}

const NOTE_VERSION = 0x01;
const NOTE_IV_BYTES = 12;
const NOTE_TAG_BYTES = 16;
const NOTE_OVERHEAD_BYTES = 1 + NOTE_IV_BYTES + NOTE_TAG_BYTES;

export const MAX_NOTE_BYTES = 512;
export const MAX_NOTE_PLAINTEXT_BYTES = MAX_NOTE_BYTES - NOTE_OVERHEAD_BYTES;

const NOTE_SALT = new TextEncoder().encode("viapp-note-v1");
const NOTE_INFO = new TextEncoder().encode("note");

async function noteKey(claimKey: string) {
  const subtle = subtleCrypto();
  const key = parseClaimKey(claimKey);
  const rawBytes = StrKey.decodeEd25519SecretSeed(key);
  const base = await subtle.importKey("raw", rawBytes as BufferSource, "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: NOTE_SALT, info: NOTE_INFO },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealNote(claimKey: string, plaintext: string): Promise<`0x${string}`> {
  const key = parseClaimKey(claimKey);
  if (typeof plaintext !== "string") throw new TypeError("The note must be text.");
  const text = new TextEncoder().encode(plaintext);
  if (text.length > MAX_NOTE_PLAINTEXT_BYTES) {
    throw new RangeError(`The note is ${text.length} bytes; the limit is ${MAX_NOTE_PLAINTEXT_BYTES} bytes.`);
  }
  if (text.length === 0) return "0x";
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(NOTE_IV_BYTES));
  const sealed = new Uint8Array(await subtleCrypto().encrypt({ name: "AES-GCM", iv }, await noteKey(key), text));
  const out = new Uint8Array(1 + NOTE_IV_BYTES + sealed.length);
  out[0] = NOTE_VERSION;
  out.set(iv, 1);
  out.set(sealed, 1 + NOTE_IV_BYTES);
  return bytesToHex(out);
}

export async function openNote(claimKey: string, sealed: `0x${string}`): Promise<string> {
  const key = parseClaimKey(claimKey);
  if (sealed === "0x") return "";
  if (
    typeof sealed !== "string" ||
    sealed.length > 2 + 2 * MAX_NOTE_BYTES ||
    sealed.length % 2 !== 0 ||
    !isStrictHex(sealed)
  ) {
    throw new LinkError("invalid", "The note on this gift is not readable.");
  }
  const bytes = hexToBytes(sealed);
  if (bytes.length < NOTE_OVERHEAD_BYTES + 1 || bytes[0] !== NOTE_VERSION) {
    throw new LinkError("invalid", "The note on this gift is not readable.");
  }
  let opened: ArrayBuffer;
  try {
    opened = await subtleCrypto().decrypt(
      { name: "AES-GCM", iv: bytes.slice(1, 1 + NOTE_IV_BYTES) },
      await noteKey(key),
      bytes.slice(1 + NOTE_IV_BYTES),
    );
  } catch {
    throw new LinkError("invalid", "The note on this gift could not be opened with this link.");
  }
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(opened);
  } catch {
    throw new LinkError("invalid", "The note on this gift is not readable.");
  }
}
