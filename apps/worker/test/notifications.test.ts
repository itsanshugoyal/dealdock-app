import { describe, expect, it, vi } from "vitest";

vi.mock("@dealdock/db", () => ({}));
vi.mock("../src/connection", () => ({ redisConnection: () => ({}) }));

import { buildPayload, NotificationJob } from "../src/consumers/notifications";

describe("a brand's answer on an approval link (flag brandReview)", () => {
  const job = (decision: "approved" | "changes") => NotificationJob.parse({ orgId: "org_1", kind: "review_answered", dealId: "deal 1", brand: "Kesar & Clay", deliverable: "2 reels", decision });

  it("says who approved what, and opens the deal", () => {
    expect(buildPayload(job("approved"))).toEqual({ title: "Kesar & Clay approved the 2 reels", body: "It's ready to post.", url: "/deals/deal%201" });
  });

  it("points to the note when they ask for changes, without putting it on the lock screen", () => {
    expect(buildPayload(job("changes"))).toEqual({ title: "Kesar & Clay asked for changes", body: "On the 2 reels. Open the deal for their note.", url: "/deals/deal%201" });
  });
});
