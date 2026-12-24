import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { getAuthBranding } from "@/lib/auth/branding.server";

/**
 * Server wrapper that loads parish branding for auth screens.
 *
 * @param {object} props
 * @param {string} [props.eyebrow]
 * @param {string} [props.footer]
 * @param {import("react").ReactNode} props.children
 */
export async function AuthPage({ eyebrow, footer, children }) {
  const branding = await getAuthBranding();
  return (
    <AuthPageShell branding={branding} eyebrow={eyebrow} footer={footer}>
      {children}
    </AuthPageShell>
  );
}
