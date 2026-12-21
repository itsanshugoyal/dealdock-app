import { describe, expect, it } from "vitest";
import { paletteFilter } from "../src/lib/palette-filter";

const conversation = (handle: string, name: string, preview: string, subject = "") =>
  [`conversation t-1 ${handle}`, [name, preview, subject]] as const;

describe("paletteFilter", () => {
  it("ranks a page above a conversation that only contains the word", () => {
    const [value, keywords] = conversation("@arjun.lifts", "Arjun Verma", "Can you send the invoice for the voice note?");
    expect(paletteFilter("Your voice", "voice")).toBeGreaterThan(paletteFilter(value, "voice", [...keywords]));
  });

  it("never matches a conversation on scattered letters", () => {
    const [value, keywords] = conversation("@arjun.lifts", "Arjun Verma", "Very old images, cool edits");
    expect(paletteFilter(value, "voice", [...keywords])).toBe(0);
  });

  it("finds a conversation by its handle, with or without the @, and by name", () => {
    const [value, keywords] = conversation("@kesarandclay", "Kesar & Clay", "Hi Diya!");
    expect(paletteFilter(value, "kesar", [...keywords])).toBe(0.95);
    expect(paletteFilter(value, "@kesar", [...keywords])).toBe(0.95);
    expect(paletteFilter(value, "clay", [...keywords])).toBe(0.7);
  });

  it("still finds a conversation by what it says, below names", () => {
    const [value, keywords] = conversation("@monsoonathletica", "Monsoon Athletica", "A 3-month ambassador program", "Winter line");
    expect(paletteFilter(value, "ambassador", [...keywords])).toBe(0.3);
    expect(paletteFilter(value, "winter", [...keywords])).toBe(0.3);
  });

  it("shows everything before anything is typed", () => {
    expect(paletteFilter("Today", "  ")).toBe(1);
  });
});

describe("paletteFilter for pages and actions", () => {
  it("puts an item named by the query above one that only lists it as a keyword", () => {
    expect(paletteFilter("Your voice", "voice")).toBeGreaterThan(paletteFilter("Pause or resume learning", "voice", ["voice", "learning"]));
  });
});

describe("paletteFilter never matches scattered letters", () => {
  it("drops a settings section whose keywords only hold the letters", () => {
    expect(paletteFilter("Settings Comment leads", "kesar", ["comments", "keywords", "private reply"])).toBe(0);
  });
  it("keeps a keyword that contains the text", () => {
    expect(paletteFilter("Settings Billing details", "gst", ["billing", "gst", "upi"])).toBeGreaterThan(0);
  });
});
