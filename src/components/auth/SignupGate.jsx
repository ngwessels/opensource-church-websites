"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { SignInForm } from "@/components/auth/SignInForm";

export function SignupGate() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/site-status")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.initialized) {
          router.replace("/login?error=signup_closed");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [router]);

  return <SignInForm mode="signup" />;
}
