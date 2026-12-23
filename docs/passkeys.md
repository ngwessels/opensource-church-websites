# Passkeys and security keys

Parish sites can offer optional WebAuthn sign-in with synced passkeys (Apple, Google, 1Password, and similar) and roaming hardware security keys such as a YubiKey 5 NFC. Email/password and Google sign-in stay unchanged.

After a successful assertion, the server mints a Firebase custom token. The browser calls `signInWithCustomToken`, so the rest of the app keeps using the existing Firebase ID-token session.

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
- **Security keys** stay on the device (USB, NFC, or Lightning). Keep a second key or email/Google as backup.

Users manage keys under **Builder → Account**, or **Give → Account security** for donor accounts. They can add a nickname and remove a key. Management APIs require a Firebase ID token and only operate on the signed-in user's credentials.

## Firestore

Collections (Admin SDK only; client rules deny read/write):

- `webauthnCredentials` — document ID is the credential ID. Stores `uid`, COSE public key as a base64url string, COSE `alg`, sign count, nickname, and rpID. ML-DSA public keys are 1.3–2.6 KB and fit in a Firestore string field.
- `webauthnChallenges` — single-use challenges with a 5-minute TTL. Consume runs in a transaction so replay fails closed.

Listing a user's keys queries `webauthnCredentials` by `uid`. That is a single-field query and does not need a composite index in `firestore.indexes.json`.

Redeploy Firestore rules after pulling this change:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules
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
