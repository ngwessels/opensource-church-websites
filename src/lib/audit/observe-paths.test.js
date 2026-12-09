import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { describe, it } from "node:test";

register("./test-alias-hook.js", import.meta.url);

const { buildAuditEventRecord } = await import("./schema.js");
const { buildContentWebhookPayload } = await import("../webhooks/emit.js");
const { observeAuditInput, opaqueAuditDocRef, recordObservedAudit } = await import("./public-events.js");
const { handleStripeWebhookEvent } = await import("../donations/stripe-webhook.js");
const { syncDonationsFromStripe } = await import("../donations/stripe-sync.js");
const { upsertSubscriptionFromStripe } = await import("../donations/subscription-sync.js");
const { linkDonorRecordsByEmail } = await import("../donors/link.js");
const { syncDonorSubscriptionsFromStripe } = await import("../donors/sync-subscriptions.js");
const { cancelDonorSubscription } = await import("../stripe/subscriptions.js");
const { UNAUDITED_FIRESTORE_WRITE_ALLOWLIST } = await import("./firestore-write-allowlist.js");

const ALLOWED_KEYS = ["action", "actor", "resource", "source", "summary"];
const PII_SAMPLES = [
  "guest@example.com",
  "Ann Donor",
  "cus_secret",
  "pi_secret",
  "2500",
  "usd",
  "Please pray",
];

/**
 * @param {Record<string, unknown>} input
 */
function assertAuditKeys(input) {
  assert.deepEqual(Object.keys(input).sort(), ALLOWED_KEYS);
  assert.deepEqual(Object.keys(/** @type {object} */ (input.actor)).sort(), ["uid"]);
  assert.deepEqual(Object.keys(/** @type {object} */ (input.resource)).sort(), ["id", "type"]);
  assert.equal("email" in /** @type {object} */ (input.actor), false);
  const serialized = JSON.stringify(input);
  for (const sample of PII_SAMPLES) {
    assert.equal(serialized.includes(sample), false, sample);
  }
  const event = buildAuditEventRecord({
    id: "audit_observe",
    action: /** @type {import("./schema.js").AuditAction} */ (input.action),
    actor: /** @type {import("./schema.js").AuditActor} */ (input.actor),
    source: /** @type {import("./schema.js").AuditSource} */ (input.source),
    resource: /** @type {import("./schema.js").AuditResource} */ (input.resource),
    summary: String(input.summary),
  });
  const payload = buildContentWebhookPayload(event, { deliveryId: "wh_observe" });
  assert.deepEqual(Object.keys(payload).sort(), [
    "action",
    "actorUid",
    "collection",
    "docId",
    "entity",
    "id",
    "occurredAt",
    "source",
    "type",
  ]);
  const payloadText = JSON.stringify(payload);
  for (const sample of PII_SAMPLES) {
    assert.equal(payloadText.includes(sample), false, sample);
  }
}

/** @param {Error} [error] */
function throwingRecorder(error = new Error("audit down guest@example.com 2500 usd")) {
  return async () => {
    throw error;
  };
}

function memoryDb() {
  /** @type {Record<string, Record<string, object>>} */
  const collections = {};
  function bucket(name) {
    if (!collections[name]) collections[name] = {};
    return collections[name];
  }
  function docRef(name, id) {
    const ref = {
      id,
      get: async () => ({
        id,
        exists: Boolean(bucket(name)[id]),
        data: () => bucket(name)[id],
        ref,
      }),
      set: async (data, options = {}) => {
        bucket(name)[id] = options.merge ? { ...bucket(name)[id], ...data } : data;
      },
      update: async (data) => {
        bucket(name)[id] = { ...bucket(name)[id], ...data };
      },
      delete: async () => {
        delete bucket(name)[id];
      },
    };
    return ref;
  }
  const db = {
    collection(name) {
      return {
        doc: (id) => docRef(name, id),
        where(field, _op, value) {
          const run = async () => {
            const matches = Object.entries(bucket(name))
              .filter(([, data]) => data[field] === value)
              .map(([id]) => docRef(name, id));
            const docs = matches.map((ref) => ({
              id: ref.id,
              data: () => bucket(name)[ref.id],
              ref,
            }));
            return { empty: docs.length === 0, docs };
          };
          return { limit: () => ({ get: run }), get: run };
        },
        limit: () => ({ get: async () => ({ empty: true, docs: [] }) }),
      };
    },
    batch() {
      /** @type {Array<() => Promise<void>>} */
      const ops = [];
      return {
        set(ref, data, options) {
          ops.push(() => ref.set(data, options));
        },
        update(ref, data) {
          ops.push(() => ref.update(data));
        },
        async commit() {
          for (const op of ops) await op();
        },
      };
    },
  };
  return { db, collections };
}

describe("observed audit inputs", () => {
  it("allows only id, type, action, and source", () => {
    const samples = [
      observeAuditInput("create", "donation", "donation_doc", "stripe"),
      observeAuditInput("update", "donor", "donor-link:run", "system"),
      observeAuditInput("update", "donation_subscription", "subscription-sync:run", "stripe"),
      observeAuditInput("create", "site_bootstrap", "config", "system"),
    ];
    for (const input of samples) {
      assertAuditKeys(input);
    }
    assert.equal(samples[0].source, "stripe");
    assert.equal(samples[0].actor.uid, "stripe");
    assert.equal(samples[0].resource.id, opaqueAuditDocRef("donation", "donation_doc"));
    assert.equal(samples[3].source, "system");
    assert.equal(samples[3].resource.type, "site_bootstrap");
    assert.equal(samples[3].resource.id, "config");
  });

  it("replaces Stripe doc ids with a stable 24-char ref", () => {
    const cases = [
      ["donation", "cs_live_guest"],
      ["donation", "pi_secret"],
      ["donation", "in_secret"],
      ["donation_subscription", "sub_secret"],
      ["donation", "ch_secret"],
    ];
    for (const [resourceType, docId] of cases) {
      const first = observeAuditInput("create", /** @type {import("./schema.js").AuditResourceType} */ (resourceType), docId, "stripe");
      const second = observeAuditInput("update", /** @type {import("./schema.js").AuditResourceType} */ (resourceType), docId, "stripe");
      assert.equal(first.resource.id, second.resource.id);
      assert.equal(first.resource.id, opaqueAuditDocRef(resourceType, docId));
      assert.equal(first.resource.id.length, 24);
      const event = buildAuditEventRecord({
        id: "audit_observe",
        action: first.action,
        actor: first.actor,
        source: first.source,
        resource: first.resource,
        summary: first.summary,
      });
      const payload = buildContentWebhookPayload(event, { deliveryId: "wh_observe" });
      const serialized = `${JSON.stringify(first)}${JSON.stringify(payload)}`;
      for (const prefix of ["cs_", "pi_", "in_", "sub_", "ch_"]) {
        assert.equal(serialized.includes(prefix), false, prefix);
      }
      assert.equal(serialized.includes(docId), false, docId);
    }

    const runId = "donation-sync:11111111-1111-1111-1111-111111111111";
    const summary = observeAuditInput("update", "donation", runId, "stripe");
    assert.equal(summary.resource.id, runId);
  });

  it("drops a thrown audit error", async () => {
    /** @type {string[]} */
    const logs = [];
    await recordObservedAudit(
      observeAuditInput("create", "donation", "donation_doc", "stripe"),
      throwingRecorder(),
      (message) => logs.push(message),
    );
    assert.deepEqual(logs, ["[audit] stripe donation event was not recorded"]);
    assert.equal(logs[0].includes("guest@example.com"), false);
  });
});

describe("stripe webhook audit", () => {
  const guestEvent = {
    id: "evt_guest",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_live_guest",
        status: "complete",
        payment_status: "paid",
        mode: "payment",
        amount_total: 2500,
        currency: "usd",
        created: 1_700_000_000,
        customer: "cus_secret",
        payment_intent: "pi_secret",
        metadata: { frequency: "once", donorComment: "Please pray" },
        customer_details: { email: "guest@example.com", name: "Ann Donor" },
      },
    },
  };

  it("returns the same response when the audit write throws", async () => {
    const quiet = memoryDb();
    const loud = memoryDb();
    const quietResult = await handleStripeWebhookEvent(
      /** @type {import("firebase-admin/firestore").Firestore} */ (quiet.db),
      /** @type {import("stripe").Stripe} */ ({}),
      /** @type {import("stripe").Stripe.Event} */ (guestEvent),
      { recordAudit: async () => {} },
    );
    const loudResult = await handleStripeWebhookEvent(
      /** @type {import("firebase-admin/firestore").Firestore} */ (loud.db),
      /** @type {import("stripe").Stripe} */ ({}),
      /** @type {import("stripe").Stripe.Event} */ (guestEvent),
      { recordAudit: throwingRecorder() },
    );
    assert.deepEqual(loudResult, quietResult);
    assert.deepEqual(loudResult, { handled: true, persisted: true, id: "cs_live_guest" });
    assert.equal(loud.collections.donations.cs_live_guest.amountCents, 2500);
  });

  it("records one donation event and skips duplicates and ignored events", async () => {
    const { db } = memoryDb();
    /** @type {Record<string, unknown>[]} */
    const inputs = [];
    const recordAudit = async (input) => {
      inputs.push(input);
    };
    const result = await handleStripeWebhookEvent(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe} */ ({}),
      /** @type {import("stripe").Stripe.Event} */ (guestEvent),
      { recordAudit },
    );
    assert.equal(result.persisted, true);
    assert.equal(inputs.length, 1);
    assertAuditKeys(/** @type {Record<string, unknown>} */ (inputs[0]));
    assert.equal(/** @type {{ resource: { id: string, type: string } }} */ (inputs[0]).resource.type, "donation");
    assert.equal(
      /** @type {{ resource: { id: string } }} */ (inputs[0]).resource.id,
      opaqueAuditDocRef("donation", "cs_live_guest"),
    );
    const event = buildAuditEventRecord({
      id: "audit_checkout",
      action: /** @type {import("./schema.js").AuditAction} */ (inputs[0].action),
      actor: /** @type {import("./schema.js").AuditActor} */ (inputs[0].actor),
      source: /** @type {import("./schema.js").AuditSource} */ (inputs[0].source),
      resource: /** @type {import("./schema.js").AuditResource} */ (inputs[0].resource),
      summary: String(inputs[0].summary),
    });
    const payloadText = JSON.stringify(buildContentWebhookPayload(event, { deliveryId: "wh_checkout" }));
    for (const secret of ["cs_live_guest", "pi_secret", "cus_secret", "guest@example.com"]) {
      assert.equal(JSON.stringify(inputs[0]).includes(secret), false, secret);
      assert.equal(payloadText.includes(secret), false, secret);
    }

    const duplicate = await handleStripeWebhookEvent(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe} */ ({
        checkout: { sessions: { list: async () => ({ data: [] }) } },
        paymentIntents: { retrieve: async (id) => ({ id, status: "succeeded", metadata: {} }) },
      }),
      /** @type {import("stripe").Stripe.Event} */ ({
        id: "evt_dup",
        type: "charge.succeeded",
        data: {
          object: {
            id: "ch_dup",
            status: "succeeded",
            paid: true,
            amount: 2500,
            currency: "usd",
            created: 1_700_000_000,
            payment_intent: "pi_secret",
            billing_details: { email: "guest@example.com", name: "Ann Donor" },
          },
        },
      }),
      { recordAudit },
    );
    assert.equal(duplicate.persisted, false);
    assert.equal(duplicate.reason, "duplicate");
    assert.equal(inputs.length, 1);

    const ignored = await handleStripeWebhookEvent(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe} */ ({}),
      /** @type {import("stripe").Stripe.Event} */ ({ id: "evt_x", type: "customer.created", data: { object: {} } }),
      { recordAudit },
    );
    assert.deepEqual(ignored, { handled: false });
    assert.equal(inputs.length, 1);
  });
});

describe("bulk sync summaries", () => {
  it("emits one donation summary for a Stripe donation sync", async () => {
    const { db } = memoryDb();
    /** @type {Record<string, unknown>[]} */
    const inputs = [];
    const stripe = {
      checkout: { sessions: { list: async () => ({ data: [], has_more: false }) } },
      charges: { list: async () => ({ data: [], has_more: false }) },
      invoices: { list: async () => ({ data: [], has_more: false }) },
    };
    const summary = await syncDonationsFromStripe(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe} */ (stripe),
      {
        lookbackDays: 1,
        recordAudit: async (input) => {
          inputs.push(input);
        },
      },
    );
    assert.equal(summary.checkouts.created, 0);
    assert.equal(inputs.length, 1);
    const input = /** @type {{ action: string, resource: { id: string, type: string } }} */ (inputs[0]);
    assertAuditKeys(/** @type {Record<string, unknown>} */ (inputs[0]));
    assert.equal(input.action, "update");
    assert.equal(input.resource.type, "donation");
    assert.match(input.resource.id, /^donation-sync:/);

    const again = await syncDonationsFromStripe(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe} */ (stripe),
      { lookbackDays: 1, recordAudit: throwingRecorder() },
    );
    assert.deepEqual(again, summary);
  });

  it("emits one subscription summary instead of one event per subscription", async () => {
    const { db } = memoryDb();
    /** @type {Record<string, unknown>[]} */
    const inputs = [];
    const stripe = {
      customers: { list: async () => ({ data: [] }) },
      subscriptions: {
        list: async () => ({
          data: [],
          has_more: false,
        }),
      },
    };
    const result = await syncDonorSubscriptionsFromStripe(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe} */ (stripe),
      {
        uid: "donor_uid",
        email: "guest@example.com",
        recordAudit: async (input) => {
          inputs.push(input);
        },
      },
    );
    assert.equal(inputs.length, 1);
    const input = /** @type {{ resource: { id: string, type: string } }} */ (inputs[0]);
    assertAuditKeys(/** @type {Record<string, unknown>} */ (inputs[0]));
    assert.equal(input.resource.type, "donation_subscription");
    assert.match(input.resource.id, /^subscription-sync:/);
    assert.equal(JSON.stringify(input).includes("donor_uid"), false);
    const again = await syncDonorSubscriptionsFromStripe(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe} */ (stripe),
      { uid: "donor_uid", email: "guest@example.com", recordAudit: throwingRecorder() },
    );
    assert.deepEqual(
      again.subscriptions.map((row) => row.id),
      result.subscriptions.map((row) => row.id),
    );
    assert.deepEqual(again.stripeCustomerIds, result.stripeCustomerIds);
  });
});

describe("single writes", () => {
  it("keeps the subscription record when audit throws", async () => {
    const { db, collections } = memoryDb();
    /** @type {Record<string, unknown>[]} */
    const inputs = [];
    const subscription = {
      id: "sub_doc",
      status: "active",
      currency: "usd",
      customer: "cus_secret",
      metadata: { donorEmail: "guest@example.com" },
      items: { data: [{ id: "si_1", price: { unit_amount: 2500, recurring: { interval: "month" } } }] },
      cancel_at_period_end: false,
      created: 1_700_000_000,
    };
    const record = await upsertSubscriptionFromStripe(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      /** @type {import("stripe").Stripe.Subscription} */ (subscription),
      {
        donorEmail: "guest@example.com",
        recordAudit: async (input) => {
          inputs.push(input);
          throw new Error("audit down guest@example.com");
        },
      },
    );
    assert.equal(record.amountCents, 2500);
    assert.equal(collections.subscriptions.sub_doc.currency, "usd");
    assert.equal(inputs.length, 1);
    assertAuditKeys(/** @type {Record<string, unknown>} */ (inputs[0]));
    assert.equal(
      /** @type {{ resource: { type: string, id: string } }} */ (inputs[0]).resource.type,
      "donation_subscription",
    );
  });

  it("keeps linked customer ids when the summary audit throws", async () => {
    const { db } = memoryDb();
    const linked = await linkDonorRecordsByEmail(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      "donor_uid",
      "guest@example.com",
      ["cus_secret"],
      throwingRecorder(),
    );
    assert.deepEqual(linked, ["cus_secret"]);
  });

  it("records one donor-link summary", async () => {
    const { db } = memoryDb();
    /** @type {Record<string, unknown>[]} */
    const inputs = [];
    await linkDonorRecordsByEmail(
      /** @type {import("firebase-admin/firestore").Firestore} */ (db),
      "donor_uid",
      "guest@example.com",
      [],
      async (input) => {
        inputs.push(input);
      },
    );
    assert.equal(inputs.length, 1);
    assertAuditKeys(/** @type {Record<string, unknown>} */ (inputs[0]));
    assert.match(/** @type {{ resource: { id: string } }} */ (inputs[0]).resource.id, /^donor-link:/);
    assert.equal(JSON.stringify(inputs[0]).includes("donor_uid"), false);
  });

  it("returns the Stripe subscription when cancel audit throws", async () => {
    const stripeSubscription = {
      id: "sub_doc",
      status: "active",
      cancel_at_period_end: true,
      currency: "usd",
      customer: "cus_secret",
    };
    /** @type {Record<string, unknown>[]} */
    const inputs = [];
    const stripe = {
      subscriptions: {
        update: async () => stripeSubscription,
        cancel: async () => stripeSubscription,
      },
    };
    const updated = await cancelDonorSubscription("sub_doc", {
      atPeriodEnd: true,
      stripeClient: /** @type {import("stripe").Stripe} */ (stripe),
      recordAudit: async (input) => {
        inputs.push(input);
        throw new Error("audit down guest@example.com 2500");
      },
    });
    assert.equal(updated, stripeSubscription);
    assert.equal(inputs.length, 1);
    assertAuditKeys(/** @type {Record<string, unknown>} */ (inputs[0]));
  });

  it("records site bootstrap and donor profile writes with the shared safe keys", () => {
    const site = readFileSync("src/lib/site/bootstrap.server.js", "utf8");
    const donor = readFileSync("src/lib/site/donor-bootstrap.server.js", "utf8");
    assert.match(site, /recordObservedAudit\(\s*observeAuditInput\("create", "site_bootstrap", SITE_CONFIG_ID, "system"\)/);
    assert.match(donor, /observeAuditInput\(action, "donor", uid, "system"\)/);
    const siteAudit = site.slice(site.lastIndexOf("recordObservedAudit"), site.lastIndexOf("recordObservedAudit") + 180);
    assert.equal(siteAudit.includes("email"), false);
    const donorAudit = donor.slice(donor.indexOf("function auditDonorProfile"), donor.indexOf("function auditDonorProfile") + 220);
    assert.equal(donorAudit.includes("email"), false);
  });
});

describe("batch 2 allowlist", () => {
  it("keeps only the client bootstrap path", () => {
    assert.equal(
      UNAUDITED_FIRESTORE_WRITE_ALLOWLIST["src/lib/site/bootstrap.js"],
      "Client-side Firestore first-run site documents. The browser SDK writes these docs; the server path records the audit.",
    );
    for (const file of [
      "src/lib/site/bootstrap.server.js",
      "src/lib/site/donor-bootstrap.server.js",
      "src/lib/donations/stripe-webhook.js",
      "src/lib/donations/stripe-sync.js",
      "src/lib/donations/subscription-sync.js",
      "src/lib/donors/link.js",
      "src/lib/donors/sync-subscriptions.js",
      "src/lib/stripe/subscriptions.js",
    ]) {
      assert.equal(UNAUDITED_FIRESTORE_WRITE_ALLOWLIST[file], undefined, file);
    }
  });
});
