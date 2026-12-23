import { NextResponse } from "next/server";

import {
  getSignedInUserFromRequest,
  loadWebAuthnContext,
  webAuthnJsonError,
} from "@/lib/webauthn/http";

export const runtime = "nodejs";

export async function DELETE(request, { params }) {
  try {
    const user = await getSignedInUserFromRequest(request);
    const { id } = await params;
    const { service } = await loadWebAuthnContext();
    const result = await service.revokeCredential(user.uid, decodeURIComponent(id));
    return NextResponse.json(result);
  } catch (err) {
    return webAuthnJsonError(err);
  }
}
