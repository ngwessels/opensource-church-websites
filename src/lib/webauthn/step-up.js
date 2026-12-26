import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const STEP_UP_GRANT_TTL_MS = 5 * 60 * 1000;
export const RECOVERY_CODE_COUNT = 8;
export const PASSKEY_STEP_UP_REQUIRED = "passkey_step_up_required";

/**
 * Firebase ID tokens expose `auth_time` as unix seconds. Session records are
 * bound to that value so a later password-only sign-in cannot reuse an older
 * passkey verification.
 *
 * @param {unknown} authTime
 */
export function normalizeAuthTime(authTime) {
  const value = typeof authTime === "string" ? Number(authTime) : authTime;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw Object.assign(new Error("auth_time_missing"), { status: 401 });
  }
  return Math.floor(value);
}

/**
 * @param {unknown} authTime
 */
export function authTimeDocId(authTime) {
  return String(normalizeAuthTime(authTime));
}

/**
 * @param {number} credentialCount
 * @param {boolean} [totpEnabled]
 */
export function isPasskeyStepUpRequired(credentialCount, totpEnabled = false) {
  return Number(credentialCount) > 0 || totpEnabled === true;
}

/**
 * @param {object} input
 * @param {number} input.credentialCount
 * @param {boolean} [input.totpEnabled]
 * @param {boolean} input.sessionExists
 */
export function isPasskeyStepUpSatisfied(input) {
  if (!isPasskeyStepUpRequired(input.credentialCount, input.totpEnabled)) return true;
  return input.sessionExists === true;
}

/**
 * @param {unknown} value
 */
export function normalizeRecoveryCode(value) {
  if (typeof value !== "string") return "";
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * @param {string} code
 */
export function hashRecoveryCode(code) {
  const normalized = normalizeRecoveryCode(code);
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

/**
 * @param {string} left
 * @param {string} right
 */
export function recoveryHashesEqual(left, right) {
  const a = Buffer.from(String(left), "utf8");
  const b = Buffer.from(String(right), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function generateRecoveryCodes() {
  /** @type {string[]} */
  const codes = [];
  for (let i = 0; i < RECOVERY_CODE_COUNT; i += 1) {
    const raw = randomBytes(5).toString("hex").toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return codes;
}

/**
 * @param {string[]} codes
 */
export function hashRecoveryCodes(codes) {
  return codes.map((code) => hashRecoveryCode(code));
}

/**
 * In-memory step-up store for unit tests.
 */
export function createMemoryStepUpStore() {
  /** @type {Map<string, object>} */
  const sessions = new Map();
  /** @type {Map<string, object>} */
  const grants = new Map();
  /** @type {Map<string, object>} */
  const recovery = new Map();
  /** @type {Map<string, boolean>} */
  const requiredFlags = new Map();

  function sessionKey(uid, authTime) {
    return `${uid}:${authTimeDocId(authTime)}`;
  }

  return {
    async getSession(uid, authTime) {
      return sessions.get(sessionKey(uid, authTime)) ?? null;
    },
    async saveSession(record) {
      sessions.set(sessionKey(record.uid, record.authTime), { ...record });
    },
    async deleteSessionsForUid(uid) {
      for (const key of [...sessions.keys()]) {
        if (key.startsWith(`${uid}:`)) sessions.delete(key);
      }
    },
    async saveGrant(record) {
      grants.set(record.id, { ...record, consumedAt: null });
    },
    async consumeGrant(id, nowMs) {
      const current = grants.get(id);
      if (!current) return null;
      if (current.consumedAt) return null;
      if (Date.parse(current.expiresAt) <= nowMs) return null;
      const consumed = { ...current, consumedAt: new Date(nowMs).toISOString() };
      grants.set(id, consumed);
      return current;
    },
    async getRecovery(uid) {
      return recovery.get(uid) ?? null;
    },
    async saveRecovery(uid, record) {
      recovery.set(uid, { ...record });
    },
    async deleteRecovery(uid) {
      recovery.delete(uid);
    },
    async setRequiredFlag(uid, required) {
      requiredFlags.set(uid, required === true);
    },
    async getRequiredFlag(uid) {
      return requiredFlags.get(uid) === true;
    },
    _sessions: sessions,
    _grants: grants,
    _recovery: recovery,
  };
}

/**
 * @param {object} deps
 * @param {object} deps.credentialStore
 * @param {object} deps.stepUpStore
 * @param {object} [deps.totpStore]
 * @param {() => number} [deps.now]
 */
export function createStepUpController(deps) {
  const now = deps.now ?? Date.now;

  async function credentialCount(uid) {
    const items = await deps.credentialStore.listCredentialsByUid(uid);
    return items.length;
  }

  async function totpEnabled(uid) {
    if (!deps.totpStore) return false;
    const record = await deps.totpStore.get(uid);
    return record?.enabled === true;
  }

  async function factorState(uid) {
    const count = await credentialCount(uid);
    const totp = await totpEnabled(uid);
    return {
      count,
      totpEnabled: totp,
      required: isPasskeyStepUpRequired(count, totp),
      methods: {
        passkey: count > 0,
        totp,
      },
    };
  }

  async function syncRequiredFlag(uid) {
    const state = await factorState(uid);
    await deps.stepUpStore.setRequiredFlag(uid, state.required);
    return state;
  }

  return {
    syncRequiredFlag,

    /**
     * @param {string} uid
     * @param {unknown} authTime
     */
    async getStatus(uid, authTime) {
      const state = await syncRequiredFlag(uid);
      if (!state.required) {
        return {
          required: false,
          satisfied: true,
          credentialCount: state.count,
          totpEnabled: state.totpEnabled,
          methods: state.methods,
        };
      }
      const session = await deps.stepUpStore.getSession(uid, authTime);
      return {
        required: true,
        satisfied: Boolean(session),
        credentialCount: state.count,
        totpEnabled: state.totpEnabled,
        methods: state.methods,
      };
    },

    /**
     * @param {string} uid
     * @param {unknown} authTime
     */
    async assertSatisfied(uid, authTime) {
      const status = await this.getStatus(uid, authTime);
      if (!status.satisfied) {
        throw Object.assign(new Error(`Missing authorization: ${PASSKEY_STEP_UP_REQUIRED}`), {
          status: 403,
          code: PASSKEY_STEP_UP_REQUIRED,
        });
      }
      return status;
    },

    /**
     * @param {object} input
     * @param {string} input.uid
     * @param {unknown} input.authTime
     * @param {string} input.method
     */
    async recordSession(input) {
      const authTime = normalizeAuthTime(input.authTime);
      const record = {
        uid: input.uid,
        authTime,
        method: input.method,
        verifiedAt: new Date(now()).toISOString(),
      };
      await deps.stepUpStore.saveSession(record);
      return record;
    },

    /**
     * @param {string} uid
     */
    async issueLoginGrant(uid) {
      const id = randomBytes(32).toString("base64url");
      const createdAtMs = now();
      const record = {
        id,
        uid,
        createdAt: new Date(createdAtMs).toISOString(),
        expiresAt: new Date(createdAtMs + STEP_UP_GRANT_TTL_MS).toISOString(),
      };
      await deps.stepUpStore.saveGrant(record);
      return { grantId: id, expiresAt: record.expiresAt };
    },

    /**
     * @param {object} input
     * @param {string} input.uid
     * @param {unknown} input.authTime
     * @param {string} input.grantId
     */
    async completeLoginGrant(input) {
      if (typeof input.grantId !== "string" || !input.grantId) {
        throw Object.assign(new Error("grant_missing"), { status: 400 });
      }
      const grant = await deps.stepUpStore.consumeGrant(input.grantId, now());
      if (!grant) {
        throw Object.assign(new Error("grant_invalid"), { status: 401 });
      }
      if (grant.uid !== input.uid) {
        throw Object.assign(new Error("grant_user_mismatch"), { status: 403 });
      }
      return this.recordSession({
        uid: input.uid,
        authTime: input.authTime,
        method: "passkey-login",
      });
    },

    /**
     * Create recovery codes when the user has none stored.
     * Returns plaintext codes only when they were newly generated.
     *
     * @param {string} uid
     */
    async ensureRecoveryCodes(uid) {
      const existing = await deps.stepUpStore.getRecovery(uid);
      if (existing?.hashes?.length) {
        return { created: false, codes: null, remaining: existing.hashes.length };
      }
      return this.replaceRecoveryCodes(uid);
    },

    /**
     * @param {string} uid
     */
    async replaceRecoveryCodes(uid) {
      const codes = generateRecoveryCodes();
      await deps.stepUpStore.saveRecovery(uid, {
        hashes: hashRecoveryCodes(codes),
        createdAt: new Date(now()).toISOString(),
      });
      return { created: true, codes, remaining: codes.length };
    },

    /**
     * @param {string} uid
     */
    async recoveryStatus(uid) {
      const existing = await deps.stepUpStore.getRecovery(uid);
      return { remaining: existing?.hashes?.length ?? 0 };
    },

    /**
     * @param {object} input
     * @param {string} input.uid
     * @param {unknown} input.authTime
     * @param {string} input.code
     */
    async consumeRecoveryCode(input) {
      const normalized = normalizeRecoveryCode(input.code);
      if (normalized.length < 8) {
        throw Object.assign(new Error("recovery_code_invalid"), { status: 401 });
      }
      const existing = await deps.stepUpStore.getRecovery(input.uid);
      const hashes = Array.isArray(existing?.hashes) ? existing.hashes : [];
      const candidate = hashRecoveryCode(normalized);
      const index = hashes.findIndex((hash) => recoveryHashesEqual(hash, candidate));
      if (index < 0) {
        throw Object.assign(new Error("recovery_code_invalid"), { status: 401 });
      }
      const nextHashes = hashes.filter((_, i) => i !== index);
      await deps.stepUpStore.saveRecovery(input.uid, {
        hashes: nextHashes,
        createdAt: existing.createdAt ?? new Date(now()).toISOString(),
        updatedAt: new Date(now()).toISOString(),
      });
      await this.recordSession({
        uid: input.uid,
        authTime: input.authTime,
        method: "recovery",
      });
      return { remaining: nextHashes.length };
    },

    /**
     * @param {string} uid
     */
    async resetUser(uid) {
      const credentials = await deps.credentialStore.listCredentialsByUid(uid);
      for (const item of credentials) {
        await deps.credentialStore.deleteCredential(item.credentialId);
      }
      if (deps.totpStore) {
        await deps.totpStore.delete(uid);
      }
      await deps.stepUpStore.deleteRecovery(uid);
      await deps.stepUpStore.deleteSessionsForUid(uid);
      await deps.stepUpStore.setRequiredFlag(uid, false);
      return { revoked: credentials.length };
    },

    /**
     * Drop recovery codes and the required flag when no second factor remains.
     *
     * @param {string} uid
     */
    async clearIfNoFactorsRemain(uid) {
      const state = await syncRequiredFlag(uid);
      if (!state.required) {
        await this.resetUser(uid);
      }
      return state;
    },
  };
}
