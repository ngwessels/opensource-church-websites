import { NextResponse } from "next/server";

import {
  getSignedInUserFromRequest,
  loadWebAuthnContext,
  webAuthnJsonError,
} from "@/lib/webauthn/http";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { service, siteConfig } = await loadWebAuthnContext();
    const body = await request.json();
    const credential = await service.verifyRegistration({
      request,
      siteConfig,
      uid: user.uid,
      body,
    });
    return NextResponse.json({ credential });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
