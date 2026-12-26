import { NextResponse } from "next/server";

import { getSignedInUserFromRequest } from "@/lib/webauthn/http";
import { loadTotpContext, totpJsonError } from "@/lib/totp/http";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { service, issuer } = await loadTotpContext();
    const enrollment = await service.startEnrollment({
      uid: user.uid,
      email: user.email || user.uid,
      issuer,
    });
    return NextResponse.json(enrollment);
  } catch (err) {
    return totpJsonError(err);
  }
}
