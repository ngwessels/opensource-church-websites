import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mergeStructure,
  mergeTokens,
  structureToLegacyLayout,
  tokensToCssVars,
  usesInlineHeaderNav,
} from "./templates.js";

describe("usesInlineHeaderNav", () => {
  it("covers inlineNav and logoInlineNav only", () => {
    assert.equal(usesInlineHeaderNav("inlineNav"), true);
    assert.equal(usesInlineHeaderNav("logoInlineNav"), true);
    assert.equal(usesInlineHeaderNav("lightLogoLeft"), false);
    assert.equal(usesInlineHeaderNav("centeredBanner"), false);
  });
});

describe("structureToLegacyLayout", () => {
  it("maps logoInlineNav to logoLeft", () => {
    const layout = structureToLegacyLayout(
      mergeStructure({ headerVariant: "logoInlineNav", headerTone: "light" }),
    );
    assert.equal(layout.header, "logoLeft");
    assert.equal(layout.nav, "transparent");
  });

  it("keeps lightLogoLeft as logoLeft", () => {
    const layout = structureToLegacyLayout(
      mergeStructure({ headerVariant: "lightLogoLeft", headerTone: "light" }),
    );
    assert.equal(layout.header, "logoLeft");
  });
});

describe("tokensToCssVars", () => {
  it("exposes highlight and square logo radius", () => {
    const vars = tokensToCssVars(
      mergeTokens({
        colors: { primary: "#611921", highlight: "#f9f0ea", text: "#393c3e" },
        typography: { navUppercase: false, titleSize: "20px" },
        shape: { logoShape: "square" },
      }),
    );
    assert.equal(vars["--site-primary"], "#611921");
    assert.equal(vars["--site-highlight"], "#f9f0ea");
    assert.equal(vars["--site-logo-radius"], "0");
    assert.equal(vars["--site-nav-uppercase"], "none");
  });
});

describe("mergeStructure", () => {
  it("defaults contentBandVariant to none", () => {
    const structure = mergeStructure({ headerVariant: "lightLogoLeft" });
    assert.equal(structure.contentBandVariant, "none");
    assert.equal(structure.headerVariant, "lightLogoLeft");
  });
});
