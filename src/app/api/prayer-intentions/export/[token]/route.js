import { NextResponse } from "next/server";

import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { readPrayerIntentionsExportFile } from "@/lib/prayer-intentions/export.server";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Token-authenticated Excel download. The token is the secret; unknown and
 * expired links both return 404.
 */
export async function GET(_request, { params }) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ error: "Firebase Admin is not configured" }, { status: 503 });
    }

    const { token } = await params;
    if (typeof token !== "string" || !token.trim()) {
      return NextResponse.json({ error: "Export link not found." }, { status: 404 });
    }

    const file = await readPrayerIntentionsExportFile(token.trim());
    if (!file) {
      return NextResponse.json({ error: "Export link not found." }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(file.body), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
