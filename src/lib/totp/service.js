import QRCode from "qrcode";

import {
  TOTP_PENDING_TTL_MS,
  buildOtpauthUrl,
  generateTotpSecret,
  verifyTotpCode,
} from "./totp.js";

/**
 * @param {object} deps
 * @param {object} deps.store
 * @param {() => number} [deps.now]
 */
export function createTotpService(deps) {
  const now = deps.now ?? Date.now;

  return {
    /**
     * @param {string} uid
     */
    async getPublicStatus(uid) {
      const record = await deps.store.get(uid);
      return {
        enabled: record?.enabled === true,
        pending: Boolean(record?.pendingSecret) && Date.parse(record.pendingExpiresAt || 0) > now(),
      };
    },

    /**
     * @param {object} input
     * @param {string} input.uid
     * @param {string} input.email
     * @param {string} input.issuer
     */
    async startEnrollment(input) {
      const existing = await deps.store.get(input.uid);
      if (existing?.enabled === true) {
        throw Object.assign(new Error("totp_already_enabled"), { status: 409 });
      }
      const secret = generateTotpSecret();
      const createdAtMs = now();
      await deps.store.save(input.uid, {
        uid: input.uid,
        enabled: false,
        secret: null,
        pendingSecret: secret,
        pendingExpiresAt: new Date(createdAtMs + TOTP_PENDING_TTL_MS).toISOString(),
        lastUsedStep: null,
        createdAt: existing?.createdAt ?? new Date(createdAtMs).toISOString(),
        updatedAt: new Date(createdAtMs).toISOString(),
      });
      const otpauthUrl = buildOtpauthUrl({
        issuer: input.issuer,
        account: input.email || input.uid,
        secret,
      });
      const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 240,
      });
      return {
        secret,
        otpauthUrl,
        qrDataUrl,
        issuer: input.issuer,
        account: input.email || input.uid,
      };
    },

    /**
     * @param {object} input
     * @param {string} input.uid
     * @param {unknown} input.code
     */
    async confirmEnrollment(input) {
      const record = await deps.store.get(input.uid);
      if (!record?.pendingSecret) {
        throw Object.assign(new Error("totp_enrollment_missing"), { status: 400 });
      }
      if (!record.pendingExpiresAt || Date.parse(record.pendingExpiresAt) <= now()) {
        throw Object.assign(new Error("totp_enrollment_expired"), { status: 400 });
      }
      const verified = verifyTotpCode({
        secret: record.pendingSecret,
        code: input.code,
        nowMs: now(),
      });
      if (!verified.ok) {
        throw Object.assign(new Error(verified.reason), { status: 401 });
      }
      await deps.store.save(input.uid, {
        uid: input.uid,
        enabled: true,
        secret: record.pendingSecret,
        pendingSecret: null,
        pendingExpiresAt: null,
        lastUsedStep: verified.step,
        createdAt: record.createdAt ?? new Date(now()).toISOString(),
        confirmedAt: new Date(now()).toISOString(),
        updatedAt: new Date(now()).toISOString(),
      });
      return { enabled: true };
    },

    /**
     * @param {object} input
     * @param {string} input.uid
     * @param {unknown} input.code
     */
    async verifyStepUp(input) {
      const record = await deps.store.get(input.uid);
      if (!record?.enabled || typeof record.secret !== "string") {
        throw Object.assign(new Error("totp_not_enabled"), { status: 400 });
      }
      const verified = verifyTotpCode({
        secret: record.secret,
        code: input.code,
        nowMs: now(),
        lastUsedStep: record.lastUsedStep,
      });
      if (!verified.ok) {
        throw Object.assign(new Error(verified.reason), { status: 401 });
      }
      const consumed = await deps.store.consumeStep(input.uid, verified.step, now());
      if (!consumed) {
        throw Object.assign(new Error("totp_code_replayed"), { status: 401 });
      }
      return { ok: true, step: verified.step };
    },

    /**
     * @param {string} uid
     */
    async disable(uid) {
      const record = await deps.store.get(uid);
      if (!record?.enabled && !record?.pendingSecret) {
        throw Object.assign(new Error("totp_not_enabled"), { status: 404 });
      }
      await deps.store.delete(uid);
      return { enabled: false };
    },
  };
}
