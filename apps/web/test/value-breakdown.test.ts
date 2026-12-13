import { describe, expect, it } from "vitest";
import { valueBreakdown } from "../src/lib/format";
import type { DemoThread } from "../src/lib/types";

const t = (topLabel: DemoThread["topLabel"], min: number | null, max: number | null = min) => ({ topLabel, estValueMinMinor: min, estValueMaxMinor: max });

describe("valueBreakdown", () => {
  it("names each kind when there are three or fewer, biggest first, summing lower estimates", () => {
    expect(valueBreakdown([t("coaching_lead", 100), t("brand_deal", 500, 900), t("brand_deal", 300)])).toEqual([
      { label: "brand_deal", text: "Brand deals", minor: 800, count: 2 },
      { label: "coaching_lead", text: "Coaching", minor: 100, count: 1 },
    ]);
  });

  it("keeps the two biggest and folds the rest into Other", () => {
    const rows = valueBreakdown([t("brand_deal", 900), t("coaching_lead", 500), t("course_inquiry", 200), t("other_commerce", 100)]);
    expect(rows.map((row) => [row.text, row.minor, row.count])).toEqual([["Brand deals", 900, 1], ["Coaching", 500, 1], ["Other", 300, 2]]);
  });

  it("falls back to the upper estimate, skips conversations with none, and puts unlabelled ones in Other", () => {
    expect(valueBreakdown([t("brand_deal", null, 400), t("fan", null, null), t(null, 50)])).toEqual([
      { label: "brand_deal", text: "Brand deals", minor: 400, count: 1 },
      { label: null, text: "Other", minor: 50, count: 1 },
    ]);
  });
});
