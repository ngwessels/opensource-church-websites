# Developer Guide

Technical reference for running, developing, and maintaining Open Source Church Websites locally. For production deployment instructions aimed at parish staff, see [README.md](README.md).

## Prerequisites

- Node.js 20+
- npm
- A [Firebase](https://console.firebase.google.com/) project
- A [Stripe](https://dashboard.stripe.com/) account (optional — for donations)

## Local development

```bash
npm install
cp .env.example .env.local
# Fill in Firebase credentials (and Stripe if testing donations)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Sign up at `/signup` — the **first** user becomes admin and bootstraps the site with a Home page. After that, public signup is closed; additional users must be invited by an admin (Builder → Admin → Admin Users).

Builder: [http://localhost:3000/builder/edit](http://localhost:3000/builder/edit) (admin role required)

**Security:** Deploy Firestore and Storage rules before going to production (see [README.md — Step 3](README.md#step-3--deploy-security-rules-required)). CMS data is writable only by users with the `admin` role in Firestore `users/{uid}`.

## Environment variables

Copy [`.env.example`](.env.example) to `.env.local` and fill in values.

| Variable | Required locally | Notes |
|----------|------------------|-------|
| `NEXT_PUBLIC_FIREBASE_*` (6 vars) | Yes | From Firebase Console → Project settings → Your apps |
| `FIREBASE_ADMIN_*` (3 vars) | Yes | Service account JSON; required for server routes and MCP |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL` | Yes | Use `http://localhost:3000` locally |
| `STRIPE_*` | No | For testing `/give` |
| `MAILGUN_*` | No | Email fallback. Preferred setup is Builder → Admin → Email (stored in Firestore `integrations/mailgun`) |
| `NEXT_PUBLIC_RECAPTCHA_*`, `RECAPTCHA_SECRET_KEY` | No | Bot protection |
| `MCP_OAUTH_COOKIE_SECRET` | No | Cursor MCP OAuth login |
| `CRON_SECRET` | No | Vercel cron auth for `/api/cron/*` routes |
| `CONTENT_WEBHOOK_URL` | No | Outbound content-change webhook. If this or the secret is empty, nothing is sent |
| `CONTENT_WEBHOOK_SECRET` | No | HMAC key for `CONTENT_WEBHOOK_URL`. Name only; do not commit the value |

## Content-change webhooks

`recordAuditEvent` notifies `CONTENT_WEBHOOK_URL` after an audit event is stored. Delivery is fire-and-forget: failures are logged without the signing secret or the request body, and they do not fail the audited write. There is no per-site settings override; each deployment is single-tenant and reads only these two environment variables. A settings-doc override can be added later.

The JSON body is an allowlist: `id`, `type` (`content.<entity>.<action>`), `entity`, `collection`, `docId`, `action`, `source` (`ui`, `mcp`, or `api`), optional `toolName`, `occurredAt`, and `actorUid`. Document bodies, names, and email addresses are not included.

Headers:

| Header | Value |
|--------|--------|
| `Content-Type` | `application/json` |
| `X-Church-Webhook-Timestamp` | Unix time in seconds |
| `X-Church-Webhook-Signature` | `v1=<hex>` HMAC-SHA256 of `${timestamp}.${rawBody}` using `CONTENT_WEBHOOK_SECRET` |
| `X-Church-Webhook-Id` | Delivery id, stable across retries |

Receivers should reject timestamps older or newer than 300 seconds and compare the signature with a timing-safe equality check. `verifyWebhookSignature` in `src/lib/webhooks/emit.js` does both.

```js
import { createHmac, timingSafeEqual } from "node:crypto";

function verify(secret, timestamp, rawBody, signature) {
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(Number(timestamp)) || age > 300) return false;
  const expected = `v1=${createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")}`;
  const actual = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (actual.length !== expectedBuf.length) return false;
  return timingSafeEqual(actual, expectedBuf);
}
```

## Firebase setup (local / advanced)

1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. Register a **Web app** and copy config into `.env.local` (`NEXT_PUBLIC_FIREBASE_*`).
3. Enable **Authentication** (Email/Password + Google), **Cloud Firestore**, and **Storage**.
4. Create a **service account** and add `FIREBASE_ADMIN_*` credentials (escape newlines in private key as `\n`).
5. Deploy security rules:

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use --add YOUR_PROJECT_ID
npx -y firebase-tools@latest deploy --only firestore:rules,storage
```

If you previously had open/temporary rules and unauthorized accounts gained admin access, demote them in Firestore (`users/{uid}.role = "member"`) before or after deploying.

### SMS multi-factor authentication (optional)

To allow users to enroll in SMS two-factor authentication:

- **Authentication → Sign-in method → Phone** — enable (used for MFA SMS codes, not primary phone sign-in)
- **Authentication → Sign-in method → Advanced → SMS Multi-factor Authentication** — enable
- **Authentication → Settings → Authorized domains** — add `127.0.0.1` and your production domain

**Local dev:** Phone MFA does **not** work on `http://localhost:3000`. Use `http://127.0.0.1:3000` instead, or add [test phone numbers](https://firebase.google.com/docs/auth/web/phone-auth#test-with-fictional-phone-numbers) in the Firebase Console.

## Firestore schema (single-tenant)

Each deployment is a single parish. Data lives in one Firebase project.

| Collection | Purpose |
|------------|---------|
| `site/config` | Site name, design, mass times, domain |
| `navNodes/{id}` | Sitemap navigation (unlimited) |
| `pages/{id}` | Page content and modules |
| `media/{id}` | File metadata |
| `mediaFolders/{id}` | File folders |
| `users/{uid}` | Admin, finance, member, and donor roles |
| `donations/{id}` | Stripe donation records |
| `subscriptions/{id}` | Active recurring gift state (synced from Stripe webhooks) |
| `formSubmissions/{id}` | CMS form responses |
| `integrations/mailgun` | Mailgun alias, API key, webhook state, and the optional inbound forwarding route — server-only, closed to all clients in `firestore.rules` |
| `emailMessages/{id}` | One record per sent email, keyed by Mailgun message id, with its latest delivery status |
| `emailEvents/{id}` | Individual Mailgun events (delivered, opened, clicked, failed, …) |
| `emailSubscribers/{email}` | Emailing list members, keyed by address, with status and unsubscribe token |
| `emailCampaigns/{id}` | One record per send to the list, with recipient counts and Mailgun batch ids |

## Donor accounts (My Giving)

Parishioners can create a **donor account** separate from staff builder access:

- Sign up / sign in: `/give/account/signup`, `/give/account/login`
- Portal: `/give/account` — donation history, cancel/edit recurring gifts, update card

Staff signup at `/signup` remains first-user / invite-only. Donor signup is always open.

When a donor signs in, past gifts with the same email are linked automatically (`donorUid`, `stripeCustomerIds`).

### Stripe setup for donor self-service

1. Enable **Customer Portal** in the Stripe Dashboard (payment method updates).
2. Configure webhook events on `/api/stripe/webhook`:
   - `checkout.session.completed`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`

Recurring amount/frequency changes use the Stripe Subscriptions API (dynamic Price creation per update). Deploy Firestore indexes (`firestore.indexes.json`) for donor portal queries.

## Stripe (local webhook testing)

Forward Stripe webhooks to your local server:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the webhook signing secret into `STRIPE_WEBHOOK_SECRET` in `.env.local`. Test donations at `/give`.

Configure your Stripe webhook endpoint to listen for `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, and subscription lifecycle events (`customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`).

Prefer a restricted API key (`rk_test_...`) for `STRIPE_SECRET_KEY` in development.

## Mailgun (optional email)

Mailgun is configured in the app at **Builder → Admin → Email** (alias + API key), stored in `integrations/mailgun`, and read server-side only. `MAILGUN_API_KEY` / `MAILGUN_DOMAIN` / `MAILGUN_FROM` remain supported as a fallback when nothing is saved in the Builder.

`BULLETIN_EMAIL_MCP_LIST_SEND_ENABLED` must be the string `true` before the MCP tool `send_bulletin_email` may email the subscriber list. Leave it unset to keep list sends disabled. Dry runs and single-address test sends do not read this flag. The admin Send button does not read it either.

- `src/lib/mailgun/settings.js` — alias parsing, settings normalization, and config resolution (settings win over env). Pure and unit-tested.
- `src/lib/mailgun/send.server.js` — the single outbound transport; records each send in `emailMessages`.
- `src/lib/mailgun/events.js` — webhook payload normalization and the status fold (`delivered` → `opened` → `clicked`, failures win). Pure and unit-tested.
- `src/lib/mailgun/webhooks.server.js` — registers the delivery webhooks with Mailgun over its API.
- `src/lib/mailgun/forwarding.js` — the optional forward-to mailbox: route expression, description tag, and the create/update/delete/none plan. Pure and unit-tested.
- `src/lib/mailgun/forwarding.server.js` — applies that plan through the Mailgun Routes API (`/v3/routes`).
- `POST /api/mailgun/webhook/[token]` — inbound events. The token is a per-site secret generated on save; supplying a signing key additionally verifies Mailgun's payload signature.

Forwarding is a Mailgun **route**, not an app endpoint: mail never touches the site. Saving a `forwardTo` address upserts one account-level route with expression `match_recipient(".*@<sending domain>")`, priority 10, and a single `forward("<address>")` action — no `stop()`, so any route an operator added by hand still runs. The route is identified by its description (`church-website-forward:<domain>`), so a lost route id is reclaimed instead of duplicated, and `integrations/mailgun.inboundRoute` holds `{ id, expression, forwardTo, updatedAt, lastError }`. Clearing the address deletes the route; disconnecting Mailgun deletes it along with the webhooks. Mailgun failures are reported and stored in `inboundRoute.lastError` rather than thrown, so saving settings never fails because of forwarding.

Local webhook testing needs a public URL, e.g. `cloudflared tunnel --url http://localhost:3000`, with `NEXT_PUBLIC_SITE_URL` set to the tunnel origin before saving settings so the registered webhook points at it.

## Emailing list

**Builder → Admin → Email List** keeps the parish subscriber list and sends rich messages to it. List management works without Mailgun; sending is disabled until Mailgun is connected.

- `src/lib/email-list/schema.js` — address parsing, subscriber/campaign normalization, batching, and send validation. Pure and unit-tested.
- `src/lib/email-list/html.js` — HTML allowlist, plain-text alternative, and the email shell with the unsubscribe footer. Pure and unit-tested.
- `src/lib/email-list/subscribers.server.js` — list CRUD and token-based unsubscribes. Every write goes through the Admin SDK; `emailSubscribers` is read-only for clients.
- `src/lib/email-list/campaigns.server.js` — renders the message, downloads attachments (10 MB total cap), sends in batches, and records the campaign.
- `src/lib/email-list/bulletin-email.server.js` — composes the bulletin email offered after a bulletin upload.
- `src/lib/mailgun/bulk.server.js` — multipart Mailgun send with attachments and `recipient-variables`, so one call covers up to 900 addresses and each gets a personal unsubscribe link plus `List-Unsubscribe` headers.
- `GET/POST /api/email-list/unsubscribe` — public. GET renders a confirmation page (scanners cannot opt people out); POST handles that form and RFC 8058 one-click unsubscribe.

Sends appear in `emailMessages` under the kinds `list_campaign` and `bulletin_campaign`, so Admin → Email shows their delivery status alongside every other email.

## reCAPTCHA v3 (local)

1. Register a **reCAPTCHA v3** site at [Google reCAPTCHA Admin](https://www.google.com/recaptcha/admin).
2. Add domains: `localhost`, `127.0.0.1`, and your production domain.
3. Set `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` and `RECAPTCHA_SECRET_KEY` in `.env.local`.
4. Optionally tune `RECAPTCHA_SCORE_THRESHOLD` (default `0.5`; higher is stricter).

When both keys are unset, donations and forms work without verification.

## MCP OAuth (Cursor integration)

Enables OAuth-based login for Cursor MCP clients (no API keys to copy).

Generate a cookie secret:

```bash
openssl rand -base64 32
```

Set in `.env.local`:

| Variable | Purpose |
|----------|---------|
| `MCP_OAUTH_COOKIE_SECRET` | Signs OAuth session cookies |
| `MCP_OAUTH_ACCESS_TOKEN_TTL_SECONDS` | Default `3600` |
| `MCP_OAUTH_REFRESH_TOKEN_TTL_SECONDS` | Default `2592000` (30 days) |
| `MCP_OAUTH_CODE_TTL_SECONDS` | Default `600` |

Requires `FIREBASE_ADMIN_*` on the server. On Firebase App Hosting, uncomment the MCP block in [`apphosting.yaml`](apphosting.yaml) and create the `mcpOauthCookieSecret` secret.

See [AGENTS.md](AGENTS.md) for MCP tool capabilities.

## Project structure

```
src/
├── app/
│   ├── (public)/[[...slug]]/   # Public church site
│   ├── (builder)/builder/      # Edit, Design, Files, Admin, Site Map
│   ├── (auth)/                 # Login / signup
│   └── api/                    # Stripe, forms, MCP, auth, etc.
├── components/
│   ├── builder/                # Builder shell, toolbar, modules drawer
│   ├── sitemap/                # Drag-and-drop sitemap editor
│   ├── design/                 # Theme and color editors
│   ├── files/                  # Media library
│   ├── admin/                  # Admin tabs
│   └── modules/                # Page content modules
├── hooks/
└── lib/                        # Firebase, Stripe, sitemap, media, calendar
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server (webpack) |
| `npm run dev:turbo` | Start dev server (Turbopack) |
| `npm run dev:clean` | Clear `.next` cache and start dev |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests |
| `npm run import:bulletins` | Import bulletins from eCatholic scrape data |
| `npm run import:bulletins:dry` | Dry-run bulletin import |

## Production deployment

Parish deployment guides (Vercel and Firebase App Hosting) are in [README.md](README.md).

Key technical notes:

- **Vercel:** All variables from `.env.example` including `FIREBASE_ADMIN_*`. [`vercel.json`](vercel.json) sets longer timeouts for MCP routes.
- **Firebase App Hosting:** Secrets via [`apphosting.yaml`](apphosting.yaml) and Cloud Secret Manager. `FIREBASE_ADMIN_*` optional (ADC). **Do not** duplicate those variables as plaintext in the Firebase Console — Console overrides win, and the preparer step logs resolved values in Cloud Build (`Final app hosting schema`). Keep server secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MCP_OAUTH_COOKIE_SECRET`, `RECAPTCHA_SECRET_KEY`, Mailgun, etc.) on `RUNTIME` only in `apphosting.yaml`.
- Set `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_APP_URL` to the canonical production domain.
- Stripe webhook: `https://yourdomain.org/api/stripe/webhook`
- Mailgun webhook: `https://yourdomain.org/api/mailgun/webhook/<secret>` — registered automatically when Mailgun is connected in Builder → Admin → Email. After a domain change, re-register from that tab.

## Contributing

See [AGENTS.md](AGENTS.md) for AI assistant and MCP tooling conventions used in this repository.

## License

MIT — see [LICENSE](LICENSE).
