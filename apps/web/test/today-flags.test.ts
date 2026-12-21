import { describe, expect, it } from "vitest";
import { setupChecklist } from "../src/lib/setup-checklist";
import { dockyBrief, tonightPlan } from "../src/lib/docky-brief";

const NOW = Date.parse("2026-12-16T16:17:00Z");

describe("Today with the optional flags off", () => {
  it("the checklist has no About step without creatorKnowledge, and Gmail only where available", () => {
    const base = { instagram: true, gmailAvailable: false, gmail: false, offers: 1, pushOn: false, sent: false, sold: false };
    const steps = setupChecklist(base);
    expect(steps.map((step) => step.id)).toEqual(["instagram", "offers", "push", "reply", "sale"]);
    expect(setupChecklist({ ...base, aboutFilled: 0 }).at(-1)?.id).toBe("about");
  });

  it("with no deal to-do passed (dealsWorkspace off), the plan holds no deal to-do and still reads whole", () => {
    const items = dockyBrief({ recommendation: null, late: [], toCheck: 0, reconnect: ["ira.wanders"], now: NOW, followUps: [{ id: "a", name: "PeakFuel", drafted: true }] });
    expect(items.map((item) => item.id)).toEqual(["reconnect", "followup"]);
    expect(tonightPlan(items)).toHaveLength(2);
  });
});
