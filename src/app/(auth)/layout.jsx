import { AuthPage } from "@/components/auth/AuthPage";

export default function AuthLayout({ children }) {
  return <AuthPage eyebrow="Website builder">{children}</AuthPage>;
}
