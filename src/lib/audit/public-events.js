/**
 * Audit inputs for unauthenticated public writes.
 * The actor has no account. The payload is ids, type, action, and source only.
 */

/** @typedef {import('./schema.js').AuditAction} AuditAction */
/** @typedef {import('./schema.js').AuditResourceType} AuditResourceType */

/** Schema requires a uid. Public visitors have none, so this sentinel is not an account. */
export const PUBLIC_AUDIT_ACTOR = Object.freeze({ uid: "public" });

/**
 * @param {AuditAction} action
 * @param {AuditResourceType} resourceType
 * @param {string} id
 */
function publicAuditInput(action, resourceType, id) {
  const docId = String(id || "").trim();
  if (!docId) {
    throw new Error("Public audit id is required");
  }

  return {
    action,
    actor: { uid: PUBLIC_AUDIT_ACTOR.uid },
    source: /** @type {const} */ ("public"),
    resource: { type: resourceType, id: docId },
    summary: `${action} ${resourceType}`,
  };
}

/** @param {string} intentionId */
export function publicPrayerIntentionSubmittedAudit(intentionId) {
  return publicAuditInput("create", "prayer_intention", intentionId);
}

/** @param {string} submissionId */
export function publicFormSubmissionAudit(submissionId) {
  return publicAuditInput("create", "form_submission", submissionId);
}

/** @param {string} subscriberId */
export function publicUnsubscribeAudit(subscriberId) {
  return publicAuditInput("update", "email_subscriber", subscriberId);
}
