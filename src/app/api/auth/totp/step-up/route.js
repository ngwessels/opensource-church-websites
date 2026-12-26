import { NextResponse } from "next/server";

import { getSignedInUserFromRequest } from "@/lib/webauthn/http";
import { getStepUpController } from "@/lib/webauthn/step-up.server";
import { loadTotpContext, totpJsonError } from "@/lib/totp/http";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request, { requireStepUp: false });
    const { service } = await loadTotpContext();
    const body = await request.json();
    await service.verifyStepUp({ uid: user.uid, code: body?.code });
    await getStepUpController().recordSession({
      uid: user.uid,
      authTime: user.auth_time,
      method: "totp",
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return totpJsonError(err);
  }
}
