import { describe, expect, it } from "vitest";
import { approvalSignalFor as approvalSignal } from "../src/approval-signal";
import { expoDeal as expo, piece, ist, review } from "./expo-fixture";

const msg = (text: string) => ({ id: "m1", text });

describe("a brand message that reads like an approval", () => {
  it("names the piece that is with the brand", () => {
    expect(approvalSignal(msg("Reel 2 looks great! Go ahead and post it on Saturday 🙌"), expo())).toMatchObject({ dealId: "expo", pieceId: "reel2", messageId: "m1" });
  });

  it.each([
    "Not approved yet, can you change the hook?",
    "Please don't post it yet.",
    "Looks good but can you swap the music?",
    "Is it good to go?",
    "Hold off, we need to check with legal.",
    "Thanks for sending this over!",
  ])("is not one: %s", (text) => {
    expect(approvalSignal(msg(text), expo())).toBeNull();
  });

  it("needs a piece that is with the brand", () => {
    const done = expo({ terms: { ...expo().terms, deliverables: expo().terms.deliverables.map((item) => ({ ...item, status: "posted", done: true })) } });
    expect(approvalSignal(msg("Approved, go ahead and post it."), done)).toBeNull();
  });

  it("takes the piece named, else the one shared last, when two are with the brand", () => {
    const base = expo();
    const two = expo({
      terms: { ...base.terms, deliverables: [...base.terms.deliverables, piece({ id: "reel3", label: "Reel 3", status: "approval" })] },
      reviews: [...(base.reviews ?? []), review({ id: "r3", deliverableId: "reel3", round: 1, createdAt: ist("2026-12-16") })],
    });
    expect(approvalSignal(msg("Reel 2 is approved!"), two)?.pieceId).toBe("reel2");
    expect(approvalSignal(msg("All good, approved."), two)?.pieceId).toBe("reel3");
  });
});
