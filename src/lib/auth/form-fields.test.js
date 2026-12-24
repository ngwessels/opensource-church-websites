import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readAuthFormValues } from "./form-fields.js";

describe("readAuthFormValues", () => {
  it("prefers submitted form values over React state fallbacks", () => {
    const form = {
      // FormData is constructed from a real form in the browser; emulate get via a stub.
    };
    const originalFormData = globalThis.FormData;
    globalThis.FormData = class {
      constructor() {}
      get(name) {
        if (name === "email") return "filled@church.org";
        if (name === "password") return "secret-from-manager";
        if (name === "name") return "Ada Parish";
        return null;
      }
    };

    try {
      const values = readAuthFormValues(form, {
        email: "",
        password: "",
        displayName: "",
      });
      assert.deepEqual(values, {
        email: "filled@church.org",
        password: "secret-from-manager",
        displayName: "Ada Parish",
      });
    } finally {
      globalThis.FormData = originalFormData;
    }
  });

  it("falls back to username when email is absent", () => {
    const originalFormData = globalThis.FormData;
    globalThis.FormData = class {
      get(name) {
        if (name === "username") return "user@church.org";
        if (name === "password") return "pw";
        return null;
      }
    };

    try {
      const values = readAuthFormValues({}, { email: "state@church.org" });
      assert.equal(values.email, "user@church.org");
      assert.equal(values.password, "pw");
    } finally {
      globalThis.FormData = originalFormData;
    }
  });
});
