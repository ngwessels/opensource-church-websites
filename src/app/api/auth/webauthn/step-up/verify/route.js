import { NextResponse } from "next/server";

import {
  getSignedInUserFromRequest,
  loadWebAuthnContext,
  webAuthnJsonError,
} from "@/lib/webauthn/http";
import { getStepUpController } from "@/lib/webauthn/step-up.server";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request, { requireStepUp: false });
    const { service, siteConfig } = await loadWebAuthnContext();
    const body = await request.json();
    await service.verifyStepUp({
      request,
      siteConfig,
      uid: user.uid,
      body,
    });
    await getStepUpController().recordSession({
      uid: user.uid,
      authTime: user.auth_time,
      method: "passkey",
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
