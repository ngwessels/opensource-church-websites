import { NextResponse } from "next/server";
import { getAuth } from "firebase-admin/auth";

import { verifyFirebaseIdToken } from "@/lib/firebase/admin-auth";
import { getFirebaseAdminApp, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getSiteConfigServer } from "@/lib/firestore/server";

import { createWebAuthnService } from "./service.js";
import { createFirestoreWebAuthnStore } from "./store.server.js";

export function webAuthnJsonError(err) {
  const message = err instanceof Error ? err.message : "webauthn_failed";
  const status =
    typeof err?.status === "number"
      ? err.status
      : message.includes("authorization") || message === "Unauthenticated"
        ? 401
        : 400;
  return NextResponse.json({ error: message }, { status });
}

export async function getSignedInUserFromRequest(request) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw Object.assign(new Error("Unauthenticated"), { status: 401 });
  }
  try {
    return await verifyFirebaseIdToken(authHeader.slice(7));
  } catch {
    throw Object.assign(new Error("Unauthenticated"), { status: 401 });
  }
}

export async function loadWebAuthnContext() {
  if (!isFirebaseAdminConfigured()) {
    throw Object.assign(new Error("admin_not_configured"), { status: 503 });
  }
  const siteConfig = await getSiteConfigServer();
  const service = createWebAuthnService({ store: createFirestoreWebAuthnStore() });
  return { siteConfig, service };
}

export async function createCustomTokenForUid(uid) {
  const app = getFirebaseAdminApp();
  if (!app) throw Object.assign(new Error("admin_not_configured"), { status: 503 });
  return getAuth(app).createCustomToken(uid);
}
