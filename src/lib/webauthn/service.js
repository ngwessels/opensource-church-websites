import { getAdvertisedCoseAlgs } from "./algorithms.js";
import { consumeChallenge, issueChallenge } from "./challenges.js";
import { fromBase64Url, toBase64Url } from "./encoding.js";
import { resolveRelyingParty } from "./rp.js";
import { verifyAssertion, verifyRegistration } from "./verify.js";

const MAX_CREDENTIALS_PER_USER = 20;
const MAX_LABEL_LENGTH = 80;

/**
 * @param {object} deps
 * @param {object} deps.store
 * @param {() => number} [deps.now]
 * @param {() => boolean} [deps.probeMlDsa]
 * @param {Function} [deps.verifyMlDsa]
 * @param {NodeJS.ProcessEnv} [deps.env]
 */
export function createWebAuthnService(deps) {
  const now = deps.now ?? Date.now;
  const probeMlDsa = deps.probeMlDsa;
  const runtime = {
    probeMlDsa,
    verifyMlDsa: deps.verifyMlDsa,
  };

  function advertisedAlgs() {
    return getAdvertisedCoseAlgs({ probe: probeMlDsa });
  }

  function rpFromRequest(request, siteConfig) {
    return resolveRelyingParty({
      request,
      siteConfig,
      env: deps.env,
    });
  }

  return {
    advertisedAlgs,

    /**
     * @param {object} input
     */
    async createLoginOptions(input) {
      const rp = rpFromRequest(input.request, input.siteConfig);
      const challenge = await issueChallenge(deps.store, {
        type: "login",
        rpId: rp.rpId,
        origin: rp.origin,
        now,
      });
      return {
        challenge: challenge.challenge,
        rpId: rp.rpId,
        timeout: 300000,
        userVerification: "preferred",
        // Discoverable / usernameless: omit allowCredentials so options do not
        // reveal whether an account or credential exists.
      };
    },

    /**
     * Second-factor assertion for an already signed-in user. Unlike primary
     * login, allowCredentials is scoped to this account.
     *
     * @param {object} input
     */
    async createStepUpOptions(input) {
      const rp = rpFromRequest(input.request, input.siteConfig);
      const existing = await deps.store.listCredentialsByUid(input.uid);
      if (existing.length === 0) {
        throw Object.assign(new Error("passkey_step_up_not_required"), { status: 400 });
      }
      const challenge = await issueChallenge(deps.store, {
        type: "step-up",
        rpId: rp.rpId,
        origin: rp.origin,
        uid: input.uid,
        now,
      });
      return {
        challenge: challenge.challenge,
        rpId: rp.rpId,
        timeout: 300000,
        userVerification: "preferred",
        allowCredentials: existing.map((item) => ({
          type: "public-key",
          id: item.credentialId,
          transports: item.transports ?? [],
        })),
      };
    },

    /**
     * @param {object} input
     */
    async verifyLogin(input) {
      const rp = rpFromRequest(input.request, input.siteConfig);
      const body = input.body ?? {};
      const challengeValue = extractChallenge(body);
      await consumeChallenge(deps.store, {
        challenge: challengeValue,
        type: "login",
        rpId: rp.rpId,
        origin: rp.origin,
        now,
      });

      const credentialId = credentialIdFromBody(body);
      const stored = await deps.store.getCredential(credentialId);
      if (!stored) {
        throw Object.assign(new Error("credential_unknown"), { status: 401 });
      }

      const verified = verifyAssertion({
        authenticatorData: body.response?.authenticatorData ?? body.authenticatorData,
        clientDataJSON: body.response?.clientDataJSON ?? body.clientDataJSON,
        signature: body.response?.signature ?? body.signature,
        expectedChallenge: challengeValue,
        rp,
        credential: stored,
        runtime,
      });

      await deps.store.updateCredential(credentialId, {
        signCount: verified.signCount,
        lastUsedAt: new Date(now()).toISOString(),
      });

      return { uid: stored.uid, credentialId };
    },

    /**
     * @param {object} input
     */
    async verifyStepUp(input) {
      const rp = rpFromRequest(input.request, input.siteConfig);
      const body = input.body ?? {};
      const challengeValue = extractChallenge(body);
      await consumeChallenge(deps.store, {
        challenge: challengeValue,
        type: "step-up",
        rpId: rp.rpId,
        origin: rp.origin,
        uid: input.uid,
        now,
      });

      const credentialId = credentialIdFromBody(body);
      const stored = await deps.store.getCredential(credentialId);
      if (!stored) {
        throw Object.assign(new Error("credential_unknown"), { status: 401 });
      }
      if (stored.uid !== input.uid) {
        throw Object.assign(new Error("credential_forbidden"), { status: 403 });
      }

      const verified = verifyAssertion({
        authenticatorData: body.response?.authenticatorData ?? body.authenticatorData,
        clientDataJSON: body.response?.clientDataJSON ?? body.clientDataJSON,
        signature: body.response?.signature ?? body.signature,
        expectedChallenge: challengeValue,
        rp,
        credential: stored,
        runtime,
      });

      await deps.store.updateCredential(credentialId, {
        signCount: verified.signCount,
        lastUsedAt: new Date(now()).toISOString(),
      });

      return { uid: stored.uid, credentialId };
    },

    /**
     * @param {object} input
     */
    async createRegistrationOptions(input) {
      const rp = rpFromRequest(input.request, input.siteConfig);
      const existing = await deps.store.listCredentialsByUid(input.uid);
      if (existing.length >= MAX_CREDENTIALS_PER_USER) {
        throw Object.assign(new Error("credential_limit_reached"), { status: 400 });
      }
      const challenge = await issueChallenge(deps.store, {
        type: "register",
        rpId: rp.rpId,
        origin: rp.origin,
        uid: input.uid,
        now,
      });
      const userName = input.email || input.uid;
      return {
        challenge: challenge.challenge,
        rp: { id: rp.rpId, name: rp.rpName },
        user: {
          id: toBase64Url(Buffer.from(input.uid, "utf8")),
          name: userName,
          displayName: input.displayName || userName,
        },
        pubKeyCredParams: advertisedAlgs().map((alg) => ({ type: "public-key", alg })),
        timeout: 300000,
        attestation: "none",
        authenticatorSelection: {
          residentKey: "required",
          requireResidentKey: true,
          userVerification: "preferred",
        },
        excludeCredentials: existing.map((item) => ({
          type: "public-key",
          id: item.credentialId,
          transports: item.transports ?? [],
        })),
      };
    },

    /**
     * @param {object} input
     */
    async verifyRegistration(input) {
      const rp = rpFromRequest(input.request, input.siteConfig);
      const body = input.body ?? {};
      const challengeValue = extractChallenge(body);
      await consumeChallenge(deps.store, {
        challenge: challengeValue,
        type: "register",
        rpId: rp.rpId,
        origin: rp.origin,
        uid: input.uid,
        now,
      });

      const verified = verifyRegistration({
        attestationObject: body.response?.attestationObject ?? body.attestationObject,
        clientDataJSON: body.response?.clientDataJSON ?? body.clientDataJSON,
        expectedChallenge: challengeValue,
        rp,
      });

      const existing = await deps.store.getCredential(verified.credentialId);
      if (existing) {
        throw Object.assign(new Error("credential_already_registered"), { status: 409 });
      }

      const label = normalizeLabel(body.label ?? body.nickname);
      const record = {
        credentialId: verified.credentialId,
        uid: input.uid,
        publicKey: verified.publicKey,
        alg: verified.alg,
        signCount: verified.signCount,
        transports: Array.isArray(body.response?.transports)
          ? body.response.transports.filter((item) => typeof item === "string")
          : [],
        label,
        rpId: rp.rpId,
        createdAt: new Date(now()).toISOString(),
        lastUsedAt: null,
      };
      await deps.store.saveCredential(record);
      return publicCredential(record);
    },

    /**
     * @param {string} uid
     */
    async listCredentials(uid) {
      const items = await deps.store.listCredentialsByUid(uid);
      return items.map(publicCredential);
    },

    /**
     * Revoke a credential owned by `uid`. Cross-user deletes fail closed.
     * @param {string} uid
     * @param {string} credentialId
     */
    async revokeCredential(uid, credentialId) {
      const stored = await deps.store.getCredential(credentialId);
      if (!stored) {
        throw Object.assign(new Error("credential_not_found"), { status: 404 });
      }
      if (stored.uid !== uid) {
        throw Object.assign(new Error("credential_forbidden"), { status: 403 });
      }
      await deps.store.deleteCredential(credentialId);
      return { ok: true };
    },
  };
}

/**
 * @param {object} body
 */
function extractChallenge(body) {
  if (typeof body.challenge === "string" && body.challenge) return body.challenge;
  const clientDataJSON = body.response?.clientDataJSON ?? body.clientDataJSON;
  if (typeof clientDataJSON === "string") {
    try {
      const parsed = JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8"));
      if (typeof parsed.challenge === "string") return parsed.challenge;
    } catch {
      // Fall through.
    }
  }
  throw Object.assign(new Error("challenge_missing"), { status: 400 });
}

/**
 * @param {object} body
 */
function credentialIdFromBody(body) {
  const raw = body.rawId ?? body.id ?? body.credentialId;
  if (typeof raw !== "string" || !raw) {
    throw Object.assign(new Error("credential_id_missing"), { status: 400 });
  }
  return toBase64Url(fromBase64Url(raw));
}

/**
 * @param {unknown} value
 */
function normalizeLabel(value) {
  if (typeof value !== "string") return "Passkey";
  const trimmed = value.trim().slice(0, MAX_LABEL_LENGTH);
  return trimmed || "Passkey";
}

/**
 * @param {object} record
 */
function publicCredential(record) {
  return {
    credentialId: record.credentialId,
    label: record.label,
    alg: record.alg,
    transports: record.transports ?? [],
    createdAt: record.createdAt,
    lastUsedAt: record.lastUsedAt ?? null,
    rpId: record.rpId,
  };
}
