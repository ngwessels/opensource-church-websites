import { AuthPage } from "@/components/auth/AuthPage";
import { OAuthSignInForm } from "@/components/oauth/OAuthSignInForm";

export default async function OAuthLoginPage({ searchParams }) {
  const params = await searchParams;
  const queryError = typeof params?.error === "string" ? params.error : null;

  return (
    <AuthPage eyebrow="MCP access" footer="Secure access to authorize parish tools.">
      <OAuthSignInForm queryError={queryError} />
    </AuthPage>
  );
}
