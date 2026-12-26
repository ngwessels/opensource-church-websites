"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { formatWebAuthnClientError } from "@/lib/webauthn/browser";

export function PasskeyStepUpChallenge({ onSuccess, onCancel }) {
  const { user, completePasskeyStepUp, completePasskeyRecovery, logOut } = useAuth();
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [showRecovery, setShowRecovery] = useState(false);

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
          Confirm your passkey or security key
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          This account has a passkey or security key registered. Confirm one of those keys to finish
          signing in. Any registered key works, so a spare YubiKey or synced passkey can unlock the
          account if another key is unavailable.
        </p>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Button type="button" className="h-11 w-full" disabled={submitting} onClick={handlePasskey}>
        {submitting ? "Waiting for device…" : "Use a passkey or security key"}
      </Button>

      {showRecovery ? (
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
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full"
          disabled={submitting}
          onClick={() => setShowRecovery(true)}
        >
          Use a recovery code
        </Button>
      )}

      <Button type="button" variant="ghost" className="h-11 w-full" disabled={submitting} onClick={handleCancel}>
        Cancel and sign out
      </Button>
    </div>
  );
}
