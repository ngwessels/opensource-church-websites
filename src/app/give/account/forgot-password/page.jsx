import { AuthPage } from "@/components/auth/AuthPage";
import { DonorForgotPasswordForm } from "@/components/donations/donor/DonorForgotPasswordForm";

export const metadata = {
  title: "My Giving — Reset password",
};

export default function DonorForgotPasswordPage() {
  return (
    <AuthPage eyebrow="My Giving" footer="Secure access to your giving account.">
      <DonorForgotPasswordForm />
    </AuthPage>
  );
}
