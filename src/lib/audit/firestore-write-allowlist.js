/**
 * Files under src/app/api and src/lib whose source matches a Firestore-like
 * write (`.set(`, `.update(`, `.add(`, `.delete(`, `batch.commit`) but do not
 * reference recordAuditEvent or an audited-mutation helper.
 *
 * Each reason is why that file stays off the content-change webhook for now.
 * @type {Record<string, string>}
 */
export const UNAUDITED_FIRESTORE_WRITE_ALLOWLIST = {
  // Batch 2: client first-run site documents.
  "src/lib/site/bootstrap.js":
    "Batch 2: client first-run site documents, not a later content edit.",
  // Batch 2: server first-run site documents.
  "src/lib/site/bootstrap.server.js":
    "Batch 2: server first-run site documents, not a later content edit.",
  // Batch 2: donor profile created at signup, same bootstrap family.
  "src/lib/site/donor-bootstrap.server.js":
    "Batch 2: donor profile bootstrap on signup, not a CMS content edit.",
  // Batch 2: Stripe webhook donation persistence.
  "src/lib/donations/stripe-webhook.js":
    "Batch 2: Stripe webhook writes donation and subscription documents.",
  // Batch 2: donation sync. The match here is a Set, not a Firestore write.
  "src/lib/donations/stripe-sync.js":
    "Batch 2: donation sync. Pattern match is a Set, not a Firestore write.",
  // Batch 2: subscription documents written while syncing or cancelling a gift.
  "src/lib/donations/subscription-sync.js":
    "Batch 2: subscription upsert used by donation sync and donor cancel.",
  // Batch 2: links donations to a donor after sync.
  "src/lib/donors/link.js":
    "Batch 2: donation-sync writes that attach donor ids to gifts.",
  // Batch 2: imports a donor's Stripe subscriptions.
  "src/lib/donors/sync-subscriptions.js":
    "Batch 2: donation sync writes a donor's imported subscriptions.",
  // Batch 2: donor cancel calls the Stripe API. Firestore follows in subscription-sync.
  "src/lib/stripe/subscriptions.js":
    "Batch 2: donor cancel updates the Stripe subscription, not CMS content.",

  // Internal: page-view analytics, not CMS content.
  "src/lib/analytics/collect.js":
    "Internal: first-party page-view analytics, not CMS content.",
  // Internal: heatmap rollups.
  "src/lib/analytics/heatmap-collect.js":
    "Internal: click and scroll heatmap rollups, not CMS content.",
  // Internal: in-memory aggregate maps. Pattern match is Map/Set, not Firestore.
  "src/lib/analytics/aggregate.js":
    "Internal: in-memory analytics maps. Pattern match is not a Firestore write.",
  // Internal: MCP connection last-used stamp.
  "src/lib/cms/auth.js":
    "Internal: MCP connection last-used timestamp, not CMS content.",
  // Internal: prayer digest bookkeeping after mail is sent.
  "src/lib/prayer-intentions/digest.js":
    "Internal: stamps intentions included in a digest. Not a public submission.",
  // Internal: Mailgun delivery log.
  "src/lib/mailgun/messages.server.js":
    "Internal: Mailgun delivery event log, not CMS content.",
  // Internal: Mailgun integration document. Admin email route audits the admin action.
  "src/lib/mailgun/settings.server.js":
    "Internal: Mailgun integration document. The admin email route records the audit.",
  // Internal: OAuth client registration.
  "src/lib/oauth/clients.js":
    "Internal: OAuth client records, not CMS content.",
  // Internal: OAuth authorization codes.
  "src/lib/oauth/codes.js":
    "Internal: OAuth authorization codes, not CMS content.",
  // Internal: OAuth token hashes and revocation.
  "src/lib/oauth/tokens.js":
    "Internal: OAuth token hashes and revocation, not CMS content.",
  // Internal: MCP connection documents.
  "src/lib/mcp/connections.js":
    "Internal: MCP connection documents, not CMS content.",

  // Pattern match is HMAC, not Firestore.
  "src/lib/webhooks/emit.js":
    "Pattern match is an HMAC update, not a Firestore write.",
  "src/lib/mailgun/signature.js":
    "Pattern match is an HMAC update, not a Firestore write.",
  "src/lib/oauth/cookie.js":
    "Pattern match is an HMAC update, not a Firestore write.",
  "src/lib/oauth/pkce.js":
    "Pattern match is a hash update, not a Firestore write.",
  "src/lib/media/upload-link.js":
    "Pattern match is a hash update, not a Firestore write.",
  "src/lib/mcp/tokens.server.js":
    "Pattern match is a hash update, not a Firestore write.",
  "src/lib/pages/unlock-cookie.js":
    "Pattern match is an HMAC update and a Set, not a Firestore write.",
  // Pattern match is FormData or URLSearchParams.
  "src/lib/mailgun/bulk.server.js":
    "Pattern match is FormData for Mailgun, not a Firestore write.",
  "src/lib/mailgun/send.server.js":
    "Pattern match is FormData for Mailgun, not a Firestore write.",
  "src/lib/mailgun/forwarding.server.js":
    "Pattern match is FormData for a Mailgun route, not a Firestore write.",
  "src/lib/mailgun/webhooks.server.js":
    "Pattern match is FormData for Mailgun webhooks, not a Firestore write.",
  "src/lib/oauth/validate.js":
    "Pattern match is URLSearchParams, not a Firestore write.",
  // Pattern match is Map or Set.
  "src/lib/design/theme-fonts.js":
    "Pattern match is a Set, not a Firestore write.",
  "src/lib/donations/filter.js":
    "Pattern match is a Set, not a Firestore write.",
  "src/lib/email-list/schema.js":
    "Pattern match is a Map, not a Firestore write.",
  "src/lib/firestore/server.js":
    "Pattern match is a Set of page ids, not a Firestore write.",
  "src/lib/seo/site-url.js":
    "Pattern match is a Set, not a Firestore write.",
  "src/lib/sitemap/tree.js":
    "Pattern match is a Map of nav nodes, not a Firestore write.",
  "src/lib/pages/stack-layout.js":
    "Pattern match is a Set or Map, not a Firestore write.",
  "src/lib/pages/visibility.js":
    "Pattern match is a Set, not a Firestore write.",
  // Pattern match is a cookie or an in-memory rate-limit map.
  "src/app/api/oauth/consent/route.js":
    "Pattern match deletes an OAuth cookie, not a Firestore document.",
  "src/app/api/pages/unlock/route.js":
    "Pattern match is an in-memory rate limit and an unlock cookie, not Firestore.",
};
