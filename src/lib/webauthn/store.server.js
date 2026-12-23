import "server-only";

import { getFirebaseAdminFirestore } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firestore/paths";

function dbOrThrow() {
  const db = getFirebaseAdminFirestore();
  if (!db) throw new Error("Firebase Admin is not configured");
  return db;
}

export function createFirestoreWebAuthnStore() {
  return {
    async saveChallenge(record) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.webauthnChallenges).doc(record.id).set({
        ...record,
        consumedAt: null,
      });
    },
    async consumeChallenge(id, nowMs) {
      const db = dbOrThrow();
      const ref = db.collection(COLLECTIONS.webauthnChallenges).doc(id);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const data = snap.data() ?? {};
        if (data.consumedAt) return null;
        if (!data.expiresAt || Date.parse(data.expiresAt) <= nowMs) return null;
        tx.update(ref, { consumedAt: new Date(nowMs).toISOString() });
        return { id: snap.id, ...data };
      });
    },
    async getCredential(credentialId) {
      const db = dbOrThrow();
      const snap = await db.collection(COLLECTIONS.webauthnCredentials).doc(credentialId).get();
      return snap.exists ? { credentialId: snap.id, ...snap.data() } : null;
    },
    async listCredentialsByUid(uid) {
      const db = dbOrThrow();
      const snap = await db.collection(COLLECTIONS.webauthnCredentials).where("uid", "==", uid).get();
      return snap.docs.map((doc) => ({ credentialId: doc.id, ...doc.data() }));
    },
    async saveCredential(record) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.webauthnCredentials).doc(record.credentialId).set(record);
    },
    async updateCredential(credentialId, patch) {
      const db = dbOrThrow();
      const ref = db.collection(COLLECTIONS.webauthnCredentials).doc(credentialId);
      await ref.update(patch);
      const snap = await ref.get();
      return snap.exists ? { credentialId: snap.id, ...snap.data() } : null;
    },
    async deleteCredential(credentialId) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.webauthnCredentials).doc(credentialId).delete();
      return true;
    },
  };
}
