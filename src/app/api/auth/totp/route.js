import { NextResponse } from "next/server";

import { getSignedInUserFromRequest } from "@/lib/webauthn/http";
import { getStepUpController } from "@/lib/webauthn/step-up.server";
import { loadTotpContext, totpJsonError } from "@/lib/totp/http";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { service } = await loadTotpContext();
    const status = await service.getPublicStatus(user.uid);
    return NextResponse.json(status);
  } catch (err) {
    return totpJsonError(err);
  }
}

export async function DELETE(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { service } = await loadTotpContext();
    const result = await service.disable(user.uid);
    await getStepUpController().clearIfNoFactorsRemain(user.uid);
    return NextResponse.json(result);
  } catch (err) {
    return totpJsonError(err);
  }
}
