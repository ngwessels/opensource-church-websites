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
    const user = await getSignedInUserFromRequest(request);
    const { service, siteConfig } = await loadWebAuthnContext();
    const body = await request.json();
    const credential = await service.verifyRegistration({
      request,
      siteConfig,
      uid: user.uid,
      body,
    });
    const controller = getStepUpController();
    await controller.syncRequiredFlag(user.uid);
    await controller.recordSession({
      uid: user.uid,
      authTime: user.auth_time,
      method: "passkey-register",
    });
    const recovery = await controller.ensureRecoveryCodes(user.uid);
    return NextResponse.json({
      credential,
      recoveryCodes: recovery.created ? recovery.codes : null,
    });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
