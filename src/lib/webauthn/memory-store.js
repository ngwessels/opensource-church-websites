/**
 * In-memory WebAuthn store for unit tests. Challenge consume is atomic.
 */
export function createMemoryWebAuthnStore() {
  /** @type {Map<string, object>} */
  const challenges = new Map();
  /** @type {Map<string, object>} */
  const credentials = new Map();

  return {
    async saveChallenge(record) {
      challenges.set(record.id, { ...record, consumedAt: null });
    },
    async consumeChallenge(id, nowMs) {
      const current = challenges.get(id);
      if (!current) return null;
      if (current.consumedAt) return null;
      if (Date.parse(current.expiresAt) <= nowMs) return null;
      const consumed = { ...current, consumedAt: new Date(nowMs).toISOString() };
      challenges.set(id, consumed);
      return current;
    },
    async getCredential(credentialId) {
      return credentials.get(credentialId) ?? null;
    },
    async listCredentialsByUid(uid) {
      return [...credentials.values()].filter((item) => item.uid === uid);
    },
    async saveCredential(record) {
      credentials.set(record.credentialId, { ...record });
    },
    async updateCredential(credentialId, patch) {
      const current = credentials.get(credentialId);
      if (!current) return null;
      const next = { ...current, ...patch };
      credentials.set(credentialId, next);
      return next;
    },
    async deleteCredential(credentialId) {
      return credentials.delete(credentialId);
    },
    _challenges: challenges,
    _credentials: credentials,
  };
}
