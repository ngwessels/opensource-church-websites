import { NextResponse } from "next/server";

import { getSignedInUserFromRequest, webAuthnJsonError } from "@/lib/webauthn/http";
import { getPasskeyStepUpStatus } from "@/lib/webauthn/step-up.server";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const user = await getSignedInUserFromRequest(request, { requireStepUp: false });
    const status = await getPasskeyStepUpStatus(user);
    return NextResponse.json(status);
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
