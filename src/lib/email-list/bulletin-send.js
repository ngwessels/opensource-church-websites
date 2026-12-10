import { isValidEmail } from "./schema.js";

/** Env var that must be exactly "true" before an MCP list send is allowed. */
export const BULLETIN_EMAIL_LIST_SEND_ENV = "BULLETIN_EMAIL_MCP_LIST_SEND_ENABLED";

const PREVIEW_LIMIT = 2000;

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {boolean}
 */
export function isBulletinListSendEnabled(env = process.env) {
  return env[BULLETIN_EMAIL_LIST_SEND_ENV] === "true";
}

/**
 * @param {string} value
 * @param {number} [limit]
 * @returns {string}
 */
export function truncatePreview(value, limit = PREVIEW_LIMIT) {
  const text = typeof value === "string" ? value : "";
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}…`;
}

/**
 * Newest campaign that is still sending or already sent. Failed and partial sends do not block.
 *
 * @param {Array<{ id?: string, status?: string, sentAt?: string }>} campaigns
 * @returns {{ id: string, status: string, sentAt: string } | null}
 */
export function findBlockingBulletinCampaign(campaigns) {
  const sorted = [...(campaigns || [])].sort((a, b) =>
    String(b?.sentAt || "").localeCompare(String(a?.sentAt || "")),
  );
  const blocking = sorted.find((campaign) => campaign?.status === "sending" || campaign?.status === "sent");
  if (!blocking) return null;
  return {
    id: String(blocking.id || ""),
    status: String(blocking.status || ""),
    sentAt: String(blocking.sentAt || ""),
  };
}

/**
 * @param {Array<{ id?: string, status?: string, sentAt?: string }>} campaigns
 * @param {{ force?: boolean }} [options]
 * @returns {{ status: "already_sent", campaignId: string, campaignStatus: string } | null}
 */
export function bulletinSendBlock(campaigns, { force = false } = {}) {
  if (force) return null;
  const blocking = findBlockingBulletinCampaign(campaigns);
  if (!blocking) return null;
  return {
    status: "already_sent",
    campaignId: blocking.id,
    campaignStatus: blocking.status,
  };
}

/**
 * Admin copy for a 409 already_sent campaign response.
 * @param {unknown} status
 * @returns {string}
 */
export function alreadyEmailedBulletinMessage(status) {
  const label = typeof status === "string" && status.trim() ? status.trim() : "unknown";
  return `This bulletin was already emailed (status: ${label}). It was not sent again.`;
}

/**
 * @param {unknown} body
 * @param {string} fallback
 * @returns {string}
 */
export function campaignSendErrorMessage(body, fallback) {
  if (body && typeof body === "object" && "error" in body && body.error === "already_sent") {
    const status = "status" in body ? body.status : undefined;
    return alreadyEmailedBulletinMessage(status);
  }
  return fallback;
}

export class BulletinAlreadySentError extends Error {
  /**
   * @param {{ campaignId: string, campaignStatus: string }} info
   */
  constructor(info) {
    super("already_sent");
    this.name = "BulletinAlreadySentError";
    this.code = "already_sent";
    this.campaignId = info.campaignId;
    this.campaignStatus = info.campaignStatus;
  }
}

/**
 * Public campaign rows for agents. Addresses and sender identity are omitted.
 *
 * @param {Array<Record<string, unknown>>} campaigns
 * @returns {Array<{ id: string, status: string, sentAt: string, recipientCount: number, messageId?: string }>}
 */
export function summarizeBulletinCampaigns(campaigns) {
  const sorted = [...(campaigns || [])].sort((a, b) =>
    String(b?.sentAt || "").localeCompare(String(a?.sentAt || "")),
  );

  return sorted.map((campaign) => {
    const batches = Array.isArray(campaign.batches) ? campaign.batches : [];
    const messageId = batches
      .map((batch) => (batch && typeof batch === "object" ? String(batch.messageId || "") : ""))
      .find(Boolean);

    /** @type {{ id: string, status: string, sentAt: string, recipientCount: number, messageId?: string }} */
    const summary = {
      id: String(campaign.id || ""),
      status: String(campaign.status || ""),
      sentAt: String(campaign.sentAt || ""),
      recipientCount: Number(campaign.recipientCount) || 0,
    };
    if (messageId) summary.messageId = messageId;
    return summary;
  });
}

/**
 * @param {unknown} err
 * @returns {err is BulletinAlreadySentError}
 */
function isAlreadySent(err) {
  return Boolean(err && typeof err === "object" && /** @type {{ code?: string }} */ (err).code === "already_sent");
}

/**
 * Same bulletin send the admin Send button performs, with a dry run, a single-address
 * test, and a list-send flag for MCP. Dry runs and test sends skip the idempotency guard.
 *
 * @param {{
 *   bulletinId?: string,
 *   dryRun?: boolean,
 *   testRecipient?: string,
 *   force?: boolean,
 *   actor?: { uid?: string, email?: string },
 *   auditSource?: "ui" | "mcp" | "api",
 * }} input
 * @param {{
 *   buildBulletinCampaign: (input: { bulletinId: string }) => Promise<{ subject: string, bodyHtml: string, bulletinUrl: string, attachments: unknown[] }>,
 *   sendCampaignTest: (input: { to: string, subject: string, bodyHtml: string, attachments: unknown[] }) => Promise<{ sent: boolean, messageId?: string, error?: string }>,
 *   sendCampaign: (input: Record<string, unknown>) => Promise<{ id: string, status: string, recipientCount?: number, batches?: Array<{ messageId?: string }> }>,
 *   listBulletinCampaigns: (bulletinId: string) => Promise<Array<Record<string, unknown>>>,
 *   countSendableSubscribers: () => Promise<number>,
 *   isListSendEnabled: () => boolean,
 * }} deps
 */
export async function runBulletinEmailSend(input, deps) {
  const bulletinId = String(input.bulletinId || "").trim();
  if (!bulletinId) throw new Error("bulletin_id is required.");

  const testRecipient = String(input.testRecipient || "").trim();
  const dryRun = input.dryRun !== false;
  const force = input.force === true;

  if (testRecipient) {
    if (!isValidEmail(testRecipient)) throw new Error("test_recipient is not a valid email.");
    const composed = await deps.buildBulletinCampaign({ bulletinId });
    const result = await deps.sendCampaignTest({
      to: testRecipient,
      subject: composed.subject,
      bodyHtml: composed.bodyHtml,
      attachments: composed.attachments,
    });
    if (!result.sent) throw new Error(result.error || "Test send failed.");
    return { status: "sent", messageId: result.messageId || "", recipientCount: 1 };
  }

  if (dryRun) {
    const composed = await deps.buildBulletinCampaign({ bulletinId });
    const recipientCount = await deps.countSendableSubscribers();
    return {
      status: "dry_run",
      subject: composed.subject,
      body: truncatePreview(composed.bodyHtml),
      recipientCount,
    };
  }

  if (!deps.isListSendEnabled()) {
    return { status: "list_send_disabled", error: "list_send_disabled" };
  }

  const block = bulletinSendBlock(await deps.listBulletinCampaigns(bulletinId), { force });
  if (block) return block;

  const composed = await deps.buildBulletinCampaign({ bulletinId });
  let campaign;
  try {
    campaign = await deps.sendCampaign({
      subject: composed.subject,
      bodyHtml: composed.bodyHtml,
      kind: "bulletin",
      attachments: composed.attachments,
      bulletinId,
      bulletinUrl: composed.bulletinUrl,
      force,
      actor: input.actor,
      auditSource: input.auditSource || "mcp",
    });
  } catch (err) {
    if (isAlreadySent(err)) {
      const sent = /** @type {BulletinAlreadySentError} */ (err);
      return {
        status: "already_sent",
        campaignId: sent.campaignId,
        campaignStatus: sent.campaignStatus,
      };
    }
    throw err;
  }

  const messageId = (campaign.batches || []).map((batch) => batch?.messageId || "").find(Boolean) || "";
  return {
    status: campaign.status,
    ...(messageId ? { messageId } : {}),
    campaignId: campaign.id,
    recipientCount: Number(campaign.recipientCount) || 0,
  };
}
