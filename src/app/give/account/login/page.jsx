import { AuthPage } from "@/components/auth/AuthPage";
import { DonorAuthForm } from "@/components/donations/donor/DonorAuthForm";

export const metadata = {
  title: "My Giving — Sign in",
  description: "Sign in to view your donation history and manage recurring gifts.",
};

export default async function DonorLoginPage({ searchParams }) {
  const params = await searchParams;
  const queryError = typeof params?.error === "string" ? params.error : null;

  return (
    <AuthPage eyebrow="My Giving" footer="Secure access to your giving account.">
      <DonorAuthForm mode="login" queryError={queryError} />
    </AuthPage>
  );
}
