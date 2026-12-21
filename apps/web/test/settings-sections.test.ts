import { describe, expect, it } from "vitest";
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, settingsGroupFor } from "../src/lib/settings-sections";

describe("settings groups", () => {
  it("puts every section in a known group, listed group by group", () => {
    const groupIds = SETTINGS_GROUPS.map((group) => group.id);
    for (const section of SETTINGS_SECTIONS) expect(groupIds).toContain(section.group);
    const order = SETTINGS_SECTIONS.map((section) => groupIds.indexOf(section.group));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("opens the group a link names, by group or by section", () => {
    expect(settingsGroupFor("selling")).toBe("selling");
    expect(settingsGroupFor("instagram")).toBe("connections");
    expect(settingsGroupFor("billing")).toBe("selling");
    expect(settingsGroupFor("appearance")).toBe("preferences");
    expect(settingsGroupFor("data")).toBe("workspace");
  });

  it("ignores hashes that name nothing", () => {
    expect(settingsGroupFor("")).toBeNull();
    expect(settingsGroupFor("nope")).toBeNull();
  });
});
