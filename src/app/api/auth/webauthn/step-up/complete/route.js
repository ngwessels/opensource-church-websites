import { NextResponse } from "next/server";

import { getSignedInUserFromRequest, webAuthnJsonError } from "@/lib/webauthn/http";
import { getStepUpController } from "@/lib/webauthn/step-up.server";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request, { requireStepUp: false });
    const body = await request.json();
    await getStepUpController().completeLoginGrant({
      uid: user.uid,
      authTime: user.auth_time,
      grantId: body?.stepUpGrant ?? body?.grantId,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
