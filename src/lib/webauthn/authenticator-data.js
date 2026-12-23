import { decodeCborFirst } from "./cbor.js";
import { parseCosePublicKey } from "./cose.js";
import { equalBytes, sha256 } from "./encoding.js";

export const FLAG_UP = 0x01;
export const FLAG_UV = 0x04;
export const FLAG_AT = 0x40;
export const FLAG_ED = 0x80;

/**
 * @param {Buffer} authData
 */
export function parseAuthenticatorData(authData) {
  if (!Buffer.isBuffer(authData) || authData.length < 37) {
    throw new Error("authdata_truncated");
  }
  const rpIdHash = authData.subarray(0, 32);
  const flags = authData[32];
  const signCount = authData.readUInt32BE(33);
  let offset = 37;
  /** @type {null | { aaguid: Buffer, credentialId: Buffer, publicKey: ReturnType<typeof parseCosePublicKey> }} */
  let attestedCredentialData = null;

  if (flags & FLAG_AT) {
    if (authData.length < offset + 18) throw new Error("authdata_attested_truncated");
    const aaguid = authData.subarray(offset, offset + 16);
    offset += 16;
    const credIdLen = authData.readUInt16BE(offset);
    offset += 2;
    if (credIdLen < 16 || credIdLen > 1023) throw new Error("authdata_credid_invalid");
    if (authData.length < offset + credIdLen) throw new Error("authdata_credid_truncated");
    const credentialId = authData.subarray(offset, offset + credIdLen);
    offset += credIdLen;
    const { value, rest } = decodeCborFirst(authData.subarray(offset));
    void value;
    const coseBytes = authData.subarray(offset, authData.length - rest.length);
    const publicKey = parseCosePublicKey(coseBytes);
    offset = authData.length - rest.length;
    attestedCredentialData = { aaguid, credentialId, publicKey };
  }

  if (flags & FLAG_ED) {
    if (offset >= authData.length) throw new Error("authdata_extensions_truncated");
    decodeCborFirst(authData.subarray(offset));
  }

  return { rpIdHash, flags, signCount, attestedCredentialData, raw: authData };
}

/**
 * @param {Buffer} rpIdHash
 * @param {string} rpId
 */
export function assertRpIdHash(rpIdHash, rpId) {
  const expected = sha256(rpId);
  if (!equalBytes(rpIdHash, expected)) throw new Error("rpid_hash_mismatch");
}

/**
 * @param {number} flags
 * @param {{ requireAttested?: boolean }} [options]
 */
export function assertAuthenticatorFlags(flags, options = {}) {
  if ((flags & FLAG_UP) === 0) throw new Error("user_presence_required");
  if (options.requireAttested && (flags & FLAG_AT) === 0) {
    throw new Error("attested_credential_required");
  }
}
