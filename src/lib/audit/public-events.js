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

/**
 * The visitor's write is already saved. An audit failure must not change the response.
 * The log line names the resource type only.
 * @param {(input: ReturnType<typeof publicAuditInput>) => Promise<unknown>} record
 * @param {ReturnType<typeof publicAuditInput>} input
 * @param {(message: string) => void} [log]
 */
export async function recordPublicAudit(record, input, log = console.error) {
  try {
    await record(input);
  } catch {
    const type =
      input && input.resource && typeof input.resource.type === "string"
        ? input.resource.type
        : "unknown";
    log(`[audit] public ${type} event was not recorded`);
  }
}
