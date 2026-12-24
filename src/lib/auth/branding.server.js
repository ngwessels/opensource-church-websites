import "server-only";

import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getSiteConfigServer } from "@/lib/firestore/server";

/**
 * Parish name, tagline, and logo for auth pages. Safe when Firebase is unset.
 * @returns {Promise<{ name: string | null, tagline: string | null, logoUrl: string | null }>}
 */
export async function getAuthBranding() {
  if (!isFirebaseAdminConfigured()) {
    return { name: null, tagline: null, logoUrl: null };
  }

  try {
    const site = await getSiteConfigServer();
    const header = site?.headerConfig || {};
    const logoUrl =
      header.showLogo && typeof header.logoUrl === "string" && header.logoUrl
        ? header.logoUrl
        : null;

    return {
      name: typeof site?.name === "string" && site.name ? site.name : null,
      tagline: typeof site?.tagline === "string" && site.tagline ? site.tagline : null,
      logoUrl,
    };
  } catch {
    return { name: null, tagline: null, logoUrl: null };
  }
}
