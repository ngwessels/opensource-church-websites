"use client";

import { SignInForm } from "@/components/auth/SignInForm";

export function OAuthSignInForm({ queryError = null }) {
  return (
    <div className="space-y-4">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight text-foreground"
          style={{ fontFamily: "var(--font-theme-display), ui-serif, Georgia, serif" }}
        >
          Sign in to authorize
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sign in with your parish admin account to connect an MCP client to your site.
        </p>
      </div>
      <SignInForm
        mode="login"
        redirectTo="/oauth/consent"
        authRedirectMode="immediate"
        hideDefaultHeader
        queryError={queryError}
      />
    </div>
  );
}
