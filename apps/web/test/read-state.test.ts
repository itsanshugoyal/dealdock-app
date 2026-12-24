import { describe, expect, it } from "vitest";
import type { DealReadDto, ReadCheck } from "@dealdock/core";
import { readState } from "../src/lib/read-state";
import { dateWords } from "../src/components/thread/read-card";

const checks = (...texts: string[]): ReadCheck[] => texts.map((text) => ({ text, state: "miss" }));
const read = (patch: Partial<DealReadDto> = {}): DealReadDto =>
  ({ messageId: "m1", summary: "x", asks: [], missing: checks("Budget", "Usage rights and how long", "Payment terms"), flags: [], ...patch }) as DealReadDto;
const READ_AT = 1_000;

describe("Docky's read after a reply", () => {
  it("stays open, capped at 3 per column with the rest counted, until a reply goes after the message", () => {
    const wide = read({ asks: checks("a1", "a2", "a3", "a4", "a5"), flags: checks("f1") });
    const view = readState(wide, [{ at: READ_AT - 1, text: "an older reply" }], READ_AT);
    expect(view).toMatchObject({ state: "open", more: 2 });
    if (view.state === "open") expect(view.columns.asks).toHaveLength(3);
  });

  it("folds to how much the reply asked", () => {
    expect(readState(read(), [{ at: 2_000, text: "Could you share your budget and payment terms?" }], READ_AT)).toMatchObject({
      state: "folded", text: "1 still to ask: usage rights and how long", asked: 2,
    });
    expect(readState(read(), [{ at: 2_000, text: "Budget? Usage rights? Payment terms?" }], READ_AT)).toMatchObject({ text: "Your reply asked all 3" });
  });

  it("says only 'You replied' when the reply matches none of them, or the read had nothing missing", () => {
    expect(readState(read(), [{ at: 2_000, text: "Thanks, sounds lovely! 🙌" }], READ_AT)).toMatchObject({ text: "You replied" });
    expect(readState(read({ missing: [] }), [{ at: 2_000, text: "Budget and payment terms?" }], READ_AT)).toMatchObject({ text: "You replied" });
  });

  it("ignores stop words and short words when matching", () => {
    expect(readState(read(), [{ at: 2_000, text: "and how long is the long and how" }], READ_AT)).toMatchObject({ text: "You replied" });
  });
});

describe("a date on Docky's read", () => {
  it("says what a bare \"today\" is for, and leaves a real date alone", () => {
    expect(dateWords({ label: "Brief", text: "today" })).toBe("Brief: today");
    expect(dateWords({ label: "Go live", text: "by 15 January" })).toBe("By 15 January");
    expect(dateWords({ label: "Call", text: "this week" })).toBe("This week");
  });
});
