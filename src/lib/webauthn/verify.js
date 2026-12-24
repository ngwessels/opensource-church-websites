import { createPublicKey, verify as cryptoVerify } from "node:crypto";

import {
  COSE_ALG_EDDSA,
  COSE_ALG_ES256,
  isPqCoseAlg,
  nativeMlDsaSupported,
} from "./algorithms.js";
import { decodeCbor } from "./cbor.js";
import { importStoredPublicKey, parseCosePublicKey } from "./cose.js";
import { decodeCeremonyBuffer, equalBytes, fromBase64Url, sha256, toBase64Url } from "./encoding.js";
import {
  assertAuthenticatorFlags,
  assertRpIdHash,
  parseAuthenticatorData,
} from "./authenticator-data.js";
import { assertClientOrigin } from "./rp.js";

/**
 * @param {Buffer} clientDataJSON
 * @param {{ expectedType: string, expectedChallenge: string, rp: { origin: string, allowedOrigins: string[], rpId: string } }} expected
 */
export function parseAndAssertClientData(clientDataJSON, expected) {
  let parsed;
  try {
    parsed = JSON.parse(clientDataJSON.toString("utf8"));
  } catch {
    throw new Error("client_data_invalid");
  }
  if (parsed?.type !== expected.expectedType) throw new Error("client_data_type_mismatch");
  if (typeof parsed.challenge !== "string") throw new Error("client_data_challenge_missing");
  const got = fromBase64Url(parsed.challenge);
  const want = fromBase64Url(expected.expectedChallenge);
  if (!equalBytes(got, want)) throw new Error("client_data_challenge_mismatch");
  if (parsed.crossOrigin === true) throw new Error("client_data_cross_origin");
  assertClientOrigin(parsed.origin, expected.rp);
  return parsed;
}

/**
 * @param {object} input
 * @param {unknown} input.attestationObject
 * @param {unknown} input.clientDataJSON
 * @param {string} input.expectedChallenge
 * @param {{ origin: string, allowedOrigins: string[], rpId: string }} input.rp
 */
export function verifyRegistration(input) {
  const clientDataJSON = decodeCeremonyBuffer(input.clientDataJSON);
  parseAndAssertClientData(clientDataJSON, {
    expectedType: "webauthn.create",
    expectedChallenge: input.expectedChallenge,
    rp: input.rp,
  });

  const attestationObject = decodeCeremonyBuffer(input.attestationObject);
  const attestation = decodeCbor(attestationObject);
  if (!(attestation instanceof Map)) throw new Error("attestation_invalid");
  const fmt = attestation.get("fmt");
  const authData = attestation.get("authData");
  if (typeof fmt !== "string" || !Buffer.isBuffer(authData)) {
    throw new Error("attestation_invalid");
  }
  if (fmt !== "none" && fmt !== "packed" && fmt !== "fido-u2f") {
    throw new Error("attestation_fmt_unsupported");
  }

  const parsedAuth = parseAuthenticatorData(authData);
  assertRpIdHash(parsedAuth.rpIdHash, input.rp.rpId);
  assertAuthenticatorFlags(parsedAuth.flags, { requireAttested: true });
  if (!parsedAuth.attestedCredentialData) throw new Error("attested_credential_required");

  const { credentialId, publicKey } = parsedAuth.attestedCredentialData;
  return {
    credentialId: toBase64Url(credentialId),
    publicKey: publicKey.publicKeyBase64Url,
    alg: publicKey.alg,
    signCount: parsedAuth.signCount,
    fmt,
  };
}

/**
 * @param {object} input
 * @param {unknown} input.authenticatorData
 * @param {unknown} input.clientDataJSON
 * @param {unknown} input.signature
 * @param {string} input.expectedChallenge
 * @param {{ origin: string, allowedOrigins: string[], rpId: string }} input.rp
 * @param {{ publicKey: string, alg: number, signCount: number }} input.credential
 * @param {{ probeMlDsa?: () => boolean, verifyMlDsa?: Function }} [input.runtime]
 */
export function verifyAssertion(input) {
  const clientDataJSON = decodeCeremonyBuffer(input.clientDataJSON);
  parseAndAssertClientData(clientDataJSON, {
    expectedType: "webauthn.get",
    expectedChallenge: input.expectedChallenge,
    rp: input.rp,
  });

  const authenticatorData = decodeCeremonyBuffer(input.authenticatorData);
  const parsedAuth = parseAuthenticatorData(authenticatorData);
  assertRpIdHash(parsedAuth.rpIdHash, input.rp.rpId);
  assertAuthenticatorFlags(parsedAuth.flags);

  const signature = decodeCeremonyBuffer(input.signature);
  const signed = Buffer.concat([authenticatorData, sha256(clientDataJSON)]);
  const ok = verifyCredentialSignature({
    alg: input.credential.alg,
    publicKey: input.credential.publicKey,
    data: signed,
    signature,
    runtime: input.runtime,
  });
  if (!ok) throw new Error("assertion_signature_invalid");

  const previous = Number(input.credential.signCount) || 0;
  const next = parsedAuth.signCount;
  if (previous > 0 && next > 0 && next <= previous) {
    throw new Error("assertion_sign_count_replay");
  }

  return { signCount: next };
}

/**
 * @param {object} input
 * @param {number} input.alg
 * @param {string} input.publicKey
 * @param {Buffer} input.data
 * @param {Buffer} input.signature
 * @param {{ probeMlDsa?: () => boolean, verifyMlDsa?: Function, importPublicKey?: Function }} [input.runtime]
 */
export function verifyCredentialSignature(input) {
  const alg = Number(input.alg);
  if (alg === COSE_ALG_ES256) {
    const key = importStoredPublicKey(input.publicKey, alg);
    return verifyEs256Signature(key, input.data, input.signature);
  }
  if (alg === COSE_ALG_EDDSA) {
    const key = importStoredPublicKey(input.publicKey, alg);
    return cryptoVerify(null, input.data, key, input.signature);
  }
  if (isPqCoseAlg(alg)) {
    if (typeof input.runtime?.verifyMlDsa === "function") {
      return Boolean(input.runtime.verifyMlDsa(input));
    }
    const probe = input.runtime?.probeMlDsa ?? nativeMlDsaSupported;
    if (!probe()) throw new Error("mldsa_runtime_unavailable");
    const key =
      typeof input.runtime?.importPublicKey === "function"
        ? input.runtime.importPublicKey(input.publicKey, alg)
        : importMlDsaPublicKey(input.publicKey, alg);
    return cryptoVerify(null, input.data, key, input.signature);
  }
  throw new Error("cose_alg_unsupported");
}

/**
 * WebAuthn ES256 assertion signatures are ASN.1 DER `Ecdsa-Sig-Value`
 * (RFC 3279), which is what YubiKeys and other CTAP authenticators return.
 * IEEE P1363 (raw r||s) is also accepted.
 *
 * @param {import('node:crypto').KeyObject} key
 * @param {Buffer} data
 * @param {Buffer} signature
 */
function verifyEs256Signature(key, data, signature) {
  for (const dsaEncoding of ["der", "ieee-p1363"]) {
    try {
      if (cryptoVerify("SHA256", data, { key, dsaEncoding }, signature)) {
        return true;
      }
    } catch {
      // Wrong encoding or malformed signature: try the other form.
    }
  }
  return false;
}

/**
 * @param {string} publicKeyBase64Url
 * @param {number} alg
 */
export function importMlDsaPublicKey(publicKeyBase64Url, alg) {
  const parsed = parseCosePublicKey(Buffer.from(publicKeyBase64Url, "base64url"));
  if (parsed.alg !== alg) throw new Error("cose_alg_mismatch");
  return createPublicKey({ key: parsed.jwk, format: "jwk" });
}
