import "server-only";

import { createFirestoreTotpStore } from "@/lib/totp/store.server";

import { createFirestoreWebAuthnStore } from "./store.server.js";
import { createStepUpController } from "./step-up.js";
import { createFirestoreStepUpStore } from "./step-up-store.server.js";

export function getStepUpController() {
  return createStepUpController({
    credentialStore: createFirestoreWebAuthnStore(),
    stepUpStore: createFirestoreStepUpStore(),
    totpStore: createFirestoreTotpStore(),
  });
}

/**
 * Enforce passkey second factor when the user has registered credentials.
 * Syncs `users/{uid}.webauthnRequired` so Firestore and Storage rules can
 * deny a raw Firebase ID token that skipped the ceremony.
 *
 * @param {import("firebase-admin/auth").DecodedIdToken | { uid: string, auth_time?: number }} decoded
 */
export async function assertPasskeyStepUp(decoded) {
  const controller = getStepUpController();
  return controller.assertSatisfied(decoded.uid, decoded.auth_time);
}

/**
 * @param {import("firebase-admin/auth").DecodedIdToken | { uid: string, auth_time?: number }} decoded
 */
export async function getPasskeyStepUpStatus(decoded) {
  const controller = getStepUpController();
  return controller.getStatus(decoded.uid, decoded.auth_time);
}

/**
 * @param {string} uid
 */
export async function syncPasskeyRequiredFlag(uid) {
  const controller = getStepUpController();
  return controller.syncRequiredFlag(uid);
}
