import { describe, expect, it } from "vitest";
import {
  matchesExcludedTags,
  matchesTags,
} from "./translation-automation-filters.js";

describe("translation automation queue tag filters", () => {
  it("matches the canonical full-width TS tag against configured exclusions", () => {
    const work = {
      source_id: "RJ01523197",
      tags: [
        {
          name: "性转换（TS）",
          i18n: {
            "zh-cn": { name: "性转换(TS)" },
          },
        },
      ],
    };

    expect(
      matchesExcludedTags(work, {
        excludeTags: ["性转换（TS)"],
      }),
    ).toBe(true);
    expect(
      matchesTags(work, {
        includeTags: [],
        excludeTags: ["性转换（TS)"],
      }),
    ).toBe(false);
  });
});
