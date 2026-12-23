import { createPublicKey } from "node:crypto";

import {
  COSE_ALG_EDDSA,
  COSE_ALG_ES256,
  COSE_ALG_ML_DSA_44,
  COSE_ALG_ML_DSA_65,
  isPqCoseAlg,
  isSupportedCoseAlg,
  mlDsaJwkAlg,
} from "./algorithms.js";
import { cborMapGet, decodeCborFirst, encodeCbor } from "./cbor.js";
import { toBase64Url } from "./encoding.js";

const COSE_KTY_OKP = 1;
const COSE_KTY_EC2 = 2;
const COSE_KTY_AKP = 7;
const COSE_CRV_P256 = 1;
const COSE_CRV_ED25519 = 6;

/**
 * @typedef {object} ParsedCoseKey
 * @property {number} alg
 * @property {number} kty
 * @property {Buffer} coseBytes
 * @property {string} publicKeyBase64Url
 * @property {import('node:crypto').JsonWebKey} jwk
 */

/**
 * Parse a COSE_Key and keep the original CBOR bytes for storage.
 * Large ML-DSA public keys (1.3–2.6 KB) are stored as base64url without truncation.
 *
 * @param {Buffer} coseBytes
 * @returns {ParsedCoseKey}
 */
export function parseCosePublicKey(coseBytes) {
  const { value } = decodeCborFirst(coseBytes);
  if (!(value instanceof Map)) throw new Error("cose_key_invalid");

  const kty = Number(cborMapGet(value, 1));
  let alg = cborMapGet(value, 3);
  alg = alg == null ? inferAlgFromKty(kty, value) : Number(alg);
  if (!isSupportedCoseAlg(alg)) throw new Error("cose_alg_unsupported");

  const jwk = coseMapToJwk(value, kty, alg);
  const encoded = encodeCbor(value);
  return {
    alg,
    kty,
    coseBytes: encoded,
    publicKeyBase64Url: toBase64Url(encoded),
    jwk,
  };
}

/**
 * Rebuild a Node KeyObject from a stored base64url COSE public key.
 * @param {string} publicKeyBase64Url
 * @param {number} alg
 */
export function importStoredPublicKey(publicKeyBase64Url, alg) {
  const coseBytes = Buffer.from(publicKeyBase64Url, "base64url");
  const parsed = parseCosePublicKey(coseBytes);
  if (parsed.alg !== alg) throw new Error("cose_alg_mismatch");
  return createPublicKey({ key: parsed.jwk, format: "jwk" });
}

/**
 * @param {Map<unknown, unknown>} map
 * @param {number} kty
 * @param {number} alg
 * @returns {import('node:crypto').JsonWebKey}
 */
function coseMapToJwk(map, kty, alg) {
  if (alg === COSE_ALG_ES256) {
    if (kty !== COSE_KTY_EC2) throw new Error("cose_kty_mismatch");
    const crv = Number(cborMapGet(map, -1));
    if (crv !== COSE_CRV_P256) throw new Error("cose_crv_unsupported");
    const x = asBytes(cborMapGet(map, -2), 32);
    const y = asBytes(cborMapGet(map, -3), 32);
    return { kty: "EC", crv: "P-256", x: toBase64Url(x), y: toBase64Url(y) };
  }

  if (alg === COSE_ALG_EDDSA) {
    if (kty !== COSE_KTY_OKP) throw new Error("cose_kty_mismatch");
    const crv = Number(cborMapGet(map, -1));
    if (crv !== COSE_CRV_ED25519) throw new Error("cose_crv_unsupported");
    const x = asBytes(cborMapGet(map, -2), 32);
    return { kty: "OKP", crv: "Ed25519", x: toBase64Url(x) };
  }

  if (isPqCoseAlg(alg)) {
    const pub = cborMapGet(map, -1);
    if (!Buffer.isBuffer(pub) && !(pub instanceof Uint8Array)) {
      throw new Error("cose_pq_pub_missing");
    }
    const pubBytes = Buffer.from(pub);
    if (alg === COSE_ALG_ML_DSA_44 && pubBytes.length < 1312) {
      throw new Error("cose_pq_pub_too_short");
    }
    if (alg === COSE_ALG_ML_DSA_65 && pubBytes.length < 1952) {
      throw new Error("cose_pq_pub_too_short");
    }
    if (kty !== COSE_KTY_AKP && kty !== 0 && !Number.isNaN(kty) && kty !== undefined) {
      // Accept AKP (preferred) and tolerate missing/unknown kty when alg is ML-DSA.
      if (kty !== COSE_KTY_AKP) {
        // still allow if pub is present
      }
    }
    return {
      kty: "AKP",
      alg: mlDsaJwkAlg(alg),
      pub: toBase64Url(pubBytes),
    };
  }

  throw new Error("cose_alg_unsupported");
}

/**
 * @param {unknown} value
 * @param {number} expectedLength
 */
function asBytes(value, expectedLength) {
  if (!Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
    throw new Error("cose_coord_invalid");
  }
  const bytes = Buffer.from(value);
  if (bytes.length !== expectedLength) throw new Error("cose_coord_invalid");
  return bytes;
}

/**
 * @param {number} kty
 * @param {Map<unknown, unknown>} map
 */
function inferAlgFromKty(kty, map) {
  if (kty === COSE_KTY_EC2) return COSE_ALG_ES256;
  if (kty === COSE_KTY_OKP) return COSE_ALG_EDDSA;
  if (kty === COSE_KTY_AKP) {
    const pub = cborMapGet(map, -1);
    const len = Buffer.isBuffer(pub) || pub instanceof Uint8Array ? Buffer.from(pub).length : 0;
    if (len >= 1952) return COSE_ALG_ML_DSA_65;
    return COSE_ALG_ML_DSA_44;
  }
  throw new Error("cose_alg_missing");
}

/**
 * Build a COSE_Key CBOR buffer. Used by tests and fixtures.
 * @param {import('node:crypto').JsonWebKey} jwk
 * @param {number} alg
 */
export function encodeCosePublicKeyFromJwk(jwk, alg) {
  /** @type {Map<number, unknown>} */
  const map = new Map();
  if (alg === COSE_ALG_ES256) {
    map.set(1, COSE_KTY_EC2);
    map.set(3, COSE_ALG_ES256);
    map.set(-1, COSE_CRV_P256);
    map.set(-2, Buffer.from(jwk.x, "base64url"));
    map.set(-3, Buffer.from(jwk.y, "base64url"));
    return encodeCbor(map);
  }
  if (alg === COSE_ALG_EDDSA) {
    map.set(1, COSE_KTY_OKP);
    map.set(3, COSE_ALG_EDDSA);
    map.set(-1, COSE_CRV_ED25519);
    map.set(-2, Buffer.from(jwk.x, "base64url"));
    return encodeCbor(map);
  }
  if (isPqCoseAlg(alg)) {
    map.set(1, COSE_KTY_AKP);
    map.set(3, alg);
    map.set(-1, Buffer.from(jwk.pub, "base64url"));
    return encodeCbor(map);
  }
  throw new Error("cose_alg_unsupported");
}
