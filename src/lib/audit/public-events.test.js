import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { buildAuditEventRecord } from "./schema.js";
import { buildContentWebhookPayload } from "../webhooks/emit.js";
import {
  PUBLIC_AUDIT_ACTOR,
  publicFormSubmissionAudit,
  publicPrayerIntentionSubmittedAudit,
  publicUnsubscribeAudit,
  recordPublicAudit,
} from "./public-events.js";

const PII_MARKERS = [
  "email",
  "name",
  "phone",
  "intention",
  "values",
  "ipAddress",
  "ipCity",
  "visitor@",
  "Jane",
];

/**
 * @param {Record<string, unknown>} input
 * @param {string} id
 */
function assertPublicAuditShape(input, id) {
  assert.deepEqual(Object.keys(input).sort(), ["action", "actor", "resource", "source", "summary"]);
  assert.deepEqual(input.actor, { uid: PUBLIC_AUDIT_ACTOR.uid });
  assert.equal(input.source, "public");
  assert.deepEqual(Object.keys(/** @type {object} */ (input.resource)).sort(), ["id", "type"]);
  assert.equal(/** @type {{ id: string }} */ (input.resource).id, id);
  assert.equal("email" in /** @type {object} */ (input.actor), false);

  const serialized = JSON.stringify(input);
  for (const marker of ["visitor@", "Jane", "secret-intention", "10.0.0.1"]) {
    assert.equal(serialized.includes(marker), false, marker);
  }

  const event = buildAuditEventRecord({
    id: "audit_public",
    action: /** @type {import('./schema.js').AuditAction} */ (input.action),
    actor: /** @type {import('./schema.js').AuditActor} */ (input.actor),
    source: /** @type {import('./schema.js').AuditSource} */ (input.source),
    resource: /** @type {import('./schema.js').AuditResource} */ (input.resource),
    summary: String(input.summary),
  });
  const payload = buildContentWebhookPayload(event, { deliveryId: "wh_public" });
  assert.equal(payload.source, "public");
  assert.equal(payload.docId, id);
  assert.equal(payload.actorUid, "public");
  const payloadText = JSON.stringify(payload);
  for (const marker of PII_MARKERS) {
    if (marker === "name" || marker === "email" || marker === "phone" || marker === "intention" || marker === "values") {
      assert.equal(Object.prototype.hasOwnProperty.call(payload, marker), false, marker);
    }
    assert.equal(payloadText.includes("visitor@"), false);
    assert.equal(payloadText.includes("secret-intention"), false);
  }
}

describe("public audit events", () => {
  it("records a prayer intention submit with ids only", () => {
    const input = publicPrayerIntentionSubmittedAudit("intention_1");
    assert.equal(input.action, "create");
    assert.equal(input.resource.type, "prayer_intention");
    assertPublicAuditShape(input, "intention_1");
    const source = readFileSync("src/app/api/prayer-intentions/submit/route.js", "utf8");
    assert.match(
      source,
      /recordPublicAudit\(\s*recordAuditEvent,\s*publicPrayerIntentionSubmittedAudit\(intentionId\)\s*\)/,
    );
    assert.equal(source.includes("recordAuditEvent({\n"), false);
  });

  it("records a form submit with ids only", () => {
    const input = publicFormSubmissionAudit("submission_1");
    assert.equal(input.action, "create");
    assert.equal(input.resource.type, "form_submission");
    assertPublicAuditShape(input, "submission_1");
    const source = readFileSync("src/app/api/forms/submit/route.js", "utf8");
    assert.match(
      source,
      /recordPublicAudit\(\s*recordAuditEvent,\s*publicFormSubmissionAudit\(submissionId\)\s*\)/,
    );
  });

  it("records an unsubscribe with the subscriber id only", () => {
    const input = publicUnsubscribeAudit("subscriber_1");
    assert.equal(input.action, "update");
    assert.equal(input.resource.type, "email_subscriber");
    assertPublicAuditShape(input, "subscriber_1");
    const source = readFileSync("src/lib/email-list/subscribers.server.js", "utf8");
    assert.match(
      source,
      /recordPublicAudit\(\s*recordAuditEvent,\s*publicUnsubscribeAudit\(doc\.id\)\s*\)/,
    );
    const call = source.slice(source.indexOf("publicUnsubscribeAudit"));
    assert.equal(call.slice(0, 400).includes("subscriber.email"), false);
  });

  it("does not fail the public path when the audit write throws", async () => {
    /** @type {string[]} */
    const logs = [];
    const input = publicPrayerIntentionSubmittedAudit("intention_1");
    let settled = false;

    await recordPublicAudit(
      async () => {
        throw new Error("firestore down intention_1 pii-contact");
      },
      input,
      (message) => logs.push(message),
    );
    settled = true;

    assert.equal(settled, true);
    assert.deepEqual(logs, ["[audit] public prayer_intention event was not recorded"]);
    assert.equal(logs[0].includes("intention_1"), false);
    assert.equal(logs[0].includes("pii-contact"), false);
  });
});
