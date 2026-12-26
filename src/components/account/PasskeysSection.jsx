"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import {
  formatWebAuthnClientError,
  getPasskeyRecoveryStatus,
  listPasskeys,
  regeneratePasskeyRecoveryCodes,
  registerPasskey,
  revokePasskey,
} from "@/lib/webauthn/browser";

function algLabel(alg) {
  if (alg === -48) return "ML-DSA-44 (post-quantum)";
  if (alg === -49) return "ML-DSA-65 (post-quantum)";
  if (alg === -7) return "ES256";
  if (alg === -8) return "EdDSA";
  return `Algorithm ${alg}`;
}

export function PasskeysSection() {
  const { user } = useAuth();
  const [credentials, setCredentials] = useState([]);
  const [label, setLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [recoveryCodes, setRecoveryCodes] = useState(null);
  const [recoveryRemaining, setRecoveryRemaining] = useState(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    const token = await user.getIdToken();
    const data = await listPasskeys(token);
    setCredentials(data.credentials ?? []);
    if ((data.credentials ?? []).length > 0) {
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
        if (!cancelled) setError(formatWebAuthnClientError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  async function handleAdd(event) {
    event.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const token = await user.getIdToken();
      const result = await registerPasskey(token, label.trim() || "Passkey");
      setLabel("");
      if (Array.isArray(result.recoveryCodes) && result.recoveryCodes.length > 0) {
        setRecoveryCodes(result.recoveryCodes);
      }
      await refresh();
      setMessage("Passkey or security key added. Email and Google sign-in now require this second factor.");
    } catch (err) {
      setError(formatWebAuthnClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(credentialId) {
    if (!user) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const token = await user.getIdToken();
      await revokePasskey(token, credentialId);
      await refresh();
      setMessage("Passkey or security key removed.");
    } catch (err) {
      setError(formatWebAuthnClientError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Passkeys and security keys</CardTitle>
        <CardDescription>
          Register a synced passkey (Apple, Google, 1Password, and similar) or a hardware security
          key such as a YubiKey. After a key or authenticator app is added, email/password and
          Google sign-in must complete that second factor. Direct passkey sign-in still works on
          its own. Recovery codes are shared with authenticator-app TOTP.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading registered keys…</p>
        ) : credentials.length === 0 ? (
          <p className="text-sm text-muted-foreground">No passkeys or security keys registered yet.</p>
        ) : (
          <ul className="space-y-3">
            {credentials.map((item) => (
              <li
                key={item.credentialId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
              >
                <div>
                  <p className="text-sm font-medium text-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {algLabel(item.alg)}
                    {item.createdAt ? ` · added ${new Date(item.createdAt).toLocaleDateString()}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => handleRevoke(item.credentialId)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAdd} className="max-w-sm space-y-3">
          <div className="space-y-2">
            <Label htmlFor="passkey-label">Nickname</Label>
            <Input
              id="passkey-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="YubiKey 5 NFC"
              maxLength={80}
            />
          </div>
          <Button type="submit" disabled={submitting || !user}>
            {submitting ? "Waiting for device…" : "Add a passkey or security key"}
          </Button>
        </form>

        {credentials.length > 0 && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <p className="text-sm text-foreground">
              Recovery codes remaining: {recoveryRemaining ?? "…"}
            </p>
            <p className="text-xs text-muted-foreground">
              Use a recovery code at sign-in if every registered key or authenticator is
              unavailable. Another admin can also reset this account&apos;s second factors from
              Admin → Users.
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
                  setError(formatWebAuthnClientError(err));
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
              {recoveryCodes.map((code) => (
                <li key={code}>{code}</li>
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
