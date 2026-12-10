import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { UNAUDITED_FIRESTORE_WRITE_ALLOWLIST } from "./firestore-write-allowlist.js";

const ROOTS = ["src/app/api", "src/lib"];
const WRITE_RE = /\.(?:set|update|add|delete)\(|batch\.commit\b/;
const AUDIT_MARKERS = [
  "recordAuditEvent",
  "recordObservedAudit",
  "runAuditedMutation",
  "auditedUpdateDoc",
  "auditedSetDoc",
  "auditedDeleteDoc",
  "auditedWriteBatch",
];

/**
 * Production modules only. Test files mock writes and are not callers.
 * @param {string} dir
 * @param {string[]} out
 */
function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path, out);
      continue;
    }
    if (path.endsWith(".js") && !path.endsWith(".test.js")) {
      out.push(path);
    }
  }
  return out;
}

describe("Firestore write coverage", () => {
  it("requires recordAuditEvent or an audited helper, unless the file is allowlisted", () => {
    const files = ROOTS.flatMap((root) => walk(root, []));
    /** @type {string[]} */
    const unaudited = [];

    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (!WRITE_RE.test(text)) continue;
      if (AUDIT_MARKERS.some((marker) => text.includes(marker))) continue;
      unaudited.push(file);
    }

    const allowlisted = Object.keys(UNAUDITED_FIRESTORE_WRITE_ALLOWLIST);
    const missingReason = unaudited.filter((file) => !UNAUDITED_FIRESTORE_WRITE_ALLOWLIST[file]);
    const stale = allowlisted.filter((file) => !unaudited.includes(file));

    assert.deepEqual(
      missingReason,
      [],
      `Firestore-like writes without an audit reference or allowlist reason:\n${missingReason.join("\n")}`,
    );
    assert.deepEqual(
      stale,
      [],
      `Allowlist entries that no longer match an unaudited write:\n${stale.join("\n")}`,
    );

    for (const [file, reason] of Object.entries(UNAUDITED_FIRESTORE_WRITE_ALLOWLIST)) {
      assert.equal(typeof reason, "string");
      assert.ok(reason.trim().length > 0, file);
    }
  });
});
