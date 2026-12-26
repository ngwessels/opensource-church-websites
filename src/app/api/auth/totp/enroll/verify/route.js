import { NextResponse } from "next/server";

import { getSignedInUserFromRequest } from "@/lib/webauthn/http";
import { getStepUpController } from "@/lib/webauthn/step-up.server";
import { loadTotpContext, totpJsonError } from "@/lib/totp/http";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { service } = await loadTotpContext();
    const body = await request.json();
    await service.confirmEnrollment({ uid: user.uid, code: body?.code });
    const controller = getStepUpController();
    await controller.syncRequiredFlag(user.uid);
    await controller.recordSession({
      uid: user.uid,
      authTime: user.auth_time,
      method: "totp-enroll",
    });
    const recovery = await controller.ensureRecoveryCodes(user.uid);
    return NextResponse.json({
      enabled: true,
      recoveryCodes: recovery.created ? recovery.codes : null,
    });
  } catch (err) {
    return totpJsonError(err);
  }
}
