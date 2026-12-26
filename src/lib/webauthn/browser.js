/**
 * Browser helpers for WebAuthn ceremonies. Safe to import from client components.
 */

export function isWebAuthnSupported() {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator?.credentials?.create === "function" &&
    typeof navigator?.credentials?.get === "function"
  );
}

export function formatWebAuthnClientError(error) {
  const name = error?.name;
  const message = typeof error?.message === "string" ? error.message : "";

  if (name === "NotAllowedError" || message.includes("timed out") || message.includes("Timeout")) {
    if (message.toLowerCase().includes("timed out") || name === "AbortError") {
      return "The passkey prompt timed out. Try again when you are ready.";
    }
    return "The passkey prompt was cancelled or timed out. You can try again or use email or Google.";
  }
  if (name === "AbortError") {
    return "The passkey prompt timed out. Try again when you are ready.";
  }
  if (name === "InvalidStateError") {
    return "This passkey or security key is already registered on your account.";
  }
  if (name === "NotSupportedError" || name === "SecurityError") {
    return "This browser or device cannot use passkeys or security keys on this site.";
  }
  if (message === "webauthn_unsupported") {
    return "This browser does not support passkeys or security keys.";
  }
  if (message === "credential_unknown") {
    return "That passkey or security key is not registered for this site.";
  }
  if (message === "admin_not_configured") {
    return "Passkey sign-in is not available on this server yet. Use email or Google instead.";
  }
  if (message === "webauthn_origin_rejected" || message === "webauthn_host_rejected") {
    return "Passkeys can only be used on this site's official web address.";
  }
  if (message === "challenge_invalid") {
    return "That passkey prompt expired. Try again.";
  }
  if (message.includes("passkey_step_up_required")) {
    return "Confirm your passkey or security key to continue.";
  }
  if (message === "recovery_code_invalid") {
    return "That recovery code is not valid. Try another unused code.";
  }
  if (message === "grant_invalid" || message === "grant_missing" || message === "grant_user_mismatch") {
    return "Passkey sign-in expired. Try again.";
  }
  if (message === "mldsa_runtime_unavailable") {
    return "This server cannot verify that post-quantum security key yet. Use another sign-in method.";
  }
  return message || "Passkey sign-in failed. Try again or use email or Google.";
}

/**
 * @param {string} value
 */
export function bufferToBase64Url(value) {
  const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * @param {string} value
 */
export function base64UrlToBuffer(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/**
 * @param {object} options
 */
export function publicKeyCredentialRequestOptions(options) {
  const request = {
    challenge: base64UrlToBuffer(options.challenge),
    rpId: options.rpId,
    timeout: options.timeout ?? 300000,
    userVerification: options.userVerification ?? "preferred",
  };
  if (Array.isArray(options.allowCredentials) && options.allowCredentials.length > 0) {
    request.allowCredentials = options.allowCredentials.map((item) => ({
      ...item,
      id: base64UrlToBuffer(item.id),
    }));
  }
  return request;
}

/**
 * @param {object} options
 */
export function publicKeyCredentialCreationOptions(options) {
  return {
    challenge: base64UrlToBuffer(options.challenge),
    rp: options.rp,
    user: {
      ...options.user,
      id: base64UrlToBuffer(options.user.id),
    },
    pubKeyCredParams: options.pubKeyCredParams,
    timeout: options.timeout ?? 300000,
    attestation: options.attestation ?? "none",
    authenticatorSelection: options.authenticatorSelection,
    excludeCredentials: (options.excludeCredentials ?? []).map((item) => ({
      ...item,
      id: base64UrlToBuffer(item.id),
    })),
  };
}

/**
 * @param {PublicKeyCredential} credential
 */
export function serializeAssertion(credential) {
  const response = credential.response;
  return {
    id: credential.id,
    rawId: bufferToBase64Url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      authenticatorData: bufferToBase64Url(response.authenticatorData),
      signature: bufferToBase64Url(response.signature),
      userHandle: response.userHandle ? bufferToBase64Url(response.userHandle) : null,
    },
  };
}

/**
 * @param {PublicKeyCredential} credential
 * @param {string} [label]
 */
export function serializeAttestation(credential, label) {
  const response = credential.response;
  return {
    id: credential.id,
    rawId: bufferToBase64Url(credential.rawId),
    type: credential.type,
    label,
    response: {
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      attestationObject: bufferToBase64Url(response.attestationObject),
      transports: typeof response.getTransports === "function" ? response.getTransports() : [],
    },
  };
}

async function readJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "webauthn_request_failed");
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function signInWithPasskey() {
  if (!isWebAuthnSupported()) {
    throw Object.assign(new Error("webauthn_unsupported"), { name: "NotSupportedError" });
  }
  const options = await readJson(await fetch("/api/auth/webauthn/login/options", { method: "POST" }));
  const credential = await navigator.credentials.get({
    publicKey: publicKeyCredentialRequestOptions(options),
  });
  if (!credential) {
    throw Object.assign(new Error("cancelled"), { name: "NotAllowedError" });
  }
  const verified = await readJson(
    await fetch("/api/auth/webauthn/login/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challenge: options.challenge,
        ...serializeAssertion(credential),
      }),
    }),
  );
  return verified;
}

/**
 * @param {string} idToken
 */
export async function getPasskeyStepUpStatus(idToken) {
  return readJson(
    await fetch("/api/auth/webauthn/step-up/status", {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
}

/**
 * @param {string} idToken
 * @param {string} stepUpGrant
 */
export async function completePasskeyLoginGrant(idToken, stepUpGrant) {
  return readJson(
    await fetch("/api/auth/webauthn/step-up/complete", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ stepUpGrant }),
    }),
  );
}

/**
 * @param {string} idToken
 */
export async function completePasskeyStepUp(idToken) {
  if (!isWebAuthnSupported()) {
    throw Object.assign(new Error("webauthn_unsupported"), { name: "NotSupportedError" });
  }
  const options = await readJson(
    await fetch("/api/auth/webauthn/step-up/options", {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
  const credential = await navigator.credentials.get({
    publicKey: publicKeyCredentialRequestOptions(options),
  });
  if (!credential) {
    throw Object.assign(new Error("cancelled"), { name: "NotAllowedError" });
  }
  return readJson(
    await fetch("/api/auth/webauthn/step-up/verify", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        challenge: options.challenge,
        ...serializeAssertion(credential),
      }),
    }),
  );
}

/**
 * @param {string} idToken
 * @param {string} code
 */
export async function completePasskeyRecovery(idToken, code) {
  return readJson(
    await fetch("/api/auth/webauthn/step-up/recovery", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code }),
    }),
  );
}

/**
 * @param {string} idToken
 */
export async function regeneratePasskeyRecoveryCodes(idToken) {
  return readJson(
    await fetch("/api/auth/webauthn/step-up/recovery", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "regenerate" }),
    }),
  );
}

/**
 * @param {string} idToken
 */
export async function getPasskeyRecoveryStatus(idToken) {
  return readJson(
    await fetch("/api/auth/webauthn/step-up/recovery", {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
}

/**
 * @param {string} idToken
 * @param {string} label
 */
export async function registerPasskey(idToken, label) {
  if (!isWebAuthnSupported()) {
    throw Object.assign(new Error("webauthn_unsupported"), { name: "NotSupportedError" });
  }
  const options = await readJson(
    await fetch("/api/auth/webauthn/register/options", {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
  const credential = await navigator.credentials.create({
    publicKey: publicKeyCredentialCreationOptions(options),
  });
  if (!credential) {
    throw Object.assign(new Error("cancelled"), { name: "NotAllowedError" });
  }
  return readJson(
    await fetch("/api/auth/webauthn/register/verify", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        challenge: options.challenge,
        ...serializeAttestation(credential, label),
      }),
    }),
  );
}

/**
 * @param {string} idToken
 */
export async function listPasskeys(idToken) {
  return readJson(
    await fetch("/api/auth/webauthn/credentials", {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
}

/**
 * @param {string} idToken
 * @param {string} credentialId
 */
export async function revokePasskey(idToken, credentialId) {
  return readJson(
    await fetch(`/api/auth/webauthn/credentials/${encodeURIComponent(credentialId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
}
