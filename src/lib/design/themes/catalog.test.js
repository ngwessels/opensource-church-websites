import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const catalogSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "catalog.js"),
  "utf8",
);

describe("theme catalog source", () => {
  it("keeps Kolbe on lightLogoLeft so existing parish sites stay unchanged", () => {
    assert.match(catalogSource, /id: "kolbe"/);
    assert.match(
      catalogSource,
      /id: "kolbe"[\s\S]*?headerVariant: "lightLogoLeft"/,
    );
  });

  it("defines Knights as a reusable logoInlineNav school theme", () => {
    assert.match(catalogSource, /id: "knights"/);
    assert.match(catalogSource, /headerVariant: "logoInlineNav"/);
    assert.match(catalogSource, /navVariant: "headerFill"/);
    assert.match(catalogSource, /footerVariant: "lightSplit"/);
    assert.match(catalogSource, /moduleVariant: "accentPanel"/);
    assert.match(catalogSource, /contentBandVariant: "primaryFill"/);
    assert.match(catalogSource, /primary: "#611921"/);
    assert.match(catalogSource, /text: "#393c3e"/);
    assert.match(catalogSource, /highlight: "#f9f0ea"/);
    assert.match(catalogSource, /navUppercase: false/);
    assert.match(catalogSource, /titleSize: "20px"/);
    assert.match(catalogSource, /logoShape: "square"/);
  });
});
