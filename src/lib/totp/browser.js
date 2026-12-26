async function readJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "totp_request_failed");
    err.status = res.status;
    throw err;
  }
  return data;
}

export function formatTotpClientError(error) {
  const message = typeof error?.message === "string" ? error.message : "";
  if (message === "totp_code_invalid") {
    return "That authenticator code is not valid. Try the current 6-digit code.";
  }
  if (message === "totp_code_replayed") {
    return "That authenticator code was already used. Wait for the next code and try again.";
  }
  if (message === "totp_already_enabled") {
    return "An authenticator app is already set up on this account.";
  }
  if (message === "totp_enrollment_missing" || message === "totp_enrollment_expired") {
    return "Start authenticator setup again, then enter a fresh code.";
  }
  if (message === "totp_not_enabled") {
    return "No authenticator app is set up on this account.";
  }
  if (message.includes("passkey_step_up_required")) {
    return "Confirm your second factor to continue.";
  }
  return message || "Authenticator request failed. Try again.";
}

/**
 * @param {string} idToken
 */
export async function getTotpStatus(idToken) {
  return readJson(
    await fetch("/api/auth/totp", {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
}

/**
 * @param {string} idToken
 */
export async function startTotpEnrollment(idToken) {
  return readJson(
    await fetch("/api/auth/totp/enroll", {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
}

/**
 * @param {string} idToken
 * @param {string} code
 */
export async function confirmTotpEnrollment(idToken, code) {
  return readJson(
    await fetch("/api/auth/totp/enroll/verify", {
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
export async function disableTotp(idToken) {
  return readJson(
    await fetch("/api/auth/totp", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  );
}

/**
 * @param {string} idToken
 * @param {string} code
 */
export async function completeTotpStepUp(idToken, code) {
  return readJson(
    await fetch("/api/auth/totp/step-up", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code }),
    }),
  );
}
