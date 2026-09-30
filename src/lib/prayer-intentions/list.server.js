import "server-only";

import { getFirebaseAdminFirestore } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firestore/paths";

import { filterPrayerIntentions } from "./list.js";

/**
 * @param {{
 *   dateFrom?: string,
 *   dateTo?: string,
 *   groupId?: string,
 *   status?: string,
 * }} [filters]
 */
export async function listPrayerIntentions(filters = {}) {
  const db = getFirebaseAdminFirestore();
  if (!db) throw new Error("Firebase Admin is not configured");

  let query = db.collection(COLLECTIONS.prayerIntentions);
  if (filters.status === "approved" || filters.status === "rejected") {
    query = query.where("status", "==", filters.status);
  }

  const snap = await query.get();
  const rows = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  return filterPrayerIntentions(rows, filters);
}
