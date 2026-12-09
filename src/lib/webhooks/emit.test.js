import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { commitThenNotify, completeAuditRecord, deferAuditWebhook, signContentWebhook, verifyWebhookSignature, buildContentWebhookPayload } from "./emit.js";
import { deliverContentChangeWebhook, scheduleContentChangeWebhook, shouldRetryWebhookStatus } from "./emit.server.js";

const SECRET = "test-webhook-secret";
const URL = "https://hooks.invalid/content";

const auditEvent = {
  id: "audit_1",
  timestamp: "2026-01-01T00:00:00.000Z",
  action: "update",
  source: "mcp",
  summary: "pii-summary",
  actor: {
    uid: "uid-1",
    email: "pii-email",
    displayName: "pii-name",
    role: "admin",
  },
  resource: {
    type: "page",
    id: "page-1",
    toolName: "update_page",
    path: "/people/hidden",
    slug: "hidden-person",
  },
  context: { label: "pii-label", builderPath: "/builder/hidden" },
  before: { body: "pii-before", email: "pii-email" },
  after: { body: "pii-after", donorName: "pii-name" },
  formAnswers: { phone: "pii-phone" },
};

function configuredEnv() {
  return {
    CONTENT_WEBHOOK_URL: URL,
    CONTENT_WEBHOOK_SECRET: SECRET,
  };
}

describe("content webhook signature", () => {
  it("signs timestamp.rawBody with HMAC-SHA256 and verifies it", () => {
    const timestamp = "1700000000";
    const rawBody = JSON.stringify({ id: "wh_1", type: "content.page.update" });
    const signature = `v1=${signContentWebhook(SECRET, timestamp, rawBody)}`;

    assert.equal(signature.startsWith("v1="), true);
    assert.equal(signature.includes(SECRET), false);
    assert.equal(
      verifyWebhookSignature(SECRET, timestamp, rawBody, signature, { nowSeconds: 1700000000 }),
      true,
    );
  });

  it("rejects a tampered body", () => {
    const timestamp = "1700000000";
    const rawBody = '{"id":"wh_1"}';
    const signature = `v1=${signContentWebhook(SECRET, timestamp, rawBody)}`;
    assert.equal(
      verifyWebhookSignature(SECRET, timestamp, '{"id":"wh_2"}', signature, { nowSeconds: 1700000100 }),
      false,
    );
  });

  it("rejects an expired timestamp", () => {
    const timestamp = "1700000000";
    const rawBody = "{}";
    const signature = `v1=${signContentWebhook(SECRET, timestamp, rawBody)}`;
    assert.equal(
      verifyWebhookSignature(SECRET, timestamp, rawBody, signature, {
        nowSeconds: 1700000000 + 301,
      }),
      false,
    );
  });

  it("accepts a timestamp at the tolerance boundary", () => {
    const timestamp = "1700000000";
    const rawBody = "{}";
    const signature = `v1=${signContentWebhook(SECRET, timestamp, rawBody)}`;
    assert.equal(
      verifyWebhookSignature(SECRET, timestamp, rawBody, signature, {
        nowSeconds: 1700000000 + 300,
      }),
      true,
    );
  });
});

describe("content webhook delivery", () => {
  /** @type {typeof console.error} */
  let originalError;

  afterEach(() => {
    if (originalError) console.error = originalError;
  });

  it("sends nothing when the URL or secret is unset or blank", async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return { ok: true, status: 200 };
    };

    for (const env of [
      {},
      { CONTENT_WEBHOOK_URL: "", CONTENT_WEBHOOK_SECRET: SECRET },
      { CONTENT_WEBHOOK_URL: "  ", CONTENT_WEBHOOK_SECRET: SECRET },
      { CONTENT_WEBHOOK_URL: URL, CONTENT_WEBHOOK_SECRET: "" },
      { CONTENT_WEBHOOK_URL: URL, CONTENT_WEBHOOK_SECRET: "   " },
      { CONTENT_WEBHOOK_URL: URL },
    ]) {
      const result = await deliverContentChangeWebhook(auditEvent, { env, fetchImpl });
      assert.equal(result.delivered, false);
      assert.equal(result.reason, "unconfigured");
      assert.equal(result.attempts, 0);
    }
    assert.equal(calls, 0);
  });

  it("retries 429 and 5xx and does not retry other 4xx", async () => {
    assert.equal(shouldRetryWebhookStatus(429), true);
    assert.equal(shouldRetryWebhookStatus(500), true);
    assert.equal(shouldRetryWebhookStatus(503), true);
    assert.equal(shouldRetryWebhookStatus(400), false);
    assert.equal(shouldRetryWebhookStatus(404), false);

    /** @type {number[]} */
    const sleeps = [];
    const ids = [];
    let serverAttempts = 0;
    const fetchImpl = async (_url, init) => {
      serverAttempts += 1;
      ids.push(init.headers["X-Church-Webhook-Id"]);
      assert.equal(init.headers["Content-Type"], "application/json");
      assert.equal(init.headers["X-Church-Webhook-Timestamp"], "1700000000");
      assert.equal(
        verifyWebhookSignature(SECRET, "1700000000", init.body, init.headers["X-Church-Webhook-Signature"], {
          nowSeconds: 1700000000,
        }),
        true,
      );
      assert.equal(init.signal instanceof AbortSignal, true);
      if (serverAttempts < 4) return { ok: false, status: 502 };
      return { ok: true, status: 200 };
    };

    const delivered = await deliverContentChangeWebhook(auditEvent, {
      env: configuredEnv(),
      fetchImpl,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      random: () => 0.5,
      nowSeconds: 1700000000,
      deliveryId: "wh_stable",
      timeoutMs: 5000,
    });

    assert.equal(delivered.delivered, true);
    assert.equal(delivered.attempts, 4);
    assert.deepEqual(ids, ["wh_stable", "wh_stable", "wh_stable", "wh_stable"]);
    assert.deepEqual(sleeps, [300, 500, 900]);

    let clientAttempts = 0;
    const rejected = await deliverContentChangeWebhook(auditEvent, {
      env: configuredEnv(),
      fetchImpl: async () => {
        clientAttempts += 1;
        return { ok: false, status: 400 };
      },
      sleep: async () => {
        throw new Error("should not retry");
      },
      deliveryId: "wh_once",
    });
    assert.equal(rejected.delivered, false);
    assert.equal(rejected.status, 400);
    assert.equal(clientAttempts, 1);
  });

  it("retries network errors and stops after the retry budget", async () => {
    let calls = 0;
    await assert.rejects(
      () =>
        deliverContentChangeWebhook(auditEvent, {
          env: configuredEnv(),
          fetchImpl: async () => {
            calls += 1;
            throw new Error("ECONNRESET");
          },
          sleep: async () => {},
          deliveryId: "wh_net",
        }),
      /network/,
    );
    assert.equal(calls, 4);
  });

  it("builds an allowlisted payload and omits PII-like audit fields", async () => {
    /** @type {string[]} */
    const bodies = [];
    await deliverContentChangeWebhook(auditEvent, {
      env: configuredEnv(),
      deliveryId: "wh_allow",
      nowSeconds: 1700000000,
      fetchImpl: async (_url, init) => {
        bodies.push(init.body);
        return { ok: true, status: 200 };
      },
    });

    const payload = JSON.parse(bodies[0]);
    assert.deepEqual(payload, {
      id: "wh_allow",
      type: "content.page.update",
      entity: "page",
      collection: "pages",
      docId: "page-1",
      action: "update",
      occurredAt: "2026-01-01T00:00:00.000Z",
      source: "mcp",
      toolName: "update_page",
      actorUid: "uid-1",
    });

    const serialized = bodies[0];
    for (const marker of ["pii-email", "pii-name", "pii-summary", "pii-label", "pii-before", "pii-after", "pii-phone", "hidden-person"]) {
      assert.equal(serialized.includes(marker), false, marker);
    }

    const direct = buildContentWebhookPayload(auditEvent, { deliveryId: "wh_allow" });
    assert.equal(JSON.stringify(direct).includes("pii-email"), false);
  });

  it("still returns the audit id when delivery throws", async () => {
    /** @type {unknown[]} */
    const logs = [];
    originalError = console.error;
    console.error = (...args) => {
      logs.push(args);
    };

    const eventId = completeAuditRecord("audit_1", auditEvent, () => {
      throw new Error(`boom ${SECRET} {"email":"pii-email"}`);
    });
    assert.equal(eventId, "audit_1");

    scheduleContentChangeWebhook(auditEvent, {
      env: configuredEnv(),
      deliveryId: "wh_throw",
      fetchImpl: async () => {
        throw new Error(`socket ${SECRET} pii-email`);
      },
      sleep: async () => {},
    });

    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });

    const logged = JSON.stringify(logs);
    assert.equal(logged.includes(SECRET), false);
    assert.equal(logged.includes("pii-email"), false);
    assert.match(logged, /delivery failed/);
  });
});

describe("audit webhook after commit", () => {
  it("does not fire when the batch commit fails", async () => {
    let fired = 0;
    const pending = deferAuditWebhook("audit_batch", auditEvent, () => {
      fired += 1;
    });

    await assert.rejects(
      () =>
        commitThenNotify(async () => {
          throw new Error("commit failed");
        }, pending),
      /commit failed/,
    );
    assert.equal(fired, 0);
    assert.equal(typeof pending.afterCommit, "function");
  });

  it("fires only after a successful commit", async () => {
    /** @type {string[]} */
    const seen = [];
    const pending = deferAuditWebhook("audit_batch", auditEvent, () => {
      seen.push("notify");
    });

    const eventId = await commitThenNotify(async () => {
      seen.push("commit");
    }, pending);

    assert.deepEqual(seen, ["commit", "notify"]);
    assert.equal(eventId, "audit_batch");
  });
});
