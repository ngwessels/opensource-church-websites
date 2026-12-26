import "server-only";

import { getFirebaseAdminFirestore } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firestore/paths";

function dbOrThrow() {
  const db = getFirebaseAdminFirestore();
  if (!db) throw new Error("Firebase Admin is not configured");
  return db;
}

export function createFirestoreTotpStore() {
  return {
    async get(uid) {
      const db = dbOrThrow();
      const snap = await db.collection(COLLECTIONS.totpSecrets).doc(uid).get();
      return snap.exists ? { uid: snap.id, ...snap.data() } : null;
    },
    async save(uid, record) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.totpSecrets).doc(uid).set({ ...record, uid });
    },
    async delete(uid) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.totpSecrets).doc(uid).delete();
    },
    async consumeStep(uid, step, nowMs) {
      const db = dbOrThrow();
      const ref = db.collection(COLLECTIONS.totpSecrets).doc(uid);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const data = snap.data() ?? {};
        if (data.enabled !== true || typeof data.secret !== "string") return null;
        if (typeof data.lastUsedStep === "number" && step <= data.lastUsedStep) {
          return null;
        }
        const next = {
          ...data,
          uid,
          lastUsedStep: step,
          lastUsedAt: new Date(nowMs).toISOString(),
        };
        tx.set(ref, next);
        return next;
      });
    },
  };
}
