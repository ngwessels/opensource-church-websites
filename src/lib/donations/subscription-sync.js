import { observeAuditInput, recordObservedAudit } from "../audit/public-events.js";
import { COLLECTIONS } from "../firestore/paths.js";
import { stripUndefined } from "../firestore/serialize.js";
import { normalizeDonorEmail } from "../donors/email.js";

/**
 * @param {string | undefined} interval
 * @returns {'weekly' | 'monthly'}
 */
export function donationFrequencyFromStripeInterval(interval) {
  if (interval === "week") return "weekly";
  return "monthly";
}

/**
 * Stripe API 2025-03-31+ moved period dates from Subscription to SubscriptionItem.
 * @param {import("stripe").Stripe.Subscription} subscription
 * @returns {string | undefined}
 */
export function subscriptionCurrentPeriodEndIso(subscription) {
  const item = subscription.items?.data?.[0];
  const legacySeconds = /** @type {{ current_period_end?: number }} */ (subscription)
    .current_period_end;
  const itemSeconds = item?.current_period_end;
  const seconds = typeof itemSeconds === "number" ? itemSeconds : legacySeconds;
  if (typeof seconds !== "number" || seconds <= 0) return undefined;
  return new Date(seconds * 1000).toISOString();
}

/**
 * @param {import("stripe").Stripe.Subscription} subscription
 * @param {{ donorUid?: string, donorEmail?: string }} [options]
 */
export function buildSubscriptionRecord(subscription, options = {}) {
  const item = subscription.items?.data?.[0];
  const price = item?.price;
  const metadata = subscription.metadata ?? {};
  const customerId =
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
  const stripeProductId =
    typeof price?.product === "string" ? price.product : price?.product?.id;
  const donorEmail =
    options.donorEmail ?? normalizeDonorEmail(metadata.donorEmail) ?? undefined;
  const currentPeriodEnd = subscriptionCurrentPeriodEndIso(subscription);

  const now = new Date().toISOString();

  return stripUndefined({
    stripeSubscriptionId: subscription.id,
    ...(customerId ? { stripeCustomerId: customerId } : {}),
    status: subscription.status,
    amountCents: price?.unit_amount ?? 0,
    currency: subscription.currency ?? "usd",
    frequency:
      metadata.frequency === "weekly" || metadata.frequency === "monthly"
        ? metadata.frequency
        : donationFrequencyFromStripeInterval(price?.recurring?.interval),
    ...(metadata.fundId ? { fundId: metadata.fundId } : {}),
    ...(metadata.fundLabel ? { fundLabel: metadata.fundLabel } : {}),
    ...(stripeProductId ? { stripeProductId } : {}),
    ...(item?.id ? { stripeSubscriptionItemId: item.id } : {}),
    ...(currentPeriodEnd ? { currentPeriodEnd } : {}),
    cancelAtPeriodEnd: subscription.cancel_at_period_end ?? false,
    ...(options.donorUid ? { donorUid: options.donorUid } : {}),
    ...(donorEmail ? { donorEmail } : {}),
    updatedAt: now,
    createdAt: subscription.created
      ? new Date(subscription.created * 1000).toISOString()
      : now,
  });
}

/**
 * @param {import("firebase-admin/firestore").Firestore} db
 * @param {import("stripe").Stripe.Subscription} subscription
 * @param {{ donorUid?: string, donorEmail?: string, recordAudit?: false | ((input: ReturnType<typeof observeAuditInput>) => Promise<unknown>) }} [options]
 *   `recordAudit: false` skips the per-document event. Bulk syncs set this and emit one summary.
 */
export async function upsertSubscriptionFromStripe(db, subscription, options = {}) {
  const record = buildSubscriptionRecord(subscription, options);
  await db
    .collection(COLLECTIONS.subscriptions)
    .doc(subscription.id)
    .set(record, { merge: true });
  if (options.recordAudit !== false) {
    await recordObservedAudit(
      observeAuditInput("update", "donation_subscription", subscription.id, "stripe"),
      options.recordAudit,
    );
  }
  return record;
}

/**
 * @param {import("firebase-admin/firestore").Firestore} db
 * @param {string | undefined} email
 * @returns {Promise<string | undefined>}
 */
export async function resolveDonorUidByEmail(db, email) {
  const normalized = normalizeDonorEmail(email);
  if (!normalized) return undefined;

  const snap = await db
    .collection(COLLECTIONS.users)
    .where("email", "==", normalized)
    .limit(1)
    .get();

  if (snap.empty) {
    const rawSnap = await db
      .collection(COLLECTIONS.users)
      .where("email", "==", email?.trim())
      .limit(1)
      .get();
    if (rawSnap.empty) return undefined;
    const role = rawSnap.docs[0].data()?.role;
    if (role === "donor" || role === "admin" || role === "finance") {
      return rawSnap.docs[0].id;
    }
    return undefined;
  }

  const role = snap.docs[0].data()?.role;
  if (role === "donor" || role === "admin" || role === "finance") {
    return snap.docs[0].id;
  }

  return undefined;
}
