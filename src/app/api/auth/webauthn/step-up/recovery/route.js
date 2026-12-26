import { NextResponse } from "next/server";

import { getSignedInUserFromRequest, webAuthnJsonError } from "@/lib/webauthn/http";
import { getStepUpController } from "@/lib/webauthn/step-up.server";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const status = await getStepUpController().recoveryStatus(user.uid);
    return NextResponse.json(status);
  } catch (err) {
    return webAuthnJsonError(err);
  }
}

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request, { requireStepUp: false });
    const body = await request.json().catch(() => ({}));
    const controller = getStepUpController();

    if (body?.action === "regenerate") {
      await getSignedInUserFromRequest(request);
      const result = await controller.replaceRecoveryCodes(user.uid);
      return NextResponse.json(result);
    }

    const result = await controller.consumeRecoveryCode({
      uid: user.uid,
      authTime: user.auth_time,
      code: body?.code,
    });
    return NextResponse.json({ ok: true, remaining: result.remaining });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
