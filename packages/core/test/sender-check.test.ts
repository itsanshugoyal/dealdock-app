import { describe, expect, it } from "vitest";
import { senderNotes } from "../src/sender-check";

describe("notes about who is writing", () => {
  it("flags a company pitch from a personal mail address, not a plain question", () => {
    expect(senderNotes({ channel: "email", handle: "brandcollabs.team@gmail.com", text: "Hi! We are the marketing team of a skincare company." })).toEqual([
      { signal: "free_mail", text: "Sent from a personal gmail.com address, not a company domain. Check their brand account before you share details." },
    ]);
    expect(senderNotes({ channel: "email", handle: "meera@lumenskin.in", text: "We are the marketing team of a skincare company." })).toEqual([]);
    expect(senderNotes({ channel: "email", handle: "fan@gmail.com", text: "Loved your last reel!" })).toEqual([]);
  });

  it("flags a tiny account that says it's an agency, unless Instagram verified it", () => {
    expect(senderNotes({ channel: "instagram", handle: "collab.desk.in", text: "We are a talent agency working with top brands.", followerCount: 410 })[0]).toMatchObject({ signal: "small_account", text: expect.stringContaining("@collab.desk.in has 410 followers") });
    expect(senderNotes({ channel: "instagram", handle: "collab.desk.in", text: "We are a talent agency.", followerCount: 410, verified: true })).toEqual([]);
    expect(senderNotes({ channel: "instagram", handle: "tealeaf.co", text: "We are a tea brand.", followerCount: 52_000 })).toEqual([]);
    expect(senderNotes({ channel: "instagram", handle: "someone", text: "We are an agency.", followerCount: null })).toEqual([]);
  });

  it("hears a company speaking without the word, and not a fan or a follower", () => {
    const from = (text: string) => senderNotes({ channel: "instagram", handle: "someone", text, followerCount: 11 }).map((note) => note.signal);
    expect(from("Hi! I'm Riya from Brightleaf. We'd love 1 reel + 2 stories.")).toEqual(["small_account"]);
    expect(from("Brightleaf Test Co. here, would you post about us?")).toEqual(["small_account"]);
    expect(from("Would you try our new face serum on your page?")).toEqual(["small_account"]);
    expect(from("Hi, I'm from Pune and I love your reels!")).toEqual([]);
    expect(from("our whole family watches you")).toEqual([]);
  });

  it("flags a big brand's name from an account that isn't theirs", () => {
    expect(senderNotes({ channel: "instagram", handle: "global.promos.hub", text: "We are reaching out on behalf of Nike India.", followerCount: 25_000 })[0]).toMatchObject({ signal: "unverified_brand_claim" });
    expect(senderNotes({ channel: "instagram", handle: "nike.running.in", text: "We are reaching out on behalf of Nike India.", followerCount: 25_000 })).toEqual([]);
    expect(senderNotes({ channel: "instagram", handle: "runclub", text: "Loved your Nike shoes review!", followerCount: 300 })).toEqual([]);
  });
});
