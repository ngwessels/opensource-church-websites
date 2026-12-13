import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveHeaderStyles } from "./header-styles.js";

describe("resolveHeaderStyles", () => {
  it("uses compact title tokens when a theme sets titleSize", () => {
    const styles = resolveHeaderStyles(
      {},
      {
        colors: { primary: "#611921", text: "#393c3e", background: "#ffffff" },
        fonts: { heading: "Tenor Sans", body: "Work Sans" },
        structure: { headerTone: "light" },
        tokens: {
          typography: { titleSize: "20px", navSize: "16px", headingWeight: "400" },
        },
      },
    );
    assert.equal(styles.titleFontSize, "20px");
    assert.equal(styles.navFontSize, "16px");
    assert.equal(styles.titleFontWeight, "400");
  });

  it("keeps default 700 title weight when titleSize is unset", () => {
    const styles = resolveHeaderStyles(
      {},
      {
        colors: { primary: "#7f1d1d", text: "#18181b", background: "#ffffff" },
        structure: { headerTone: "light" },
        tokens: { typography: { headingWeight: "600" } },
      },
    );
    assert.equal(styles.titleFontWeight, "700");
    assert.equal(styles.titleFontSize, "");
  });
});
