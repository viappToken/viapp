const DEFAULT_GATEWAY = "https://gateway.pinata.cloud/ipfs";
const CID_PATTERN = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z0-9]{20,100})$/;

export function isValidCid(cid: string): boolean {
  return CID_PATTERN.test(cid);
}

/**
 * Pins an already client-side AES-256-GCM encrypted land document blob to Pinata IPFS.
 * Plaintext documents never reach this server.
 */
export async function pinEncryptedBlob(
  ciphertext: Uint8Array,
  filename = "viapp-deed.enc",
): Promise<{ cid: string; size: number }> {
  const jwt = process.env.PINATA_JWT;
  if (!jwt) {
    throw new Error("pinata_not_configured");
  }

  const form = new FormData();
  const blob = new Blob([ciphertext as BlobPart], { type: "application/octet-stream" });
  form.append("file", blob, filename);
  form.append("network", "public");

  const res = await fetch("https://uploads.pinata.cloud/v3/files", {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    throw new Error(`pinata_upload_failed_${res.status}`);
  }

  const body = (await res.json()) as { data?: { cid?: string; size?: number }; IpfsHash?: string; PinSize?: number };
  const cid = body.data?.cid ?? body.IpfsHash;
  if (!cid) {
    throw new Error("pinata_missing_cid");
  }

  return { cid, size: body.data?.size ?? body.PinSize ?? ciphertext.byteLength };
}

/**
 * Fetches raw encrypted ciphertext bytes from the configured Pinata IPFS gateway.
 */
export async function fetchEncryptedBlob(cid: string): Promise<Uint8Array> {
  if (!isValidCid(cid)) {
    throw new Error("bad_cid");
  }
  const gateway = (process.env.PINATA_GATEWAY_URL ?? DEFAULT_GATEWAY).replace(/\/+$/, "");
  const res = await fetch(`${gateway}/${cid}`, {
    method: "GET",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    throw new Error(`gateway_fetch_failed_${res.status}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}
