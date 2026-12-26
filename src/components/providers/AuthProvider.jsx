"use client";

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from "firebase/auth";
import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";

import { isFirebaseConfigured } from "@/lib/firebase/config";
import { ensureUserProfileClientFallback } from "@/lib/site/bootstrap";

export const AuthContext = createContext(null);

async function ensureProfileViaApi(user, mode) {
  const token = await user.getIdToken();
  const endpoint =
    mode === "donor" ? "/api/auth/ensure-donor-profile" : "/api/auth/ensure-profile";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 403) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(
      data.message ||
        (mode === "donor"
          ? "Unable to create a donor account with this email."
          : "This site is closed to new signups. Contact your administrator."),
    );
    err.code = data.error || (mode === "donor" ? "donor_signup_blocked" : "site_initialized");
    throw err;
  }

  if (res.status === 503) {
    return { fallback: true };
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Profile bootstrap failed");
  }

  return res.json();
}

export function AuthProvider({ children }) {
  const pathname = usePathname();
  const profileBootstrapMode = pathname?.startsWith("/give/account") ? "donor" : "staff";
  const [user, setUser] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [passkeyStepUpRequired, setPasskeyStepUpRequired] = useState(false);
  const [passkeyStepUpPending, setPasskeyStepUpPending] = useState(false);
  const [secondFactorMethods, setSecondFactorMethods] = useState({ passkey: false, totp: false });
  // null until client mount — avoids SSR/client env mismatch hydration errors
  const [configured, setConfigured] = useState(null);

  const refreshPasskeyStepUp = useCallback(async (nextUser) => {
    if (!nextUser) {
      setPasskeyStepUpRequired(false);
      setPasskeyStepUpPending(false);
      setSecondFactorMethods({ passkey: false, totp: false });
      return { required: false, satisfied: true };
    }
    setPasskeyStepUpPending(true);
    try {
      const token = await nextUser.getIdToken();
      const { getPasskeyStepUpStatus } = await import("@/lib/webauthn/browser");
      const status = await getPasskeyStepUpStatus(token);
      const required = status?.required === true && status?.satisfied !== true;
      setPasskeyStepUpRequired(required);
      setSecondFactorMethods({
        passkey: status?.methods?.passkey === true || status?.credentialCount > 0,
        totp: status?.methods?.totp === true || status?.totpEnabled === true,
      });
      return status;
    } catch (err) {
      console.warn("[auth] passkey step-up status failed", err);
      setPasskeyStepUpRequired(true);
      setSecondFactorMethods({ passkey: true, totp: true });
      return { required: true, satisfied: false };
    } finally {
      setPasskeyStepUpPending(false);
    }
  }, []);

  useEffect(() => {
    setConfigured(isFirebaseConfigured());
  }, []);

  useEffect(() => {
    if (configured === null) return;

    if (!configured) {
      setLoading(false);
      return;
    }

    let unsubscribe = () => {};

    async function initAuth() {
      const { getFirebaseAuth } = await import("@/lib/firebase/auth");
      const { getFirebaseFirestore } = await import("@/lib/firebase/firestore");
      const auth = getFirebaseAuth();

      unsubscribe = onAuthStateChanged(auth, (nextUser) => {
        setAuthError(null);
        if (nextUser) {
          setUser(nextUser);
          setPasskeyStepUpPending(true);
          setLoading(false);
          void refreshPasskeyStepUp(nextUser);

          void (async () => {
            try {
              const result = await ensureProfileViaApi(nextUser, profileBootstrapMode);
              if (result?.fallback) {
                console.warn("[auth] Admin SDK unavailable — using client fallback for profile bootstrap");
                const db = getFirebaseFirestore();
                const { doc, getDoc } = await import("firebase/firestore");
                const { COLLECTIONS } = await import("@/lib/firestore/paths");
                await ensureUserProfileClientFallback(db, nextUser);
                const snap = await getDoc(doc(db, COLLECTIONS.users, nextUser.uid));
                setUserRole(snap.exists() ? snap.data()?.role ?? null : null);
              } else if (result?.role) {
                setUserRole(result.role);
                try {
                  await nextUser.getIdToken(true);
                } catch {
                  // Storage rules fall back to Firestore role lookup.
                }
              }
            } catch (err) {
              console.error("[auth] profile bootstrap failed", err);
              if (err?.code === "site_initialized" || err?.message?.includes("closed to new signups")) {
                setAuthError(err.message);
                await signOut(auth);
                setUser(null);
                setUserRole(null);
              } else if (
                profileBootstrapMode === "donor" &&
                (err?.code === "staff_account_exists" || err?.code === "donor_signup_blocked")
              ) {
                setAuthError(err.message);
                await signOut(auth);
                setUser(null);
                setUserRole(null);
              }
            }
          })();
        } else {
          setUserRole(null);
          setUser(null);
          setPasskeyStepUpRequired(false);
          setPasskeyStepUpPending(false);
          setSecondFactorMethods({ passkey: false, totp: false });
          setLoading(false);
        }
      });
    }

    initAuth().catch(() => setLoading(false));
    return () => unsubscribe();
  }, [configured, profileBootstrapMode, refreshPasskeyStepUp]);

  const signInWithEmail = useCallback(async (email, password) => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    const credential = await signInWithEmailAndPassword(auth, email, password);
    setUser(credential.user);
    setLoading(false);
    await refreshPasskeyStepUp(credential.user);
  }, [refreshPasskeyStepUp]);

  const signUpWithEmail = useCallback(async (email, password, displayName) => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName) {
      await updateProfile(credential.user, { displayName });
    }
    setUser(credential.user);
    setLoading(false);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    const credential = await signInWithPopup(auth, new GoogleAuthProvider());
    setUser(credential.user);
    setLoading(false);
    await refreshPasskeyStepUp(credential.user);
  }, [refreshPasskeyStepUp]);

  const signInWithPasskey = useCallback(async () => {
    const { signInWithPasskey: runPasskeyCeremony, completePasskeyLoginGrant } = await import(
      "@/lib/webauthn/browser"
    );
    const { customToken, stepUpGrant } = await runPasskeyCeremony();
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    const credential = await signInWithCustomToken(auth, customToken);
    const idToken = await credential.user.getIdToken();
    await completePasskeyLoginGrant(idToken, stepUpGrant);
    setUser(credential.user);
    setPasskeyStepUpRequired(false);
    setPasskeyStepUpPending(false);
    setLoading(false);
  }, []);

  const logOut = useCallback(async () => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    setAuthError(null);
    setUserRole(null);
    setPasskeyStepUpRequired(false);
    setPasskeyStepUpPending(false);
    setSecondFactorMethods({ passkey: false, totp: false });
    await signOut(getFirebaseAuth());
  }, []);

  const completePasskeyStepUp = useCallback(async () => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    if (!auth.currentUser) throw new Error("Not signed in.");
    const token = await auth.currentUser.getIdToken();
    const { completePasskeyStepUp: runStepUp } = await import("@/lib/webauthn/browser");
    await runStepUp(token);
    setPasskeyStepUpRequired(false);
  }, []);

  const completePasskeyRecovery = useCallback(async (code) => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    if (!auth.currentUser) throw new Error("Not signed in.");
    const token = await auth.currentUser.getIdToken();
    const { completePasskeyRecovery: runRecovery } = await import("@/lib/webauthn/browser");
    await runRecovery(token, code);
    setPasskeyStepUpRequired(false);
  }, []);

  const completeTotpStepUp = useCallback(async (code) => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    if (!auth.currentUser) throw new Error("Not signed in.");
    const token = await auth.currentUser.getIdToken();
    const { completeTotpStepUp: runTotp } = await import("@/lib/totp/browser");
    await runTotp(token, code);
    setPasskeyStepUpRequired(false);
  }, []);

  const sendPasswordReset = useCallback(async (email) => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    await sendPasswordResetEmail(getFirebaseAuth(), email);
  }, []);

  const updateUserPassword = useCallback(async (newPassword) => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    if (!auth.currentUser) throw new Error("Not signed in.");
    await updatePassword(auth.currentUser, newPassword);
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    if (!auth.currentUser) throw new Error("Not signed in.");
    await sendEmailVerification(auth.currentUser);
  }, []);

  const updateDisplayName = useCallback(async (displayName) => {
    const { getFirebaseAuth } = await import("@/lib/firebase/auth");
    const auth = getFirebaseAuth();
    if (!auth.currentUser) throw new Error("Not signed in.");
    await updateProfile(auth.currentUser, { displayName });
    await auth.currentUser.reload();
    setUser(auth.currentUser);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo(
    () => ({
      user,
      userRole,
      loading,
      configured,
      authError,
      passkeyStepUpRequired,
      passkeyStepUpPending,
      secondFactorMethods,
      clearAuthError,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signInWithPasskey,
      completePasskeyStepUp,
      completePasskeyRecovery,
      completeTotpStepUp,
      refreshPasskeyStepUp,
      logOut,
      sendPasswordReset,
      updateUserPassword,
      sendVerificationEmail,
      updateDisplayName,
    }),
    [
      user,
      userRole,
      loading,
      configured,
      authError,
      passkeyStepUpRequired,
      passkeyStepUpPending,
      secondFactorMethods,
      clearAuthError,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signInWithPasskey,
      completePasskeyStepUp,
      completePasskeyRecovery,
      completeTotpStepUp,
      refreshPasskeyStepUp,
      logOut,
      sendPasswordReset,
      updateUserPassword,
      sendVerificationEmail,
      updateDisplayName,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
