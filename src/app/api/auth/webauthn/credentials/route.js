import { NextResponse } from "next/server";

import {
  getSignedInUserFromRequest,
  loadWebAuthnContext,
  webAuthnJsonError,
} from "@/lib/webauthn/http";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { service } = await loadWebAuthnContext();
    const credentials = await service.listCredentials(user.uid);
    return NextResponse.json({ credentials });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
