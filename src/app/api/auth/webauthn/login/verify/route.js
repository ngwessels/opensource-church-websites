import { NextResponse } from "next/server";

import {
  createCustomTokenForUid,
  loadWebAuthnContext,
  webAuthnJsonError,
} from "@/lib/webauthn/http";
import { getStepUpController } from "@/lib/webauthn/step-up.server";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { service, siteConfig } = await loadWebAuthnContext();
    const body = await request.json();
    const result = await service.verifyLogin({ request, siteConfig, body });
    const customToken = await createCustomTokenForUid(result.uid);
    const grant = await getStepUpController().issueLoginGrant(result.uid);
    return NextResponse.json({ customToken, stepUpGrant: grant.grantId });
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
