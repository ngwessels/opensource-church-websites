import { generateKeyPairSync } from "node:crypto";

/** COSE algorithm identifiers advertised and accepted by this relying party. */
export const COSE_ALG_ML_DSA_44 = -48;
export const COSE_ALG_ML_DSA_65 = -49;
export const COSE_ALG_ES256 = -7;
export const COSE_ALG_EDDSA = -8;

export const ALL_COSE_ALGS = [
  COSE_ALG_ML_DSA_44,
  COSE_ALG_ML_DSA_65,
  COSE_ALG_ES256,
  COSE_ALG_EDDSA,
];

export const CLASSICAL_COSE_ALGS = [COSE_ALG_ES256, COSE_ALG_EDDSA];

export const PQ_COSE_ALGS = [COSE_ALG_ML_DSA_44, COSE_ALG_ML_DSA_65];

/** @type {boolean | null} */
let cachedNativeMlDsa = null;

/**
 * Probe the current Node/OpenSSL runtime for native ML-DSA.
 * Node 24.7+ with OpenSSL 3.5+ exposes `ml-dsa-44` / `ml-dsa-65`.
 *
 * @param {{ generateKeyPairSync?: typeof generateKeyPairSync }} [cryptoModule]
 */
export function probeNativeMlDsa(cryptoModule) {
  const generate = cryptoModule?.generateKeyPairSync ?? generateKeyPairSync;
  try {
    generate("ml-dsa-44");
    generate("ml-dsa-65");
    return true;
  } catch {
    return false;
  }
}

export function nativeMlDsaSupported() {
  if (cachedNativeMlDsa == null) {
    cachedNativeMlDsa = probeNativeMlDsa();
  }
  return cachedNativeMlDsa;
}

/** Test helper so unit tests can reset the cached probe. */
export function resetNativeMlDsaProbeCache() {
  cachedNativeMlDsa = null;
}

/**
 * Algorithms advertised in WebAuthn `pubKeyCredParams`.
 * PQ algorithms stay first-class in storage/verification even when not advertised.
 *
 * @param {{ probe?: () => boolean }} [options]
 */
export function getAdvertisedCoseAlgs(options = {}) {
  const probe = options.probe ?? nativeMlDsaSupported;
  return probe() ? [...ALL_COSE_ALGS] : [...CLASSICAL_COSE_ALGS];
}

/**
 * @param {number} alg
 */
export function isSupportedCoseAlg(alg) {
  return ALL_COSE_ALGS.includes(alg);
}

/**
 * @param {number} alg
 */
export function isPqCoseAlg(alg) {
  return PQ_COSE_ALGS.includes(alg);
}

/**
 * @param {number} alg
 */
export function mlDsaNodeAlg(alg) {
  if (alg === COSE_ALG_ML_DSA_44) return "ml-dsa-44";
  if (alg === COSE_ALG_ML_DSA_65) return "ml-dsa-65";
  return null;
}

/**
 * @param {number} alg
 */
export function mlDsaJwkAlg(alg) {
  if (alg === COSE_ALG_ML_DSA_44) return "ML-DSA-44";
  if (alg === COSE_ALG_ML_DSA_65) return "ML-DSA-65";
  return null;
}
