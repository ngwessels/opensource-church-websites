import "server-only";

import { recordAuditEvent } from "@/lib/audit/record.server";
import { getMcpAuthContext } from "@/lib/cms/auth";
import { getFirebaseAdminFirestore } from "@/lib/firebase/admin";
import { COLLECTIONS } from "@/lib/firestore/paths";
import { generateUploadToken, hashUploadToken } from "@/lib/media/upload-link";
import { getSiteBaseUrlServer } from "@/lib/seo/site-url.server";

import { getPrayerIntentionsSettings } from "./digest.js";
import {
  assertExportDateRange,
  prayerIntentionsExportFilename,
} from "./list.js";
import { listPrayerIntentions } from "./list.server.js";
import { buildPrayerIntentionsWorkbook } from "./xlsx.js";

/** Download links expire after 15 minutes. */
export const PRAYER_INTENTION_EXPORT_TTL_MS = 15 * 60 * 1000;

/**
 * @param {string} baseUrl
 * @param {string} token
 */
export function buildPrayerIntentionsExportUrl(baseUrl, token) {
  const origin = String(baseUrl || "").replace(/\/+$/, "");
  return `${origin}/api/prayer-intentions/export/${token}`;
}

function createdByFromMcp() {
  try {
    const ctx = getMcpAuthContext();
    return {
      uid: ctx.uid || null,
      connectionId: ctx.connectionId || null,
    };
  } catch {
    return { uid: null, connectionId: null };
  }
}

/**
 * @param {unknown} status
 * @returns {"approved" | "rejected" | null}
 */
function normalizeStatus(status) {
  if (status == null || status === "") return null;
  if (status === "approved" || status === "rejected") return status;
  throw new Error("status must be approved or rejected.");
}

/**
 * @param {{
 *   dateFrom: string,
 *   dateTo: string,
 *   status?: string,
 *   groupId?: string,
 * }} input
 */
export async function createPrayerIntentionsExportLink(input) {
  const { dateFrom, dateTo } = assertExportDateRange(input.dateFrom, input.dateTo);
  const status = normalizeStatus(input.status);
  const groupId = typeof input.groupId === "string" ? input.groupId.trim() : "";

  const db = getFirebaseAdminFirestore();
  if (!db) throw new Error("Firebase Admin is not configured");

  const intentions = await listPrayerIntentions({
    dateFrom,
    dateTo,
    status: status || undefined,
    groupId: groupId || undefined,
  });

  const token = generateUploadToken();
  const tokenHash = hashUploadToken(token);
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + PRAYER_INTENTION_EXPORT_TTL_MS).toISOString();
  const filename = prayerIntentionsExportFilename(dateFrom, dateTo);
  const baseUrl = await getSiteBaseUrlServer();

  await db.collection(COLLECTIONS.prayerIntentionExports).doc(tokenHash).set({
    dateFrom,
    dateTo,
    status,
    groupId: groupId || null,
    filename,
    createdAt,
    expiresAt,
    createdBy: createdByFromMcp(),
  });

  const filterNotes = [
    status ? `status ${status}` : "",
    groupId ? `group ${groupId}` : "",
  ].filter(Boolean);
  const filterSuffix = filterNotes.length > 0 ? `, ${filterNotes.join(", ")}` : "";

  await recordAuditEvent({
    action: "export",
    source: "mcp",
    resource: {
      type: "prayer_intention",
      toolName: "export_prayer_intentions",
    },
    summary: `Exported prayer intentions ${dateFrom} to ${dateTo} (${intentions.length} row(s)${filterSuffix})`,
  });

  return {
    downloadUrl: buildPrayerIntentionsExportUrl(baseUrl, token),
    expiresAt,
    filename,
    rowCount: intentions.length,
  };
}

/**
 * @param {string} token
 * @returns {Promise<{ filename: string, body: Buffer } | null>}
 */
export async function readPrayerIntentionsExportFile(token) {
  if (typeof token !== "string" || !token.trim()) return null;

  const db = getFirebaseAdminFirestore();
  if (!db) throw new Error("Firebase Admin is not configured");

  let tokenHash;
  try {
    tokenHash = hashUploadToken(token);
  } catch {
    return null;
  }

  const snap = await db.collection(COLLECTIONS.prayerIntentionExports).doc(tokenHash).get();
  if (!snap.exists) return null;

  const session = snap.data() || {};
  const expiresAt = session.expiresAt ? new Date(String(session.expiresAt)).getTime() : 0;
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;

  let range;
  try {
    range = assertExportDateRange(session.dateFrom, session.dateTo);
  } catch {
    return null;
  }

  const status = session.status === "approved" || session.status === "rejected" ? session.status : undefined;
  const groupId = typeof session.groupId === "string" ? session.groupId : "";
  const intentions = await listPrayerIntentions({
    dateFrom: range.dateFrom,
    dateTo: range.dateTo,
    status,
    groupId: groupId || undefined,
  });
  const settings = await getPrayerIntentionsSettings();
  const body = await buildPrayerIntentionsWorkbook(intentions, settings.groups);
  const filename =
    typeof session.filename === "string" && session.filename.endsWith(".xlsx")
      ? session.filename
      : prayerIntentionsExportFilename(range.dateFrom, range.dateTo);

  return { filename, body };
}
