import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createMemoryWebAuthnStore } from "../webauthn/memory-store.js";
import { createMemoryStepUpStore, createStepUpController } from "../webauthn/step-up.js";
import { createMemoryTotpStore } from "./memory-store.js";
import { createTotpService } from "./service.js";
import {
  buildOtpauthUrl,
  decodeBase32,
  encodeBase32,
  generateHotp,
  generateTotp,
  generateTotpSecret,
  totpTimeStep,
  verifyTotpCode,
} from "./totp.js";

const RFC_SECRET = encodeBase32(Buffer.from("12345678901234567890", "ascii"));

describe("TOTP secret and URI generation", () => {
  it("round-trips Base32 secrets", () => {
    const secret = generateTotpSecret();
    assert.match(secret, /^[A-Z2-7]+$/);
    assert.equal(encodeBase32(decodeBase32(secret)), secret);
  });

  it("builds an otpauth URI labeled with issuer and account", () => {
    const url = buildOtpauthUrl({
      issuer: "Visitation Parish",
      account: "admin@example.org",
      secret: "MFRGGZDFMZTWQ2LK",
    });
    assert.match(url, /^otpauth:\/\/totp\//);
    assert.match(url, /Visitation%20Parish/);
    assert.match(url, /admin%40example.org/);
    assert.match(url, /secret=MFRGGZDFMZTWQ2LK/);
    assert.match(url, /digits=6/);
    assert.match(url, /period=30/);
    assert.match(url, /issuer=Visitation\+Parish|issuer=Visitation%20Parish/);
  });
});

describe("RFC 6238 verification", () => {
  it("matches the RFC 6238 SHA-1 test vectors", () => {
    const vectors = [
      [59, "94287082"],
      [1111111109, "07081804"],
      [1111111111, "14050471"],
      [1234567890, "89005924"],
      [2000000000, "69279037"],
      [20000000000, "65353130"],
    ];
    for (const [seconds, expected] of vectors) {
      assert.equal(generateHotp(RFC_SECRET, totpTimeStep(seconds * 1000), 8), expected);
    }
  });

  it("accepts the current code and the ±1 time-step window", () => {
    const nowMs = 1_700_000_000_000;
    const current = generateTotp(RFC_SECRET, nowMs);
    const previous = generateTotp(RFC_SECRET, nowMs - 30_000);
    const next = generateTotp(RFC_SECRET, nowMs + 30_000);
    const tooOld = generateTotp(RFC_SECRET, nowMs - 90_000);

    assert.equal(verifyTotpCode({ secret: RFC_SECRET, code: current, nowMs }).ok, true);
    assert.equal(verifyTotpCode({ secret: RFC_SECRET, code: previous, nowMs }).ok, true);
    assert.equal(verifyTotpCode({ secret: RFC_SECRET, code: next, nowMs }).ok, true);
    assert.equal(verifyTotpCode({ secret: RFC_SECRET, code: tooOld, nowMs }).ok, false);
  });

  it("rejects replay of an already-used time step", () => {
    const nowMs = 1_700_000_000_000;
    const code = generateTotp(RFC_SECRET, nowMs);
    const first = verifyTotpCode({ secret: RFC_SECRET, code, nowMs });
    assert.equal(first.ok, true);
    const replay = verifyTotpCode({
      secret: RFC_SECRET,
      code,
      nowMs,
      lastUsedStep: first.step,
    });
    assert.equal(replay.ok, false);
    assert.equal(replay.reason, "totp_code_replayed");
  });
});

describe("TOTP enrollment, removal, and unified step-up", () => {
  it("requires a live code before enabling TOTP and then gates password sessions", async () => {
    let nowMs = 1_700_000_000_000;
    const totpStore = createMemoryTotpStore();
    const service = createTotpService({ store: totpStore, now: () => nowMs });
    const controller = createStepUpController({
      credentialStore: createMemoryWebAuthnStore(),
      stepUpStore: createMemoryStepUpStore(),
      totpStore,
      now: () => nowMs,
    });

    const started = await service.startEnrollment({
      uid: "admin-1",
      email: "admin@example.org",
      issuer: "Visitation Parish",
    });
    assert.match(started.qrDataUrl, /^data:image\/png;base64,/);
    assert.match(started.otpauthUrl, /^otpauth:\/\/totp\//);
    assert.match(started.otpauthUrl, /Visitation%20Parish/);
    assert.match(started.otpauthUrl, /admin%40example.org/);
    const pendingStatus = await service.getPublicStatus("admin-1");
    assert.equal(pendingStatus.enabled, false);
    assert.equal(pendingStatus.pending, true);
    assert.equal("secret" in pendingStatus, false);
    assert.equal("pendingSecret" in pendingStatus, false);
    assert.equal((await controller.getStatus("admin-1", 10)).required, false);

    await assert.rejects(
      () => service.confirmEnrollment({ uid: "admin-1", code: "000000" }),
      /totp_code_invalid/,
    );

    const code = generateTotp(started.secret, nowMs);
    await service.confirmEnrollment({ uid: "admin-1", code });
    const enabledStatus = await service.getPublicStatus("admin-1");
    assert.equal(enabledStatus.enabled, true);
    assert.equal("secret" in enabledStatus, false);

    const gated = await controller.getStatus("admin-1", 10);
    assert.equal(gated.required, true);
    assert.equal(gated.satisfied, false);
    assert.equal(gated.methods.totp, true);
    assert.equal(gated.methods.passkey, false);
    await assert.rejects(() => controller.assertSatisfied("admin-1", 10), /passkey_step_up_required/);

    nowMs += 30_000;
    const stepUpCode = generateTotp(started.secret, nowMs);
    await service.verifyStepUp({ uid: "admin-1", code: stepUpCode });
    await controller.recordSession({ uid: "admin-1", authTime: 10, method: "totp" });
    await controller.assertSatisfied("admin-1", 10);

    await assert.rejects(
      () => service.verifyStepUp({ uid: "admin-1", code: stepUpCode }),
      /totp_code_replayed/,
    );

    const recovery = await controller.ensureRecoveryCodes("admin-1");
    assert.equal(recovery.created, true);
    await controller.consumeRecoveryCode({
      uid: "admin-1",
      authTime: 11,
      code: recovery.codes[0],
    });
    await controller.assertSatisfied("admin-1", 11);

    await service.disable("admin-1");
    await controller.clearIfNoFactorsRemain("admin-1");
    const after = await controller.getStatus("admin-1", 12);
    assert.equal(after.required, false);
    assert.equal(after.satisfied, true);
  });

  it("keeps step-up required when TOTP remains after the last passkey is removed", async () => {
    const totpStore = createMemoryTotpStore();
    await totpStore.save("admin-1", {
      enabled: true,
      secret: RFC_SECRET,
      lastUsedStep: null,
    });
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
      totpStore,
    });
    await credentialStore.deleteCredential("cred-1");
    const state = await controller.clearIfNoFactorsRemain("admin-1");
    assert.equal(state.required, true);
    assert.equal(state.totpEnabled, true);
    const stored = await totpStore.get("admin-1");
    assert.equal(stored.enabled, true);
  });

  it("admin reset removes TOTP and passkeys together", async () => {
    const totpStore = createMemoryTotpStore();
    await totpStore.save("admin-1", { enabled: true, secret: RFC_SECRET });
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
      totpStore,
    });
    await controller.resetUser("admin-1");
    assert.equal(await totpStore.get("admin-1"), null);
    assert.equal((await credentialStore.listCredentialsByUid("admin-1")).length, 0);
    assert.equal((await controller.getStatus("admin-1", 3)).required, false);
  });
});
