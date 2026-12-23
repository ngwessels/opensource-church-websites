import { NextResponse } from "next/server";

import {
  getSignedInUserFromRequest,
  loadWebAuthnContext,
  webAuthnJsonError,
} from "@/lib/webauthn/http";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { service, siteConfig } = await loadWebAuthnContext();
    const options = await service.createRegistrationOptions({
      request,
      siteConfig,
      uid: user.uid,
      email: user.email,
      displayName: user.name,
    });
    return NextResponse.json(options);
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
