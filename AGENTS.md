<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Verification

Do **not** run `npm run build` as a routine check after every change. Running production builds repeatedly interferes with local development (locks, stale output, and conflicts with `next dev`).

Prefer lighter verification instead:

- **Lint / typecheck** when available (e.g. `npm run lint`, or the IDE linter on edited files).
- **Targeted checks** — curl or fetch a specific route, run a focused script, or inspect the changed module.
- **`next dev`** — if the dev server is already running, confirm behavior in the browser or via API requests.
- **`npm run build`** — only when the user explicitly asks for a production build, or when validating a release/deploy-specific issue that cannot be checked another way.

## MCP (`parish-site`)

When the `parish-site` server is enabled in `~/.cursor/mcp.json`, use its tools to manage the live church site (same content capabilities as the builder UI). Tool definitions live in `src/lib/mcp/server.js`; implementation is in `src/lib/cms/*`.

Call `get_site_summary` or `get_builder_capabilities` first when exploring an unfamiliar site. The capabilities response includes design playbooks, module schemas, and media folder IDs.

**Pages & modules**

- `list_pages`, `get_page`, `update_page` — page metadata, layout, regions, SEO, `pageType`, `heroSlideshowEnabled`, `donationConfig`
- `add_module`, `add_modules_batch`, `update_module`, `move_module`, `remove_module` — content modules
- `publish_page`, `publish_all_pages`, `revert_page` — draft/publish workflow

**Navigation / sitemap**

- `list_nav_nodes`, `get_nav_tree`, `save_sitemap` — full sitemap read/write
- `add_nav_page`, `delete_nav_node` — add or remove a single page without rebuilding the full tree

**Site settings & design**

- `get_site_config`, `update_site_settings` — name, tagline, canonical domain, social media, SEO
- `list_design_themes`, `apply_design_theme`, `update_site_design` — theme gallery and design
- `get_header_config`, `update_header_config`, `update_header_styles` — header layout, logo, colors, fonts
- `get_footer_config`, `update_footer_config` — footer columns and styles
- `update_mass_times` — mass times schedule

**Media library**

- `list_media`, `get_media`, `list_media_folders` — browse files
- `create_media_upload_link` → open `uploadUrl` → `get_media_upload` — **local files** (PDF/image, max 10 MB). Do not send file bytes through MCP.
- `upload_media`, `upload_media_batch` — `sourceUrl` only (server-side fetch, ≤10 MB) for files already on the public web
- `update_media`, `delete_media` — metadata and removal

Folders: `pictures-root` (images), `documents-root` (PDFs), `unused-pictures` (staging). Use returned `downloadUrl` in module configs.

**Local file upload (browser link)**

MCP is hosted on Vercel. Tool calls cannot carry file bytes (JSON body ~4.5 MB, and clients often truncate base64). For a file on disk:

1. `create_media_upload_link` with `folderId` (`documents-root` or `pictures-root`)
2. Open the returned `uploadUrl` in a browser (or Playwright). Choose a file and click **Upload**.
3. `get_media_upload` with the same `uploadId` — when `status` is `complete`, use `media.downloadUrl` / `media.id`

If the file is already on the public web, use `upload_media` with `sourceUrl` instead.

**Bulletins**

- `list_bulletins`, `create_bulletin`, `delete_bulletin`
- `send_bulletin_email` — same send as the admin Send button (`buildBulletinCampaign` then `sendCampaign` / `sendCampaignTest`). Inputs: `bulletin_id` (required), `dry_run` (default `true`), `test_recipient` (optional; one address only), `force` (default `false`). A dry run returns `{ status: "dry_run", subject, body, recipientCount }` and sends nothing. `test_recipient` sends only to that address. A full-list send runs only when `dry_run` is `false`, `test_recipient` is omitted, and `BULLETIN_EMAIL_MCP_LIST_SEND_ENABLED` is exactly `true` (unset or any other value refuses with `list_send_disabled`). If a campaign for that bulletin is `sending` or `sent`, the list send returns `already_sent` with the existing campaign id and status unless `force` is `true`. Dry runs and test sends skip that guard. `create_bulletin` does not send email.
- `get_bulletin_email_status` — campaigns for `bulletin_id` (id, status, sentAt, recipientCount, messageId when stored), newest first, with no recipient addresses.
- Workflow: set page `pageType: "bulletins"` → `create_media_upload_link` (local PDF) or `upload_media` with `sourceUrl` (`folderId: "documents-root"`) → `create_bulletin` → `publish_page` if needed
- Admins can also upload, preview, and delete bulletins in the builder under **Admin → Bulletins** (`/builder/admin/bulletins`), independent of the public bulletins page

**Admin documentation**

- `get_admin_documentation`, `save_admin_documentation`, `upsert_admin_documentation_note`, `delete_admin_documentation_note`
- Shared operational notes for admins (domain registrar, hosting account, where passwords are kept, etc.). Editable in the builder under **Admin → Documentation**.
- Workflow: `get_admin_documentation` before operational changes → `upsert_admin_documentation_note` to add a fact → `save_admin_documentation` to reorder the full list

**Audit log**

- Immutable `auditEvents` collection records admin create/update/delete/publish actions with actor (`uid`, `email`, `role`), timestamp, source (`ui` | `mcp` | `api`), resource, optional builder context, and full before/after snapshots in `auditEvents/{id}/snapshots/{before|after}`.
- Browse in the builder under **Admin → Audit Log**, or via `GET /api/admin/audit` and `GET /api/admin/audit/{eventId}`.
- Server mutations log through `src/lib/audit/record.server.js` (`lib/cms/*`, API routes). Builder UI logs through `POST /api/admin/audit` after each Firestore write (no client write to `auditEvents`).

**Discovery**

- `get_builder_capabilities` — module types, layouts, region rules, `moduleConfigSchemas`, design playbooks
- `get_site_summary` — quick overview of pages, nav, and design
- `search_site_content` — find text across all pages, modules, settings, bulletins, media, and admin documentation notes

**Site content search**

Use `search_site_content` with `{ query: "Jane Doe" }` to find names, events, or phrases anywhere on the site. Results include `source`, `snippet`, `pageTitle`, `moduleType`, `field`, and `builderUrl` for editing. Also available in the builder via **Search** (⌘K / Ctrl+K) or `GET /api/admin/search?q=...`.

**Module types**

`text`, `links`, `buttons`, `image`, `gallery`, `photo_albums`, `slideshow`, `feature_tiles`, `carousel`, `video`, `zoom`, `mass_times`, `daily_readings`, `prayer_intentions`, `calendar`, `documents`, `people`, `form`, `embed`, `facebook`, `google_maps`, `instagram`, `rss`

**Buttons module**

Config shape: `{ items: [{ label, href }] }`. No section title. Use sitemap paths (e.g. `/about`) or full URLs for `href`.

**Documents module**

Config shape: `{ title, items: [{ label, url }] }`. Items use `url` (not `href`).

1. `add_module` with `type: "documents"`
2. Upload PDF via `create_media_upload_link` (local file) or `upload_media` with `sourceUrl` (`folderId: "documents-root"`)
3. `get_media_upload` if you used a link; then `update_module` with `config: { title, items: [{ label, url: downloadUrl }] }`
4. `publish_page`

**Slideshow module (hero)**

Config shape: `{ slides: [{ src, alt, caption, title, subtitle, ctaLabel, ctaHref, objectPositionByViewport }] }`.

Place in the `features` region. Set `src` to `downloadUrl` from `get_media_upload` or `upload_media`.

Per-slide `objectPositionByViewport` controls image crop on different screen sizes: `{ mobile, tablet, desktop }` each set to a 9-point preset (`top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom`, `bottom-right`). Unset viewports fall back: tablet → mobile, desktop → tablet → mobile (default `center`).

**Social media (global)**

Config shape on `site/config`: `{ showInHeader, showInFooter, items: [{ platform, url }] }`. Platforms: `facebook`, `instagram`, `youtube`, `x`. Use `update_site_settings` with a `socialMedia` object.

**Forms module**

Config shape: `{ formId, title, description, submitLabel, successMessage, notificationEmails, fields: [{ id, type, label, ... }] }`.

Field types: `heading`, `paragraph`, `text`, `email`, `phone`, `textarea`, `select`, `radio`, `checkbox`, `date`, `file`.

1. `add_module` with `type: "form"`
2. `update_module` with fields and `notificationEmails` (Mailgun recipients)
3. `publish_page` — public submissions go to `POST /api/forms/submit` with `formId`

Email notifications require Mailgun, which is optional and configured in the app under **Admin → Email** (alias + API key, stored in `integrations/mailgun`). `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, and `MAILGUN_FROM` still work as a fallback. Without Mailgun, submissions are saved but no email is sent. Delivery status (delivered, opened, clicked, failed) is recorded in `emailMessages` / `emailEvents` from `POST /api/mailgun/webhook/[token]`.

**Prayer intentions module**

Config shape: `{ moduleInstanceId, title, description, submitLabel, notificationEmails }`. Fixed fields: intention (required); name, email, and phone are optional behind a closed accordion for anonymous submissions. Public success message is always `Thank you.` (not configurable) so moderation outcome is never revealed.

1. `add_module` with `type: "prayer_intentions"` (Catholic category)
2. `update_module` with intro copy / notification emails
3. `publish_page` — public submissions go to `POST /api/prayer-intentions/submit`
4. Gemini moderates each submission (`GOOGLE_AI_API_KEY`); spam / non-prayer / negative-impact entries are stored as `rejected` for Admin audit; others are `approved`
5. Review under **Admin → Prayer Intentions** (`/builder/admin/prayer-intentions`); configure prayer group emails and send weekly digests (Vercel cron Monday 15:00 UTC, or Send digest now)
6. `export_prayer_intentions` with `dateFrom` and `dateTo` (`YYYY-MM-DD`, inclusive) returns a short-lived `downloadUrl` for an Excel workbook of intentions in that range (optional `status`: `approved` or `rejected`, optional `groupId`). Fetch `downloadUrl` to save the `.xlsx`. The link expires in about 15 minutes. The tool response does not include the file bytes.

**Donation pages**

1. `add_nav_page` or use existing page
2. `update_page` with `pageType: "donation"` and optional `donationConfig` (`title`, `description`, `funds`, `presetAmountsCents`, `comments`)
3. `publish_page`

**Password-protected pages**

Shared password gate (no login). Live page fields: `passwordProtected`, `passwordHash` (never set plaintext via `update_page`).

1. Create a page (optional sitemap **Secure Page** tile for SEO labeling)
2. In Builder → **Page Settings**, turn **Password protected** on and set a password
3. Publish the page — visitors see a password form; unlock uses `POST /api/pages/unlock` then loads content via `GET /api/pages/unlocked-view` (httpOnly cookie, 30 days). The public page RSC stays static (no `cookies()`), avoiding `DYNAMIC_SERVER_USAGE`.
4. Home page cannot be password protected; robots disallow password-protected paths

**Site analytics**

First-party analytics for public parish pages (alongside optional Firebase Analytics). Data is stored in Firestore `analyticsEvents` (page views, engagement) and `analyticsHeatmapRollups` (click/scroll heatmaps).

- `get_site_analytics` — site-wide report for a date range (`dateFrom`, `dateTo`, optional `pagePath`)
- `get_page_analytics` — per-page report (`dateFrom`, `dateTo`, plus `pagePath` or `pageId`)
- `get_page_heatmap` — per-page click/tap and scroll-depth heatmap (`dateFrom`, `dateTo`, plus `pagePath` or `pageId`, optional `deviceType`: `mobile`, `tablet`, or `desktop`)

Reports include page views, visitors, sessions, bounce rate, average engagement, daily trend, top pages, referrers, traffic sources, devices, browsers, and countries. Builder UI: **Analytics** tab.

Heatmap responses include `totalClicks`, `totalSessions`, `clicks` (grid cells with `xPercent`/`yPercent`), `scrollBuckets` (depth reached per 10% step), and `hotspots` (top tap areas with verbal labels like `upper-right`). Coordinates are document-relative percentages, not pixel-perfect element IDs. The builder heatmap viewer overlays data on a live iframe of the published page.

**Full-site design playbook**

1. `get_site_summary` + `list_pages` + `get_nav_tree`
2. `list_design_themes` → `apply_design_theme` (optional color/font overrides)
3. `update_site_settings`, `update_header_config`, `update_footer_config`, `update_mass_times`
4. `add_nav_page` for each section
5. Per page: `upload_media_batch` → `add_modules_batch` → `update_module` for fine-tuning
6. `publish_all_pages`

Prefer MCP tools when the user wants site content or design changed from Cursor.
