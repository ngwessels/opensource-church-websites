/**
 * Read credential fields from the submitted form so password-manager fills
 * are used even when they did not update React state.
 *
 * @param {HTMLFormElement} form
 * @param {{ email?: string, password?: string, displayName?: string }} fallback
 */
export function readAuthFormValues(form, fallback = {}) {
  const data = new FormData(form);
  const email = String(data.get("email") || data.get("username") || fallback.email || "");
  const password = String(data.get("password") || fallback.password || "");
  const displayName = String(data.get("name") || fallback.displayName || "");
  return { email, password, displayName };
}
