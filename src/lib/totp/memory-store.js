/**
 * In-memory TOTP store for unit tests.
 */
export function createMemoryTotpStore() {
  /** @type {Map<string, object>} */
  const records = new Map();

  return {
    async get(uid) {
      const record = records.get(uid);
      return record ? { ...record } : null;
    },
    async save(uid, record) {
      records.set(uid, { ...record, uid });
    },
    async delete(uid) {
      records.delete(uid);
    },
    async consumeStep(uid, step, nowMs) {
      const current = records.get(uid);
      if (!current?.enabled || !current.secret) return null;
      if (typeof current.lastUsedStep === "number" && step <= current.lastUsedStep) {
        return null;
      }
      const next = {
        ...current,
        lastUsedStep: step,
        lastUsedAt: new Date(nowMs).toISOString(),
      };
      records.set(uid, next);
      return next;
    },
    _records: records,
  };
}
