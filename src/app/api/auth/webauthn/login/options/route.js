import { NextResponse } from "next/server";

import { loadWebAuthnContext, webAuthnJsonError } from "@/lib/webauthn/http";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { service, siteConfig } = await loadWebAuthnContext();
    const options = await service.createLoginOptions({ request, siteConfig });
    return NextResponse.json(options);
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
