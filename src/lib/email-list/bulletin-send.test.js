import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  BULLETIN_EMAIL_LIST_SEND_ENV,
  alreadyEmailedBulletinMessage,
  bulletinSendBlock,
  campaignSendErrorMessage,
  isBulletinListSendEnabled,
  runBulletinEmailSend,
  summarizeBulletinCampaigns,
} from "./bulletin-send.js";

const BULLETIN_ID = "bulletin_1";

function composed() {
  return {
    subject: "Bulletin — March 1",
    bodyHtml: `<p>${"Hello parish. ".repeat(200)}</p>`,
    bulletinUrl: "https://example.com/bulletins?date=2026-03-01",
    attachments: [{ name: "Bulletin.pdf", url: "https://example.com/bulletin.pdf", mimeType: "application/pdf", sizeBytes: 10 }],
  };
}

/**
 * @param {{
 *   campaigns?: Array<Record<string, unknown>>,
 *   listSendEnabled?: boolean,
 * }} [options]
 */
function createDeps(options = {}) {
  const campaigns = options.campaigns || [];
  /** @type {Array<Record<string, unknown>>} */
  const mailgunCalls = [];
  /** @type {Array<Record<string, unknown>>} */
  const testCalls = [];

  return {
    mailgunCalls,
    testCalls,
    deps: {
      buildBulletinCampaign: async () => composed(),
      countSendableSubscribers: async () => 4,
      listBulletinCampaigns: async () => campaigns,
      isListSendEnabled: () => options.listSendEnabled === true,
      sendCampaignTest: async (input) => {
        testCalls.push(input);
        mailgunCalls.push({ kind: "test", to: input.to });
        return { sent: true, messageId: "test-message-1" };
      },
      sendCampaign: async (input) => {
        const block = bulletinSendBlock(campaigns, { force: input.force === true });
        if (block) {
          const err = new Error("already_sent");
          Object.assign(err, {
            code: "already_sent",
            campaignId: block.campaignId,
            campaignStatus: block.campaignStatus,
          });
          throw err;
        }
        mailgunCalls.push({ kind: "list", bulletinId: input.bulletinId, force: input.force });
        return {
          id: "campaign_new",
          status: "sent",
          recipientCount: 4,
          batches: [{ messageId: "list-message-1", recipientCount: 4, error: "" }],
        };
      },
    },
  };
}

describe("bulletin email MCP send", () => {
  it("dry_run returns a truncated preview and does not send", async () => {
    const { deps, mailgunCalls, testCalls } = createDeps();
    const result = await runBulletinEmailSend({ bulletinId: BULLETIN_ID }, deps);

    assert.equal(result.status, "dry_run");
    assert.equal(result.subject, "Bulletin — March 1");
    assert.equal(result.recipientCount, 4);
    assert.ok(result.body.length <= 2001);
    assert.ok(result.body.endsWith("…"));
    assert.equal(mailgunCalls.length, 0);
    assert.equal(testCalls.length, 0);
  });

  it("test_recipient sends only through the test path", async () => {
    const { deps, mailgunCalls, testCalls } = createDeps({
      campaigns: [{ id: "campaign_old", status: "sent", sentAt: "2026-03-01T00:00:00.000Z" }],
    });
    const result = await runBulletinEmailSend(
      { bulletinId: BULLETIN_ID, dryRun: true, testRecipient: "reader@example.com" },
      deps,
    );

    assert.deepEqual(result, { status: "sent", messageId: "test-message-1", recipientCount: 1 });
    assert.equal(testCalls.length, 1);
    assert.equal(testCalls[0].to, "reader@example.com");
    assert.equal(mailgunCalls.length, 1);
    assert.equal(mailgunCalls[0].kind, "test");
  });

  it("blocks a list send when the env flag is unset", async () => {
    const prev = process.env[BULLETIN_EMAIL_LIST_SEND_ENV];
    delete process.env[BULLETIN_EMAIL_LIST_SEND_ENV];
    try {
      assert.equal(isBulletinListSendEnabled(), false);
      const { deps, mailgunCalls } = createDeps({ listSendEnabled: isBulletinListSendEnabled() });
      const result = await runBulletinEmailSend({ bulletinId: BULLETIN_ID, dryRun: false }, deps);
      assert.deepEqual(result, { status: "list_send_disabled", error: "list_send_disabled" });
      assert.equal(mailgunCalls.length, 0);
    } finally {
      if (prev === undefined) delete process.env[BULLETIN_EMAIL_LIST_SEND_ENV];
      else process.env[BULLETIN_EMAIL_LIST_SEND_ENV] = prev;
    }
  });

  it("allows a list send when the env flag is true", async () => {
    const prev = process.env[BULLETIN_EMAIL_LIST_SEND_ENV];
    process.env[BULLETIN_EMAIL_LIST_SEND_ENV] = "true";
    try {
      assert.equal(isBulletinListSendEnabled(), true);
      const { deps, mailgunCalls } = createDeps({ listSendEnabled: isBulletinListSendEnabled() });
      const result = await runBulletinEmailSend({ bulletinId: BULLETIN_ID, dryRun: false }, deps);
      assert.equal(result.status, "sent");
      assert.equal(result.campaignId, "campaign_new");
      assert.equal(result.messageId, "list-message-1");
      assert.equal(result.recipientCount, 4);
      assert.equal(mailgunCalls.length, 1);
      assert.equal(mailgunCalls[0].kind, "list");
    } finally {
      if (prev === undefined) delete process.env[BULLETIN_EMAIL_LIST_SEND_ENV];
      else process.env[BULLETIN_EMAIL_LIST_SEND_ENV] = prev;
    }
  });

  it("refuses already_sent unless force is set", async () => {
    const campaigns = [
      {
        id: "campaign_old",
        status: "sent",
        sentAt: "2026-03-02T00:00:00.000Z",
        recipientCount: 4,
        sentBy: "editor@example.com",
      },
    ];
    const blocked = bulletinSendBlock(campaigns);
    assert.deepEqual(blocked, {
      status: "already_sent",
      campaignId: "campaign_old",
      campaignStatus: "sent",
    });
    assert.equal(bulletinSendBlock(campaigns, { force: true }), null);
    assert.equal(
      bulletinSendBlock([{ id: "campaign_failed", status: "failed", sentAt: "2026-03-03T00:00:00.000Z" }]),
      null,
    );

    const { deps, mailgunCalls } = createDeps({ campaigns, listSendEnabled: true });
    const refused = await runBulletinEmailSend({ bulletinId: BULLETIN_ID, dryRun: false }, deps);
    assert.deepEqual(refused, {
      status: "already_sent",
      campaignId: "campaign_old",
      campaignStatus: "sent",
    });
    assert.equal(mailgunCalls.length, 0);

    const forced = await runBulletinEmailSend(
      { bulletinId: BULLETIN_ID, dryRun: false, force: true },
      deps,
    );
    assert.equal(forced.status, "sent");
    assert.equal(forced.campaignId, "campaign_new");
    assert.equal(mailgunCalls.length, 1);
  });

  it("reads campaign status without recipient addresses", () => {
    const rows = summarizeBulletinCampaigns([
      {
        id: "campaign_older",
        status: "sent",
        sentAt: "2026-01-01T00:00:00.000Z",
        recipientCount: 2,
        sentBy: "editor@example.com",
        batches: [{ messageId: "older-message", recipientCount: 2 }],
        recipients: ["one@example.com", "two@example.com"],
      },
      {
        id: "campaign_newer",
        status: "sending",
        sentAt: "2026-02-01T00:00:00.000Z",
        recipientCount: 3,
        batches: [{ messageId: "", error: "" }],
      },
    ]);

    assert.deepEqual(rows, [
      {
        id: "campaign_newer",
        status: "sending",
        sentAt: "2026-02-01T00:00:00.000Z",
        recipientCount: 3,
      },
      {
        id: "campaign_older",
        status: "sent",
        sentAt: "2026-01-01T00:00:00.000Z",
        recipientCount: 2,
        messageId: "older-message",
      },
    ]);
    assert.equal(JSON.stringify(rows).includes("example.com"), false);
  });

  it("records the real tool name for bulletin tools", () => {
    const src = readFileSync(new URL("../mcp/server.js", import.meta.url), "utf8");
    for (const name of [
      "create_bulletin",
      "delete_bulletin",
      "send_bulletin_email",
      "get_bulletin_email_status",
    ]) {
      const match = src.match(
        new RegExp(`registerTool\\(\\s*"${name}"[\\s\\S]*?run\\("([^"]+)"`),
      );
      assert.ok(match, `${name} handler not found`);
      assert.equal(match[1], name);
    }
    assert.equal(src.includes('run("null", () => bulletins.createBulletinAdmin'), false);
    assert.equal(src.includes('run("null", () => bulletins.deleteBulletinAdmin'), false);
  });
});

describe("already sent bulletin message", () => {
  it("maps a 409 already_sent body to the admin message", () => {
    assert.equal(
      alreadyEmailedBulletinMessage("sent"),
      "This bulletin was already emailed (status: sent). It was not sent again.",
    );
    assert.equal(
      campaignSendErrorMessage(
        { error: "already_sent", campaignId: "campaign_1", status: "sending" },
        "Send failed.",
      ),
      "This bulletin was already emailed (status: sending). It was not sent again.",
    );
    assert.equal(campaignSendErrorMessage({ error: "Mailgun is not connected." }, "Send failed."), "Send failed.");
  });
});
