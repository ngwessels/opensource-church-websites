# Passkeys, security keys, and authenticator apps

Parish sites can offer WebAuthn sign-in with synced passkeys (Apple, Google, 1Password, and similar) and roaming hardware security keys such as a YubiKey 5 NFC. Users can also enroll an authenticator app that produces RFC 6238 6-digit, 30-second TOTP codes.

Until a user registers a passkey/security key or enables TOTP, email/password and Google sign-in stay unchanged. After at least one of those factors is enrolled, those methods become the first factor only: the server requires a passkey assertion, a live authenticator code, or a one-time recovery code before Builder pages, donor account APIs, OAuth consent, Firestore staff data, and Storage admin writes succeed. Direct **Sign in with a passkey or security key** already proves the WebAuthn factor and does not prompt again.

A raw Firebase ID token from email/password or Google is not enough. Step-up is recorded server-side against that token's `auth_time`, and Firestore/Storage rules plus Admin API helpers enforce it. Client-only redirects cannot skip the check.

Firebase SMS multi-factor authentication still runs first when it is enrolled. Passkey step-up runs after Firebase has issued the ID token.

After a successful primary passkey assertion, the server mints a Firebase custom token and a one-time step-up grant. The browser calls `signInWithCustomToken`, then redeems the grant so the new session is marked verified.

## Configuration

Each deployed site is its own relying party. Set the public URLs for that parish:

- `NEXT_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_APP_URL`
- Firestore `site/config.canonicalDomain`

Those values, plus the matching `www` / apex companion host, form the origin allowlist. Local development also allows `http://localhost:3000` and `http://127.0.0.1:3000`.

Optional:

- `WEBAUTHN_ALLOWED_ORIGINS` — extra comma-separated origins
- `WEBAUTHN_RP_NAME` — fallback display name when site config has no name

The server **rejects** requests whose `Origin` is not on that allowlist. It does not add arbitrary `Host` or forwarded hosts to the allowlist.

Firebase App Hosting (Cloud Run + Envoy) and Cloudflare may present a backend `Host` such as `*.a.run.app` or `*.hosted.app`, or a bind address such as `0.0.0.0`, while the browser `Origin` is the public parish domain. Those proxy hop values are ignored after `Origin` is allowlisted. `x-forwarded-host` is used when `Origin` is absent and the forwarded name is a public host. A public `Host` or `x-forwarded-host` that is not the ceremony host is still rejected. `clientDataJSON.origin` must still match the ceremony origin.

### Relying party IDs

`rpID` is the site hostname with a leading `www.` removed, so `https://www.visitationfg.org` and `https://visitationfg.org` share `visitationfg.org`. Examples:

| Site | Typical origin | rpID |
| --- | --- | --- |
| Visitation | `https://www.visitationfg.org` | `visitationfg.org` |
| St. Edward | `https://stedwardnp.org` | `stedwardnp.org` |
| SFA Roy | `https://sfaroyparish.org` | `sfaroyparish.org` |
| St. Mary Vernonia | `https://stmaryvernonia.org` | `stmaryvernonia.org` |
| VCS Knights | `https://vcsknights.org` | `vcsknights.org` |
| Local | `http://localhost:3000` | `localhost` |

A credential registered on one parish domain cannot be used on another parish domain.

## Passkeys vs security keys

Registration asks for a **resident / discoverable** credential (`residentKey: "required"`). Sign-in is usernameless: login options omit `allowCredentials`, so the ceremony does not reveal whether an account exists.

- **Passkeys** sync through the platform or a password manager.
- **Security keys** stay on the device (USB, NFC, or Lightning). Register a spare key.

Users manage keys under **Builder → Account**, or **Give → Account security** for donor accounts. They can add a nickname and remove a key. Management APIs require a Firebase ID token, a completed step-up when keys are already registered, and only operate on the signed-in user's credentials.

## Authenticator app (TOTP)

Enrollment lives under **Builder → Account** and **Give → Account security**. The server generates the secret, returns a QR code plus Base32 key and `otpauth://` URI labeled with the parish name and user email, and activates TOTP only after a live 6-digit code is verified. Secrets stay in Admin SDK-only `totpSecrets/{uid}` documents. Verification accepts the current step and one step of clock skew, and rejects reuse of an already-accepted time step (`lastUsedStep`).

If both a passkey/security key and TOTP are enrolled, the login challenge lets the user choose either method or a recovery code. If only TOTP is enrolled, the challenge asks for the authenticator code first.

## Second factor, recovery, and lockout

- Register more than one key, and keep recovery codes with any authenticator app. Any enrolled factor can complete step-up.
- The first successful passkey registration or TOTP enrollment issues eight one-time recovery codes if the user does not already have unused codes. Store them offline. Codes can be regenerated from the account page after step-up.
- If a user loses every key, authenticator, **and** recovery code, another admin can use **Admin → Users → Reset second factors**. That revokes the locked-out user's passkeys and TOTP so email/Google sign-in works again. An admin cannot reset their own factors this way.
- If the only admin is locked out, use a recovery code, or recover the Firebase project from the console and delete that user's `webauthnCredentials` and `totpSecrets` documents, then set `users/{uid}.webauthnRequired` and `users/{uid}.secondFactorRequired` to `false`.

## Firestore

Collections (Admin SDK only; client rules deny read/write):

- `webauthnCredentials` — document ID is the credential ID. Stores `uid`, COSE public key as a base64url string, COSE `alg`, sign count, nickname, and rpID. ML-DSA public keys are 1.3–2.6 KB and fit in a Firestore string field.
- `webauthnChallenges` — single-use challenges with a 5-minute TTL. Consume runs in a transaction so replay fails closed.
- `webauthnSessions/{uid}/auths/{authTime}` — step-up records bound to a Firebase `auth_time`.
- `webauthnStepUpGrants` — one-time grants issued after primary passkey login.
- `webauthnRecovery/{uid}` — SHA-256 hashes of unused recovery codes shared by passkeys and TOTP.
- `totpSecrets/{uid}` — TOTP secret, pending enrollment secret, and `lastUsedStep`. Admin SDK only.
- `users/{uid}.webauthnRequired` / `users/{uid}.secondFactorRequired` — Admin SDK flags used by Firestore and Storage rules. Either flag being true requires a matching step-up session.

Listing a user's keys queries `webauthnCredentials` by `uid`. That is a single-field query and does not need a composite index in `firestore.indexes.json`. No new indexes or IAM roles are required.

Redeploy Firestore **and** Storage rules after pulling this change:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules,storage
```

## Algorithms and Node runtime

The relying party always understands:

| COSE alg | Name |
| --- | --- |
| `-48` | ML-DSA-44 (post-quantum) |
| `-49` | ML-DSA-65 (post-quantum) |
| `-7` | ES256 |
| `-8` | EdDSA (Ed25519) |

Advertisement depends on the runtime:

- **Node 24.7+ with OpenSSL 3.5+** — native ML-DSA is available. Registration advertises `-48`, `-49`, `-7`, `-8` in that order, and assertions are verified with Node `crypto`.
- **Older Node (including current Node 20/22 App Hosting and typical Vercel defaults)** — registration advertises `-7` and `-8` only. ML-DSA remains in config, storage, and verification code. A stored ML-DSA credential cannot complete login until the runtime can verify it.

This repository does not pin a Node engine in `package.json`. README still supports Node 20+. Existing Firebase App Hosting and Vercel deployments keep working with classical passkeys.

To enable **live** ML-DSA verification, upgrade the host runtime to Node 24.7 or newer (OpenSSL 3.5+). Confirm with:

```bash
node -e "require('crypto').generateKeyPairSync('ml-dsa-44'); console.log('ML-DSA available')"
```

Until that upgrade, leave the host on its current Node version. Classical ES256/EdDSA passkeys continue to work.

ES256 assertion signatures from browsers and security keys are ASN.1 DER `Ecdsa-Sig-Value` blobs, matching CTAP/WebAuthn. The relying party verifies that DER form and also accepts IEEE P1363 (raw `r||s`) if a client sends it. EdDSA and ML-DSA signatures stay in their native raw encodings.

## Browser support

The login button needs `window.PublicKeyCredential`. Cancelled, timed-out, and unsupported ceremonies show a short error and leave email/Google sign-in available.
