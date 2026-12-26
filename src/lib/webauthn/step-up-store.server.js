import "server-only";

import { getFirebaseAdminFirestore } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firestore/paths";

import { authTimeDocId } from "./step-up.js";

function dbOrThrow() {
  const db = getFirebaseAdminFirestore();
  if (!db) throw new Error("Firebase Admin is not configured");
  return db;
}

export function createFirestoreStepUpStore() {
  return {
    async getSession(uid, authTime) {
      const db = dbOrThrow();
      const snap = await db
        .collection(COLLECTIONS.webauthnSessions)
        .doc(uid)
        .collection("auths")
        .doc(authTimeDocId(authTime))
        .get();
      return snap.exists ? snap.data() : null;
    },
    async saveSession(record) {
      const db = dbOrThrow();
      await db
        .collection(COLLECTIONS.webauthnSessions)
        .doc(record.uid)
        .collection("auths")
        .doc(authTimeDocId(record.authTime))
        .set(record);
    },
    async deleteSessionsForUid(uid) {
      const db = dbOrThrow();
      const snap = await db.collection(COLLECTIONS.webauthnSessions).doc(uid).collection("auths").get();
      const batch = db.batch();
      for (const doc of snap.docs) batch.delete(doc.ref);
      batch.delete(db.collection(COLLECTIONS.webauthnSessions).doc(uid));
      await batch.commit();
    },
    async saveGrant(record) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.webauthnStepUpGrants).doc(record.id).set({
        ...record,
        consumedAt: null,
      });
    },
    async consumeGrant(id, nowMs) {
      const db = dbOrThrow();
      const ref = db.collection(COLLECTIONS.webauthnStepUpGrants).doc(id);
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
    async getRecovery(uid) {
      const db = dbOrThrow();
      const snap = await db.collection(COLLECTIONS.webauthnRecovery).doc(uid).get();
      return snap.exists ? snap.data() : null;
    },
    async saveRecovery(uid, record) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.webauthnRecovery).doc(uid).set(record);
    },
    async deleteRecovery(uid) {
      const db = dbOrThrow();
      await db.collection(COLLECTIONS.webauthnRecovery).doc(uid).delete();
    },
    async setRequiredFlag(uid, required) {
      const db = dbOrThrow();
      const ref = db.collection(COLLECTIONS.users).doc(uid);
      const snap = await ref.get();
      if (!snap.exists) return;
      const next = required === true;
      if (
        snap.data()?.webauthnRequired === next &&
        snap.data()?.secondFactorRequired === next
      ) {
        return;
      }
      await ref.update({
        webauthnRequired: next,
        secondFactorRequired: next,
        updatedAt: new Date().toISOString(),
      });
    },
    async getRequiredFlag(uid) {
      const db = dbOrThrow();
      const snap = await db.collection(COLLECTIONS.users).doc(uid).get();
      return (
        snap.exists &&
        (snap.data()?.secondFactorRequired === true || snap.data()?.webauthnRequired === true)
      );
    },
  };
}
