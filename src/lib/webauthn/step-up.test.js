import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { encodeCbor } from "./cbor.js";
import { encodeCosePublicKeyFromJwk } from "./cose.js";
import { sha256, toBase64Url } from "./encoding.js";
import { createMemoryWebAuthnStore } from "./memory-store.js";
import { createWebAuthnService } from "./service.js";
import {
  createMemoryStepUpStore,
  createStepUpController,
  hashRecoveryCode,
  isPasskeyStepUpRequired,
  isPasskeyStepUpSatisfied,
  normalizeRecoveryCode,
} from "./step-up.js";
import { COSE_ALG_ES256 } from "./algorithms.js";

const SITE = { name: "Visitation Parish", canonicalDomain: "https://www.visitationfg.org" };
const ENV = {
  NODE_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://www.visitationfg.org",
  NEXT_PUBLIC_APP_URL: "https://www.visitationfg.org",
};

function requestFor(origin) {
  return {
    headers: new Headers({
      origin,
      host: new URL(origin).host,
    }),
  };
}

function clientData({ type, challenge, origin }) {
  return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }), "utf8");
}

function authData({ rpId, flags, signCount, attested }) {
  const rpIdHash = sha256(rpId);
  const header = Buffer.alloc(37);
  rpIdHash.copy(header, 0);
  header[32] = flags;
  header.writeUInt32BE(signCount, 33);
  if (!attested) return header;
  const credId = attested.credentialId;
  const credIdLen = Buffer.alloc(2);
  credIdLen.writeUInt16BE(credId.length, 0);
  return Buffer.concat([header, Buffer.alloc(16), credIdLen, credId, attested.coseKey]);
}

function makeEs256() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  return {
    alg: COSE_ALG_ES256,
    privateKey,
    coseKey: encodeCosePublicKeyFromJwk(jwk, COSE_ALG_ES256),
    sign(data) {
      return sign("SHA256", data, privateKey);
    },
  };
}

async function registerCredential(service, { uid, origin, rpId, key }) {
  const request = requestFor(origin);
  const options = await service.createRegistrationOptions({
    request,
    siteConfig: SITE,
    uid,
    email: `${uid}@example.org`,
    displayName: uid,
  });
  const credentialId = Buffer.alloc(32, 7);
  Buffer.from(`cred-${uid}`).copy(credentialId);
  const attestationObject = encodeCbor(
    new Map([
      ["fmt", "none"],
      ["attStmt", new Map()],
      [
        "authData",
        authData({
          rpId,
          flags: 0x41,
          signCount: 0,
          attested: { credentialId, coseKey: key.coseKey },
        }),
      ],
    ]),
  );
  const body = {
    challenge: options.challenge,
    rawId: toBase64Url(credentialId),
    response: {
      clientDataJSON: toBase64Url(
        clientData({ type: "webauthn.create", challenge: options.challenge, origin }),
      ),
      attestationObject: toBase64Url(attestationObject),
      transports: ["usb"],
    },
  };
  await service.verifyRegistration({ request, siteConfig: SITE, uid, body });
  return { credentialId: toBase64Url(credentialId), request };
}

async function assertStepUp(service, { uid, origin, rpId, key, credentialId, signCount = 1 }) {
  const request = requestFor(origin);
  const options = await service.createStepUpOptions({ request, siteConfig: SITE, uid });
  assert.equal(options.allowCredentials.length, 1);
  const authenticatorData = authData({ rpId, flags: 0x01, signCount });
  const client = clientData({ type: "webauthn.get", challenge: options.challenge, origin });
  const signature = key.sign(Buffer.concat([authenticatorData, sha256(client)]));
  const body = {
    challenge: options.challenge,
    rawId: credentialId,
    response: {
      clientDataJSON: toBase64Url(client),
      authenticatorData: toBase64Url(authenticatorData),
      signature: toBase64Url(signature),
    },
  };
  const result = await service.verifyStepUp({ request, siteConfig: SITE, uid, body });
  return { options, body, result };
}

describe("Passkey step-up policy", () => {
  it("does not require a second factor when no credentials are registered", () => {
    assert.equal(isPasskeyStepUpRequired(0), false);
    assert.equal(isPasskeyStepUpSatisfied({ credentialCount: 0, sessionExists: false }), true);
  });

  it("requires a matching session once a credential exists", () => {
    assert.equal(isPasskeyStepUpRequired(1), true);
    assert.equal(isPasskeyStepUpSatisfied({ credentialCount: 1, sessionExists: false }), false);
    assert.equal(isPasskeyStepUpSatisfied({ credentialCount: 2, sessionExists: true }), true);
  });

  it("rejects a raw password session until step-up is recorded for that auth_time", async () => {
    const credentialStore = createMemoryWebAuthnStore();
    const stepUpStore = createMemoryStepUpStore();
    const controller = createStepUpController({ credentialStore, stepUpStore });
    await credentialStore.saveCredential({
      credentialId: "cred-1",
      uid: "admin-1",
      publicKey: "pk",
      alg: -7,
    });

    const before = await controller.getStatus("admin-1", 1000);
    assert.equal(before.required, true);
    assert.equal(before.satisfied, false);
    await assert.rejects(() => controller.assertSatisfied("admin-1", 1000), /passkey_step_up_required/);

    await controller.recordSession({ uid: "admin-1", authTime: 1000, method: "passkey" });
    const after = await controller.getStatus("admin-1", 1000);
    assert.equal(after.satisfied, true);

    const laterLogin = await controller.getStatus("admin-1", 2000);
    assert.equal(laterLogin.satisfied, false);
    await assert.rejects(() => controller.assertSatisfied("admin-1", 2000), /passkey_step_up_required/);
  });

  it("lets a password-only user keep signing in with no session record", async () => {
    const controller = createStepUpController({
      credentialStore: createMemoryWebAuthnStore(),
      stepUpStore: createMemoryStepUpStore(),
    });
    const status = await controller.getStatus("member-1", 111);
    assert.equal(status.required, false);
    assert.equal(status.satisfied, true);
    assert.equal(status.credentialCount, 0);
    assert.equal(status.totpEnabled, false);
    await controller.assertSatisfied("member-1", 111);
  });
});

describe("Passkey login grant", () => {
  it("binds a one-time grant to the uid and current auth_time", async () => {
    const controller = createStepUpController({
      credentialStore: createMemoryWebAuthnStore(),
      stepUpStore: createMemoryStepUpStore(),
    });
    const grant = await controller.issueLoginGrant("admin-1");
    await assert.rejects(
      () => controller.completeLoginGrant({ uid: "other", authTime: 50, grantId: grant.grantId }),
      /grant_user_mismatch/,
    );

    const grant2 = await controller.issueLoginGrant("admin-1");
    await controller.completeLoginGrant({ uid: "admin-1", authTime: 50, grantId: grant2.grantId });
    await controller.assertSatisfied("admin-1", 50);
    await assert.rejects(
      () => controller.completeLoginGrant({ uid: "admin-1", authTime: 51, grantId: grant2.grantId }),
      /grant_invalid/,
    );
  });
});

describe("Recovery codes", () => {
  it("normalizes and hashes recovery codes", () => {
    assert.equal(normalizeRecoveryCode("ab12-cd34"), "AB12CD34");
    assert.equal(hashRecoveryCode("ab12-cd34"), hashRecoveryCode("AB12CD34"));
  });

  it("accepts a recovery code once and then rejects reuse", async () => {
    const credentialStore = createMemoryWebAuthnStore();
    await credentialStore.saveCredential({
      credentialId: "cred-1",
      uid: "admin-1",
      publicKey: "pk",
      alg: -7,
    });
    const controller = createStepUpController({
      credentialStore,
      stepUpStore: createMemoryStepUpStore(),
    });
    const generated = await controller.ensureRecoveryCodes("admin-1");
    assert.equal(generated.created, true);
    assert.equal(generated.codes.length, 8);

    const used = generated.codes[0];
    const result = await controller.consumeRecoveryCode({
      uid: "admin-1",
      authTime: 77,
      code: used.toLowerCase(),
    });
    assert.equal(result.remaining, 7);
    await controller.assertSatisfied("admin-1", 77);

    await assert.rejects(
      () => controller.consumeRecoveryCode({ uid: "admin-1", authTime: 78, code: used }),
      /recovery_code_invalid/,
    );
  });
});

describe("WebAuthn step-up ceremony", () => {
  it("verifies a registered key as a second factor and rejects another user's key", async () => {
    const store = createMemoryWebAuthnStore();
    const service = createWebAuthnService({ store, env: ENV, probeMlDsa: () => false });
    const origin = "https://www.visitationfg.org";
    const rpId = "visitationfg.org";
    const key = makeEs256();
    const other = makeEs256();
    const registered = await registerCredential(service, {
      uid: "admin-1",
      origin,
      rpId,
      key,
    });
    await registerCredential(service, {
      uid: "admin-2",
      origin,
      rpId,
      key: other,
    });

    const stepUp = await assertStepUp(service, {
      uid: "admin-1",
      origin,
      rpId,
      key,
      credentialId: registered.credentialId,
    });
    assert.equal(stepUp.result.uid, "admin-1");

    await assert.rejects(
      () =>
        service.verifyStepUp({
          request: registered.request,
          siteConfig: SITE,
          uid: "admin-1",
          body: stepUp.body,
        }),
      /challenge_invalid/,
    );

    const stolen = await service.createStepUpOptions({
      request: requestFor(origin),
      siteConfig: SITE,
      uid: "admin-1",
    });
    await assert.rejects(
      () =>
        service.verifyStepUp({
          request: requestFor(origin),
          siteConfig: SITE,
          uid: "admin-2",
          body: {
            challenge: stolen.challenge,
            rawId: registered.credentialId,
            response: stepUp.body.response,
          },
        }),
      /challenge_user_mismatch|challenge_invalid|credential_forbidden/,
    );
  });
});

describe("Admin reset and rules", () => {
  it("clears credentials so password sign-in is no longer gated", async () => {
    const credentialStore = createMemoryWebAuthnStore();
    await credentialStore.saveCredential({
      credentialId: "cred-1",
      uid: "admin-1",
      publicKey: "pk",
      alg: -7,
    });
    const controller = createStepUpController({
      credentialStore,
      stepUpStore: createMemoryStepUpStore(),
    });
    await controller.recordSession({ uid: "admin-1", authTime: 9, method: "passkey" });
    const reset = await controller.resetUser("admin-1");
    assert.equal(reset.revoked, 1);
    const status = await controller.getStatus("admin-1", 9);
    assert.equal(status.required, false);
    assert.equal(status.satisfied, true);
  });

  it("requires Firestore and Storage rules to demand a matching step-up session", () => {
    const firestore = readFileSync(new URL("../../../firestore.rules", import.meta.url), "utf8");
    const storage = readFileSync(new URL("../../../storage.rules", import.meta.url), "utf8");
    for (const text of [firestore, storage]) {
      assert.match(text, /webauthnRequired/);
      assert.match(text, /webauthnSessions/);
      assert.match(text, /auth_time/);
    }
    assert.match(firestore, /passkeyStepUpOk/);
    assert.match(firestore, /webauthnRecovery/);
    assert.match(firestore, /webauthnStepUpGrants/);
    assert.match(firestore, /totpSecrets/);
    assert.match(firestore, /secondFactorRequired/);
    assert.match(storage, /secondFactorRequired/);
  });
});
