"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import {
  confirmTotpEnrollment,
  disableTotp,
  formatTotpClientError,
  getTotpStatus,
  startTotpEnrollment,
} from "@/lib/totp/browser";
import {
  getPasskeyRecoveryStatus,
  regeneratePasskeyRecoveryCodes,
} from "@/lib/webauthn/browser";

export function TotpSection() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [enrollment, setEnrollment] = useState(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState(null);
  const [recoveryRemaining, setRecoveryRemaining] = useState(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    const token = await user.getIdToken();
    const status = await getTotpStatus(token);
    setEnabled(status.enabled === true);
    if (status.enabled === true) {
      const recovery = await getPasskeyRecoveryStatus(token);
      setRecoveryRemaining(recovery.remaining ?? 0);
    } else {
      setRecoveryRemaining(null);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        await refresh();
      } catch (err) {
        if (!cancelled) setError(formatTotpClientError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  async function handleStart() {
    if (!user) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const token = await user.getIdToken();
      const started = await startTotpEnrollment(token);
      setEnrollment(started);
      setCode("");
    } catch (err) {
      setError(formatTotpClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirm(event) {
    event.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const token = await user.getIdToken();
      const result = await confirmTotpEnrollment(token, code);
      setEnrollment(null);
      setCode("");
      if (Array.isArray(result.recoveryCodes) && result.recoveryCodes.length > 0) {
        setRecoveryCodes(result.recoveryCodes);
      }
      await refresh();
      setMessage("Authenticator app enabled. Email and Google sign-in now require a second factor.");
    } catch (err) {
      setError(formatTotpClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDisable() {
    if (!user) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const token = await user.getIdToken();
      await disableTotp(token);
      setEnrollment(null);
      await refresh();
      setMessage("Authenticator app removed.");
    } catch (err) {
      setError(formatTotpClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Authenticator app</CardTitle>
        <CardDescription>
          Use a TOTP app such as 1Password, Google Authenticator, or Authy. After it is enabled,
          email/password and Google sign-in ask for a 6-digit code. This shares recovery codes with
          passkeys and security keys.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading authenticator status…</p>
        ) : enabled ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
            <p className="text-sm text-foreground">Authenticator app is enabled.</p>
            <Button type="button" variant="outline" disabled={submitting} onClick={handleDisable}>
              Remove authenticator
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No authenticator app is set up yet.</p>
        )}

        {!enabled && !enrollment && (
          <Button type="button" disabled={submitting || !user} onClick={handleStart}>
            {submitting ? "Preparing…" : "Set up an authenticator app"}
          </Button>
        )}

        {enrollment && (
          <div className="space-y-4">
            {enrollment.qrDataUrl && (
              // Data URL from the enrollment API; next/image is unnecessary here.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={enrollment.qrDataUrl}
                alt="Authenticator QR code"
                className="h-48 w-48 rounded-lg border border-border bg-white p-2"
              />
            )}
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Manual setup key</p>
              <p className="break-all font-mono text-sm text-foreground">{enrollment.secret}</p>
              <p className="break-all text-xs text-muted-foreground">{enrollment.otpauthUrl}</p>
            </div>
            <form onSubmit={handleConfirm} className="max-w-sm space-y-3">
              <div className="space-y-2">
                <Label htmlFor="totp-enroll-code">Enter the current 6-digit code</Label>
                <Input
                  id="totp-enroll-code"
                  name="totp-enroll-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="123456"
                  maxLength={8}
                />
              </div>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Verifying…" : "Verify and enable"}
              </Button>
            </form>
          </div>
        )}

        {enabled && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <p className="text-sm text-foreground">
              Recovery codes remaining: {recoveryRemaining ?? "…"}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={submitting || !user}
              onClick={async () => {
                if (!user) return;
                setSubmitting(true);
                setError(null);
                try {
                  const token = await user.getIdToken();
                  const result = await regeneratePasskeyRecoveryCodes(token);
                  setRecoveryCodes(result.codes ?? []);
                  setRecoveryRemaining(result.remaining ?? result.codes?.length ?? 0);
                  setMessage("New recovery codes generated. Store them somewhere safe.");
                } catch (err) {
                  setError(formatTotpClientError(err));
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              Generate new recovery codes
            </Button>
          </div>
        )}

        {recoveryCodes?.length > 0 && (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-medium text-amber-950">
              Save these recovery codes now. They are shown only once.
            </p>
            <ul className="grid gap-1 font-mono text-sm text-amber-950">
              {recoveryCodes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {message && <p className="text-sm text-green-700">{message}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
