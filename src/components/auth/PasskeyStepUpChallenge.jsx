"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { formatTotpClientError } from "@/lib/totp/browser";
import { formatWebAuthnClientError } from "@/lib/webauthn/browser";

export function PasskeyStepUpChallenge({ onSuccess, onCancel }) {
  const {
    user,
    completePasskeyStepUp,
    completePasskeyRecovery,
    completeTotpStepUp,
    secondFactorMethods,
    logOut,
  } = useAuth();
  const hasPasskey = secondFactorMethods?.passkey === true;
  const hasTotp = secondFactorMethods?.totp === true;
  const defaultMethod = hasPasskey ? "passkey" : hasTotp ? "totp" : "recovery";
  const [method, setMethod] = useState(defaultMethod);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [totpCode, setTotpCode] = useState("");

  const title = useMemo(() => {
    if (hasPasskey && hasTotp) return "Confirm your second factor";
    if (hasTotp) return "Enter your authenticator code";
    return "Confirm your passkey or security key";
  }, [hasPasskey, hasTotp]);

  async function handlePasskey() {
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      await completePasskeyStepUp();
      onSuccess?.();
    } catch (err) {
      setError(formatWebAuthnClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTotp(event) {
    event.preventDefault();
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      await completeTotpStepUp(totpCode);
      onSuccess?.();
    } catch (err) {
      setError(formatTotpClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecovery(event) {
    event.preventDefault();
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      await completePasskeyRecovery(recoveryCode);
      onSuccess?.();
    } catch (err) {
      setError(formatWebAuthnClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    await logOut();
    onCancel?.();
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight text-foreground"
          style={{ fontFamily: "var(--font-theme-display), ui-serif, Georgia, serif" }}
        >
          {title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          This account requires a second factor after email or Google sign-in. Use a registered
          passkey or security key, an authenticator app code, or a one-time recovery code.
        </p>
      </div>

      {(hasPasskey && hasTotp) || hasTotp || hasPasskey ? (
        <div className="flex flex-wrap gap-2">
          {hasPasskey && (
            <Button
              type="button"
              variant={method === "passkey" ? "default" : "outline"}
              size="sm"
              onClick={() => setMethod("passkey")}
            >
              Passkey or security key
            </Button>
          )}
          {hasTotp && (
            <Button
              type="button"
              variant={method === "totp" ? "default" : "outline"}
              size="sm"
              onClick={() => setMethod("totp")}
            >
              Authenticator code
            </Button>
          )}
          <Button
            type="button"
            variant={method === "recovery" ? "default" : "outline"}
            size="sm"
            onClick={() => setMethod("recovery")}
          >
            Recovery code
          </Button>
        </div>
      ) : null}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {method === "passkey" && hasPasskey && (
        <Button type="button" className="h-11 w-full" disabled={submitting} onClick={handlePasskey}>
          {submitting ? "Waiting for device…" : "Use a passkey or security key"}
        </Button>
      )}

      {method === "totp" && hasTotp && (
        <form onSubmit={handleTotp} className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="totp-step-up-code">Authenticator code</Label>
            <Input
              id="totp-step-up-code"
              name="totp-step-up-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={totpCode}
              onChange={(event) => setTotpCode(event.target.value)}
              placeholder="123456"
              maxLength={8}
              className="h-11 px-3 text-base md:text-sm"
            />
          </div>
          <Button type="submit" className="h-11 w-full" disabled={submitting}>
            {submitting ? "Checking…" : "Verify authenticator code"}
          </Button>
        </form>
      )}

      {method === "recovery" && (
        <form onSubmit={handleRecovery} className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="passkey-recovery-code">Recovery code</Label>
            <Input
              id="passkey-recovery-code"
              name="passkey-recovery-code"
              autoComplete="one-time-code"
              value={recoveryCode}
              onChange={(event) => setRecoveryCode(event.target.value)}
              placeholder="XXXXX-XXXXX"
              className="h-11 px-3 text-base md:text-sm"
            />
          </div>
          <Button type="submit" variant="outline" className="h-11 w-full" disabled={submitting}>
            Use recovery code
          </Button>
        </form>
      )}

      <Button type="button" variant="ghost" className="h-11 w-full" disabled={submitting} onClick={handleCancel}>
        Cancel and sign out
      </Button>
    </div>
  );
}
