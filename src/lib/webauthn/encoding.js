import { createHash, timingSafeEqual } from "node:crypto";

/**
 * @param {Buffer | Uint8Array | ArrayBuffer} bytes
 */
export function toBase64Url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

/**
 * @param {unknown} value
 * @returns {Buffer}
 */
export function fromBase64Url(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("invalid_base64url");
  }
  const normalized = value.trim().replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  if (!/^[A-Za-z0-9_-]+$/.test(normalized)) {
    throw new Error("invalid_base64url");
  }
  return Buffer.from(normalized, "base64url");
}

/**
 * @param {Buffer | Uint8Array | string} data
 */
export function sha256(data) {
  return createHash("sha256").update(data).digest();
}

/**
 * @param {Buffer} a
 * @param {Buffer} b
 */
export function equalBytes(a, b) {
  if (!Buffer.isBuffer(a) || !Buffer.isBuffer(b) || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Convert a browser ceremony payload (base64url strings) into Buffers.
 * @param {unknown} value
 */
export function decodeCeremonyBuffer(value) {
  if (typeof value === "string") return fromBase64Url(value);
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  throw new Error("invalid_ceremony_buffer");
}
