import { describe, expect, it } from "vitest";
import { GMAIL_AI_NOTICE, GMAIL_WARNING_HINT, addInboxChoice } from "../src/lib/gmail-connect";

const creator = (status = "active") => ({ status });

describe("adding a Gmail inbox in Settings", () => {
  it("works without Instagram, as onboarding promises, until the workspace has its one inbox", () => {
    expect(addInboxChoice({ tier: "solo", accounts: [] }, 0)).toBe("connect");
    expect(addInboxChoice({ tier: "studio", accounts: [creator("disconnected")] }, 0)).toBe("connect");
    expect(addInboxChoice({ tier: "solo", accounts: [] }, 1)).toBe("none");
  });

  it("asks a roster whose inbox it is, and needs a creator to name", () => {
    expect(addInboxChoice({ tier: "roster", accounts: [creator(), creator()] }, 1)).toBe("choose");
    expect(addInboxChoice({ tier: "roster", accounts: [] }, 0)).toBe("needs_instagram");
  });

  it("joins the connected Instagram account otherwise", () => {
    expect(addInboxChoice({ tier: "solo", accounts: [creator()] }, 0)).toBe("connect");
  });
});

it("says who reads the emails before Google's screen", () => {
  expect(GMAIL_AI_NOTICE).toMatch(/OpenAI/);
  expect(GMAIL_AI_NOTICE).toMatch(/train/);
});

it("names the links on Google's warning and says to tick both boxes, which start empty", () => {
  expect(GMAIL_WARNING_HINT).toContain("Go to DealDock (unsafe)");
  expect(GMAIL_WARNING_HINT).toMatch(/tick both/);
});
