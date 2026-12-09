import { createHmac, timingSafeEqual } from "node:crypto";

import { AUDIT_ACTIONS, AUDIT_RESOURCE_TYPES, AUDIT_SOURCES } from "../audit/schema.js";

export const CONTENT_WEBHOOK_TIMEOUT_MS = 5000;
export const CONTENT_WEBHOOK_MAX_RETRIES = 3;
export const CONTENT_WEBHOOK_SIGNATURE_TOLERANCE_SEC = 300;

export const WEBHOOK_HEADER_TIMESTAMP = "X-Church-Webhook-Timestamp";
export const WEBHOOK_HEADER_SIGNATURE = "X-Church-Webhook-Signature";
export const WEBHOOK_HEADER_ID = "X-Church-Webhook-Id";

/** @type {Record<string, string>} */
const RESOURCE_COLLECTIONS = {
  page: "pages",
  module: "pages",
  site_config: "site",
  nav: "navNodes",
  media: "media",
  bulletin: "bulletins",
  user: "users",
  admin_documentation: "site",
  donation_page: "pages",
  form_submission: "formSubmissions",
  prayer_intention: "prayerIntentions",
  email_integration: "integrations",
  email_subscriber: "emailSubscribers",
  email_campaign: "emailCampaigns",
  donation: "donations",
  donor: "users",
  donation_subscription: "subscriptions",
  site_bootstrap: "site",
};

/**
 * @param {string} secret
 * @param {string} timestamp
 * @param {string} rawBody
 * @returns {string} hex digest
 */
export function signContentWebhook(secret, timestamp, rawBody) {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

/**
 * @param {string} secret
 * @param {string | number} timestamp
 * @param {string} rawBody
 * @param {string} signature `v1=<hex>`
 * @param {{ toleranceSec?: number, nowSeconds?: number }} [options]
 * @returns {boolean}
 */
export function verifyWebhookSignature(secret, timestamp, rawBody, signature, options = {}) {
  const toleranceSec = options.toleranceSec ?? CONTENT_WEBHOOK_SIGNATURE_TOLERANCE_SEC;
  if (typeof secret !== "string" || secret.length === 0) return false;
  if (typeof signature !== "string" || typeof rawBody !== "string") return false;
  if (typeof timestamp !== "string" && typeof timestamp !== "number") return false;

  const timestampText = String(timestamp);
  const ts = Number(timestampText);
  if (!Number.isFinite(ts)) return false;

  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > toleranceSec) return false;

  const expected = `v1=${signContentWebhook(secret, timestampText, rawBody)}`;
  const actual = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (actual.length !== expectedBuf.length) return false;
  return timingSafeEqual(actual, expectedBuf);
}

/**
 * @param {unknown} value
 * @param {readonly string[]} allowed
 * @returns {string | undefined}
 */
function allowlisted(value, allowed) {
  if (typeof value !== "string") return undefined;
  return allowed.includes(value) ? value : undefined;
}

/**
 * Allowlisted notification body. Copies nothing else from the audit event.
 * @param {object} auditEvent
 * @param {{ deliveryId: string }} options
 */
export function buildContentWebhookPayload(auditEvent, options) {
  const event = auditEvent && typeof auditEvent === "object" ? auditEvent : {};
  const resource =
    "resource" in event && event.resource && typeof event.resource === "object" ? event.resource : {};
  const actor = "actor" in event && event.actor && typeof event.actor === "object" ? event.actor : {};

  const entity = allowlisted(
    "type" in resource ? resource.type : undefined,
    AUDIT_RESOURCE_TYPES,
  );
  const action = allowlisted("action" in event ? event.action : undefined, AUDIT_ACTIONS);
  const source = allowlisted("source" in event ? event.source : undefined, AUDIT_SOURCES);
  const safeEntity = entity ?? "unknown";
  const safeAction = action ?? "unknown";

  /** @type {Record<string, string>} */
  const payload = {
    id: options.deliveryId,
    type: `content.${safeEntity}.${safeAction}`,
    entity: safeEntity,
    collection: entity ? RESOURCE_COLLECTIONS[entity] ?? entity : "unknown",
    docId: typeof resource.id === "string" ? resource.id : "",
    action: safeAction,
    occurredAt: typeof event.timestamp === "string" ? event.timestamp : "",
  };

  if (source) payload.source = source;

  const toolName = "toolName" in resource && typeof resource.toolName === "string" ? resource.toolName : "";
  if (toolName) payload.toolName = toolName;

  const actorUid = "uid" in actor && typeof actor.uid === "string" ? actor.uid : "";
  if (actorUid) payload.actorUid = actorUid;

  return payload;
}

/**
 * @param {unknown} error
 */
export function logWebhookFailure(error) {
  const status =
    error && typeof error === "object" && "status" in error && typeof error.status === "number"
      ? error.status
      : undefined;
  if (status) {
    console.error("[content-webhook] delivery failed", { status });
    return;
  }
  console.error("[content-webhook] delivery failed", { reason: "network" });
}

/**
 * Runs the outbound notifier after an audit event is recorded.
 * The notifier cannot reject the caller.
 * @param {string} eventId
 * @param {object} auditEvent
 * @param {(auditEvent: object) => unknown} [notify]
 * @returns {string}
 */
export function completeAuditRecord(eventId, auditEvent, notify) {
  if (typeof notify === "function") {
    try {
      const pending = notify(auditEvent);
      if (pending && typeof pending === "object" && "then" in pending && typeof pending.then === "function") {
        Promise.resolve(pending).catch((error) => {
          logWebhookFailure(error);
        });
      }
    } catch (error) {
      logWebhookFailure(error);
    }
  }
  return eventId;
}

/**
 * Hold the webhook until the caller has committed the shared batch.
 * `afterCommit` is the only path that notifies.
 * @param {string} eventId
 * @param {object} auditEvent
 * @param {(auditEvent: object) => unknown} [notify]
 * @returns {{ eventId: string, afterCommit: () => string }}
 */
export function deferAuditWebhook(eventId, auditEvent, notify) {
  return {
    eventId,
    afterCommit() {
      return completeAuditRecord(eventId, auditEvent, notify);
    },
  };
}

/**
 * Run `commit` first. The webhook hook runs only when commit resolves.
 * @param {() => Promise<unknown>} commit
 * @param {{ afterCommit: () => string }} pending
 * @returns {Promise<string>}
 */
export async function commitThenNotify(commit, pending) {
  await commit();
  return pending.afterCommit();
}
