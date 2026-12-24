import { AuthPage } from "@/components/auth/AuthPage";
import { DonorAuthForm } from "@/components/donations/donor/DonorAuthForm";

export const metadata = {
  title: "My Giving — Create account",
  description: "Create an account to track donations and manage recurring gifts.",
};

export default function DonorSignupPage() {
  return (
    <AuthPage eyebrow="My Giving" footer="Secure access to your giving account.">
      <DonorAuthForm mode="signup" />
    </AuthPage>
  );
}
