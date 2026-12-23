"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import {
  formatWebAuthnClientError,
  listPasskeys,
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

  const refresh = useCallback(async () => {
    if (!user) return;
    const token = await user.getIdToken();
    const data = await listPasskeys(token);
    setCredentials(data.credentials ?? []);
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
      await registerPasskey(token, label.trim() || "Passkey");
      setLabel("");
      await refresh();
      setMessage("Passkey or security key added.");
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
          Optional sign-in with a synced passkey (Apple, Google, 1Password, and similar) or a
          hardware security key such as a YubiKey. Email and Google sign-in stay available.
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

        {message && <p className="text-sm text-green-700">{message}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
