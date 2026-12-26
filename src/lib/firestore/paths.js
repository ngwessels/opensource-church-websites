export const COLLECTIONS = {
  site: "site",
  navNodes: "navNodes",
  pages: "pages",
  media: "media",
  mediaFolders: "mediaFolders",
  mediaUploadLinks: "mediaUploadLinks",
  users: "users",
  donations: "donations",
  subscriptions: "subscriptions",
  formSubmissions: "formSubmissions",
  prayerIntentions: "prayerIntentions",
  prayerIntentionExports: "prayerIntentionExports",
  bulletins: "bulletins",
  integrations: "integrations",
  emailMessages: "emailMessages",
  emailEvents: "emailEvents",
  emailSubscribers: "emailSubscribers",
  emailCampaigns: "emailCampaigns",
  mcpTokenLookup: "mcpTokenLookup",
  mcpOAuthClients: "mcpOAuthClients",
  mcpOAuthCodes: "mcpOAuthCodes",
  analyticsEvents: "analyticsEvents",
  analyticsHeatmapRollups: "analyticsHeatmapRollups",
  analyticsHeatmapSessions: "analyticsHeatmapSessions",
  auditEvents: "auditEvents",
  webauthnCredentials: "webauthnCredentials",
  webauthnChallenges: "webauthnChallenges",
  webauthnSessions: "webauthnSessions",
  webauthnStepUpGrants: "webauthnStepUpGrants",
  webauthnRecovery: "webauthnRecovery",
  totpSecrets: "totpSecrets",
};

export const AUDIT_SNAPSHOTS_SUBCOLLECTION = "snapshots";

export const MCP_OAUTH_SCOPES = ["site:admin"];

export const MCP_SUBCOLLECTION = "mcpConnections";
export const MAX_MCP_CONNECTIONS = 10;

export const SITE_CONFIG_ID = "config";
export const ADMIN_DOCUMENTATION_ID = "adminDocumentation";

/** Server-only integration secrets — `integrations/*` is closed to all clients. */
export const MAILGUN_INTEGRATION_ID = "mailgun";
