import { NextResponse } from "next/server";

import { getSiteConfigServer } from "@/lib/firestore/server";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";

import { createTotpService } from "./service.js";
import { createFirestoreTotpStore } from "./store.server.js";

export function totpJsonError(err) {
  const message = err instanceof Error ? err.message : "totp_failed";
  const status =
    typeof err?.status === "number"
      ? err.status
      : message.includes("authorization") || message === "Unauthenticated"
        ? 401
        : 400;
  return NextResponse.json({ error: message }, { status });
}

export async function loadTotpContext() {
  if (!isFirebaseAdminConfigured()) {
    throw Object.assign(new Error("admin_not_configured"), { status: 503 });
  }
  const siteConfig = await getSiteConfigServer();
  const issuer =
    (typeof siteConfig?.name === "string" && siteConfig.name.trim()) || "Parish website";
  const service = createTotpService({ store: createFirestoreTotpStore() });
  return { service, issuer, siteConfig };
}
