import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  FEATURES_REGION_ID,
  MAX_FEATURES_MODULES,
  isHeroSlideshowEnabled,
  isRegionFull,
} from "./regions.js";

describe("features region", () => {
  it("allows slideshow and feature tiles together", () => {
    assert.equal(MAX_FEATURES_MODULES, 2);
    const page = {
      regions: [
        {
          id: FEATURES_REGION_ID,
          modules: [{ id: "a", type: "feature_tiles", order: 0 }],
        },
      ],
    };
    assert.equal(isRegionFull(page, FEATURES_REGION_ID), false);
    assert.equal(isHeroSlideshowEnabled(page), true);
  });

  it("is full at two feature modules", () => {
    const page = {
      regions: [
        {
          id: FEATURES_REGION_ID,
          modules: [
            { id: "a", type: "feature_tiles", order: 0 },
            { id: "b", type: "slideshow", order: 1 },
          ],
        },
      ],
    };
    assert.equal(isRegionFull(page, FEATURES_REGION_ID), true);
  });
});
