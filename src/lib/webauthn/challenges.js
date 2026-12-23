import { randomBytes } from "node:crypto";

import { toBase64Url } from "./encoding.js";

export const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/**
 * @param {object} store
 * @param {object} input
 * @param {string} input.type
 * @param {string} input.rpId
 * @param {string} input.origin
 * @param {string | null} [input.uid]
 * @param {() => number} [input.now]
 */
export async function issueChallenge(store, input) {
  const now = input.now ?? Date.now;
  const challenge = toBase64Url(randomBytes(32));
  const createdAtMs = now();
  const record = {
    id: challenge,
    challenge,
    type: input.type,
    rpId: input.rpId,
    origin: input.origin,
    uid: input.uid ?? null,
    createdAt: new Date(createdAtMs).toISOString(),
    expiresAt: new Date(createdAtMs + CHALLENGE_TTL_MS).toISOString(),
  };
  await store.saveChallenge(record);
  return record;
}

/**
 * Consume a challenge exactly once. Replay and expiry fail closed.
 *
 * @param {object} store
 * @param {object} input
 * @param {string} input.challenge
 * @param {string} input.type
 * @param {string} input.rpId
 * @param {string} input.origin
 * @param {string | null} [input.uid]
 * @param {() => number} [input.now]
 */
export async function consumeChallenge(store, input) {
  const now = input.now ?? Date.now;
  const record = await store.consumeChallenge(input.challenge, now());
  if (!record) throw Object.assign(new Error("challenge_invalid"), { status: 400 });
  if (record.type !== input.type) throw Object.assign(new Error("challenge_type_mismatch"), { status: 400 });
  if (record.rpId !== input.rpId || record.origin !== input.origin) {
    throw Object.assign(new Error("challenge_rp_mismatch"), { status: 400 });
  }
  if (input.uid && record.uid && record.uid !== input.uid) {
    throw Object.assign(new Error("challenge_user_mismatch"), { status: 403 });
  }
  return record;
}
