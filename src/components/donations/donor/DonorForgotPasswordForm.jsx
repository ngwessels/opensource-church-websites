"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { readAuthFormValues } from "@/lib/auth/form-fields";

export function DonorForgotPasswordForm() {
  const { configured, sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const values = readAuthFormValues(event.currentTarget, { email });
    setEmail(values.email);

    try {
      await sendPasswordReset(values.email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send reset email.");
    } finally {
      setSubmitting(false);
    }
  }

  if (configured === false) {
    return (
      <p className="text-sm text-muted-foreground">
        Firebase is not configured on this site.
      </p>
    );
  }

  if (sent) {
    return (
      <div className="space-y-4">
        <h1
          className="text-2xl font-semibold tracking-tight text-foreground"
          style={{ fontFamily: "var(--font-theme-display), ui-serif, Georgia, serif" }}
        >
          Check your email
        </h1>
        <p className="text-sm leading-6 text-muted-foreground">
          If an account exists for {email}, you will receive a password reset link shortly.
        </p>
        <Link href="/give/account/login" className="text-sm font-medium hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight text-foreground"
          style={{ fontFamily: "var(--font-theme-display), ui-serif, Georgia, serif" }}
        >
          Reset password
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Enter your email and we will send a password reset link.
        </p>
      </div>

      <form
        id="donor-reset-password"
        name="donor-reset-password"
        method="post"
        action="#"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 px-3 text-base md:text-sm"
          />
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}

        <Button type="submit" disabled={submitting} className="h-11 w-full">
          {submitting ? "Sending…" : "Send reset link"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/give/account/login" className="hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
