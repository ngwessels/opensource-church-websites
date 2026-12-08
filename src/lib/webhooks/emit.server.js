import { randomUUID } from "node:crypto";

import {
  CONTENT_WEBHOOK_MAX_RETRIES,
  CONTENT_WEBHOOK_TIMEOUT_MS,
  WEBHOOK_HEADER_ID,
  WEBHOOK_HEADER_SIGNATURE,
  WEBHOOK_HEADER_TIMESTAMP,
  buildContentWebhookPayload,
  logWebhookFailure,
  signContentWebhook,
} from "./emit.js";

const RETRY_BASE_MS = 200;

/**
 * @param {number} ms
 */
function defaultSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * @param {unknown} status
 * @returns {boolean}
 */
export function shouldRetryWebhookStatus(status) {
  return status === 429 || (typeof status === "number" && status >= 500 && status <= 599);
}

/**
 * @param {object} auditEvent
 * @param {object} [options]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @param {() => number} [options.random]
 * @param {string} [options.deliveryId]
 * @param {number} [options.nowSeconds]
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ delivered: boolean, reason?: string, attempts: number, status?: number }>}
 */
export async function deliverContentChangeWebhook(auditEvent, options = {}) {
  const env = options.env ?? process.env;
  const url = typeof env.CONTENT_WEBHOOK_URL === "string" ? env.CONTENT_WEBHOOK_URL.trim() : "";
  const secret = typeof env.CONTENT_WEBHOOK_SECRET === "string" ? env.CONTENT_WEBHOOK_SECRET.trim() : "";
  if (!url || !secret) {
    return { delivered: false, reason: "unconfigured", attempts: 0 };
  }

  const deliveryId = options.deliveryId ?? `wh_${randomUUID()}`;
  const payload = buildContentWebhookPayload(auditEvent, { deliveryId });
  const rawBody = JSON.stringify(payload);
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  const timeoutMs = options.timeoutMs ?? CONTENT_WEBHOOK_TIMEOUT_MS;
  const maxAttempts = CONTENT_WEBHOOK_MAX_RETRIES + 1;

  /** @type {number | undefined} */
  let lastStatus;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (attempt > 0) {
      const backoff = RETRY_BASE_MS * 2 ** (attempt - 1);
      const jitter = random() * RETRY_BASE_MS;
      await sleep(backoff + jitter);
    }

    const timestamp =
      options.nowSeconds !== undefined ? String(options.nowSeconds) : String(Math.floor(Date.now() / 1000));
    const signature = `v1=${signContentWebhook(secret, timestamp, rawBody)}`;

    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [WEBHOOK_HEADER_TIMESTAMP]: timestamp,
          [WEBHOOK_HEADER_SIGNATURE]: signature,
          [WEBHOOK_HEADER_ID]: deliveryId,
        },
        body: rawBody,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.ok) {
        return { delivered: true, attempts: attempt + 1, status: response.status };
      }

      lastStatus = response.status;
      if (!shouldRetryWebhookStatus(response.status)) {
        return { delivered: false, reason: "rejected", attempts: attempt + 1, status: response.status };
      }
    } catch {
      lastStatus = undefined;
      if (attempt === maxAttempts - 1) {
        const error = new Error("network");
        throw error;
      }
    }
  }

  const error = /** @type {Error & { status?: number }} */ (new Error("http"));
  if (lastStatus !== undefined) error.status = lastStatus;
  throw error;
}

/**
 * Fire-and-forget. Never throws and never logs the signing secret or body.
 * @param {object} auditEvent
 * @param {Parameters<typeof deliverContentChangeWebhook>[1]} [options]
 */
export function scheduleContentChangeWebhook(auditEvent, options) {
  try {
    const pending = deliverContentChangeWebhook(auditEvent, options);
    Promise.resolve(pending)
      .then((result) => {
        if (result && result.delivered === false && result.reason !== "unconfigured") {
          const error = /** @type {Error & { status?: number }} */ (new Error("http"));
          if (typeof result.status === "number") error.status = result.status;
          logWebhookFailure(error);
        }
      })
      .catch((error) => {
        logWebhookFailure(error);
      });
  } catch (error) {
    logWebhookFailure(error);
  }
}
