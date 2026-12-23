import { NextResponse } from "next/server";

import {
  createCustomTokenForUid,
  loadWebAuthnContext,
  webAuthnJsonError,
} from "@/lib/webauthn/http";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { service, siteConfig } = await loadWebAuthnContext();
    const body = await request.json();
    const result = await service.verifyLogin({ request, siteConfig, body });
    const customToken = await createCustomTokenForUid(result.uid);
    return NextResponse.json({ customToken });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
