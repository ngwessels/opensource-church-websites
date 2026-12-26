import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_WINDOW = 1;
export const TOTP_SECRET_BYTES = 20;
export const TOTP_PENDING_TTL_MS = 10 * 60 * 1000;

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * @param {Buffer | Uint8Array} bytes
 */
export function encodeBase32(bytes) {
  const input = Buffer.from(bytes);
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/**
 * @param {string} value
 */
export function decodeBase32(value) {
  const cleaned = String(value || "")
    .toUpperCase()
    .replace(/=+$/g, "")
    .replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let buffer = 0;
  /** @type {number[]} */
  const bytes = [];
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) continue;
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret() {
  return encodeBase32(randomBytes(TOTP_SECRET_BYTES));
}

/**
 * @param {unknown} code
 */
export function normalizeTotpCode(code) {
  if (typeof code !== "string" && typeof code !== "number") return "";
  return String(code).replace(/\s+/g, "");
}

/**
 * @param {number} timeMs
 * @param {number} [period]
 */
export function totpTimeStep(timeMs, period = TOTP_PERIOD_SECONDS) {
  return Math.floor(timeMs / 1000 / period);
}

/**
 * RFC 4226 HOTP / RFC 6238 TOTP.
 *
 * @param {string} secretBase32
 * @param {number} counter
 * @param {number} [digits]
 */
export function generateHotp(secretBase32, counter, digits = TOTP_DIGITS) {
  const key = decodeBase32(secretBase32);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, "0");
}

/**
 * @param {string} secretBase32
 * @param {number} [timeMs]
 * @param {object} [options]
 * @param {number} [options.digits]
 * @param {number} [options.period]
 */
export function generateTotp(secretBase32, timeMs = Date.now(), options = {}) {
  const period = options.period ?? TOTP_PERIOD_SECONDS;
  const digits = options.digits ?? TOTP_DIGITS;
  return generateHotp(secretBase32, totpTimeStep(timeMs, period), digits);
}

/**
 * @param {string} left
 * @param {string} right
 */
function codesEqual(left, right) {
  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Verify a TOTP code with a ±window and reject replay of an already-used step.
 *
 * @param {object} input
 * @param {string} input.secret
 * @param {unknown} input.code
 * @param {number} [input.nowMs]
 * @param {number | null} [input.lastUsedStep]
 * @param {number} [input.window]
 * @param {number} [input.digits]
 * @param {number} [input.period]
 * @returns {{ ok: true, step: number } | { ok: false, reason: string }}
 */
export function verifyTotpCode(input) {
  const code = normalizeTotpCode(input.code);
  const digits = input.digits ?? TOTP_DIGITS;
  if (!/^\d+$/.test(code) || code.length !== digits) {
    return { ok: false, reason: "totp_code_invalid" };
  }
  const nowMs = input.nowMs ?? Date.now();
  const period = input.period ?? TOTP_PERIOD_SECONDS;
  const window = input.window ?? TOTP_WINDOW;
  const currentStep = totpTimeStep(nowMs, period);
  const lastUsedStep =
    typeof input.lastUsedStep === "number" && Number.isFinite(input.lastUsedStep)
      ? input.lastUsedStep
      : null;

  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expected = generateHotp(input.secret, step, digits);
    if (!codesEqual(expected, code)) continue;
    if (lastUsedStep != null && step <= lastUsedStep) {
      return { ok: false, reason: "totp_code_replayed" };
    }
    return { ok: true, step };
  }
  return { ok: false, reason: "totp_code_invalid" };
}

/**
 * @param {object} input
 * @param {string} input.issuer
 * @param {string} input.account
 * @param {string} input.secret
 */
export function buildOtpauthUrl(input) {
  const issuer = String(input.issuer || "Parish").trim() || "Parish";
  const account = String(input.account || "user").trim() || "user";
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret: input.secret,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
