import "server-only";

import { getMcpAuthContext } from "@/lib/cms/auth";

import { buildBulletinCampaign } from "./bulletin-email.server";
import {
  isBulletinListSendEnabled,
  runBulletinEmailSend,
  summarizeBulletinCampaigns,
} from "./bulletin-send";
import { listBulletinCampaigns, sendCampaign, sendCampaignTest } from "./campaigns.server";
import { listSendableSubscribers } from "./subscribers.server";

/**
 * @returns {{ uid?: string, email?: string } | undefined}
 */
function actorFromMcp() {
  try {
    const ctx = getMcpAuthContext();
    return { uid: ctx.uid || "" };
  } catch {
    return undefined;
  }
}

/**
 * @param {{
 *   bulletinId: string,
 *   dryRun?: boolean,
 *   testRecipient?: string,
 *   force?: boolean,
 * }} input
 */
export async function sendBulletinEmailForMcp(input) {
  return runBulletinEmailSend(
    {
      bulletinId: input.bulletinId,
      dryRun: input.dryRun,
      testRecipient: input.testRecipient,
      force: input.force,
      actor: actorFromMcp(),
      auditSource: "mcp",
    },
    {
      buildBulletinCampaign,
      sendCampaignTest,
      sendCampaign,
      listBulletinCampaigns,
      countSendableSubscribers: async () => (await listSendableSubscribers()).length,
      isListSendEnabled: () => isBulletinListSendEnabled(),
    },
  );
}

/**
 * @param {string} bulletinId
 */
export async function getBulletinEmailStatusForMcp(bulletinId) {
  const id = String(bulletinId || "").trim();
  if (!id) throw new Error("bulletin_id is required.");
  const campaigns = await listBulletinCampaigns(id);
  return { bulletinId: id, campaigns: summarizeBulletinCampaigns(campaigns) };
}
