import { SignInForm } from "@/components/auth/SignInForm";

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const queryError = typeof params?.error === "string" ? params.error : null;

  return <SignInForm mode="login" queryError={queryError} />;
}
