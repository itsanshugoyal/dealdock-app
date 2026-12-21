import { describe, expect, it } from "vitest";
import {
  addDays, askFrom, audienceMissing, creatorNumbers, termsMissing, askWindow, BrandPageSchema, byDoNext, clashFor, creatorFirstName, creatorMessage, CreatorPatchSchema, creatorPosts, dayIn, DayKey, doNext,
  EMPTY_DEAL_TERMS, freeFrom, goLives, isQuestion, isShortlistLive, lookedAfterToday, mondayOn, parseBrandPage, publicBrandPage, questionText, questionTitle,
  setupSteps, ShortlistRequestSchema, weeklyUpdate, workedWith, type CreatorQuestion, type DealDto, type DealTerms, type DoNextInput, type ExclusivityNote,
} from "../src/index";

const TZ = "Asia/Kolkata";
// Friday 18 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-18T04:30:00Z");
const window = (text: string) => {
  const found = askWindow(text, NOW, TZ);
  return found ? `${found.from}..${found.to}` : null;
};

describe("calendar days", () => {
  it("uses the workspace's own midnight", () => {
    expect(dayIn("2026-12-31T19:00:00Z", TZ)).toBe("2027-01-01");
    expect(dayIn("2026-12-31T19:00:00Z", "UTC")).toBe("2026-12-31");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(mondayOn("2026-12-18")).toBe("2026-12-14");
    expect(mondayOn("2026-12-20")).toBe("2026-12-14");
    expect(mondayOn("2026-12-21")).toBe("2026-12-21");
  });

  it("accepts only real days", () => {
    expect(DayKey.safeParse("2026-12-18").success).toBe(true);
    for (const bad of ["2026-02-30", "2026-13-01", "18-12-2026", "", "2026-12-18T00:00"]) expect(DayKey.safeParse(bad).success, bad).toBe(false);
  });
});

describe("when a brand wants it", () => {
  it.each([
    ["first week of next month", "2027-01-01..2027-01-07"],
    ["the first week of January", "2027-01-01..2027-01-07"],
    ["last week of December", "2026-12-25..2026-12-31"],
    ["second week of Jan", "2027-01-08..2027-01-14"],
    ["6–17 January", "2027-01-06..2027-01-17"],
    ["between 6 and 17 Jan", "2027-01-06..2027-01-17"],
    ["6 Jan to 17 Jan", "2027-01-06..2027-01-17"],
    ["28 Dec - 4 Jan", "2026-12-28..2027-01-04"],
    ["Jan 6-17", "2027-01-06..2027-01-17"],
    ["by 1 January", "2026-12-18..2027-01-01"],
    ["before 5th Jan", "2026-12-18..2027-01-05"],
    ["12th of January", "2027-01-12..2027-01-12"],
    ["Jan 12", "2027-01-12..2027-01-12"],
    ["12/1", "2027-01-12..2027-01-12"],
    ["December", "2026-12-18..2026-12-31"],
    ["in March", "2027-03-01..2027-03-31"],
    ["next month", "2027-01-01..2027-01-31"],
    ["mid January", "2027-01-10..2027-01-20"],
    ["early Feb", "2027-02-01..2027-02-10"],
    ["end of January", "2027-01-21..2027-01-31"],
    ["the next two weeks", "2026-12-18..2026-12-31"],
    ["next week", "2026-12-21..2026-12-27"],
    ["this week", "2026-12-18..2026-12-20"],
    ["this weekend", "2026-12-19..2026-12-20"],
    ["agle hafte", "2026-12-21..2026-12-27"],
    ["agle mahine", "2027-01-01..2027-01-31"],
    ["in May", "2027-05-01..2027-05-31"],
  ])("%s", (text, expected) => expect(window(text)).toBe(expected));

  it.each(["", "soon", "ASAP", "flexible", "after 5 January", "may be later", "31 February", "45 January", "a 3-month program", "launch", "from 5 Jan onwards"])("never guesses: %s", (text) => expect(window(text)).toBeNull());

  it("counts from when the message was sent, not from today", () => {
    expect(askWindow("next month", "2026-11-28T10:00:00Z", TZ)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
});

const note = (patch: Partial<ExclusivityNote> = {}): ExclusivityNote => ({ dealId: "deal-glow", threadId: "t-1", counterpartyHandle: "glowtonic.in", counterpartyName: "GlowTonic", exclusivity: "No other skincare brands", endsAt: "2027-01-03T12:00:00Z", ...patch });

describe("clashes", () => {
  const january = { from: "2027-01-01", to: "2027-01-07" };
  it("needs the same days and the same category", () => {
    expect(clashFor({ ...january, text: "We're Kesar & Clay, a skincare brand from Jaipur" }, [note()], TZ)).toEqual({ dealId: "deal-glow", brand: "GlowTonic", exclusivity: "No other skincare brands", until: "2027-01-03" });
    // Another word for the same thing.
    expect(clashFor({ ...january, text: "Our new vitamin C serum launches soon" }, [note()], TZ)?.brand).toBe("GlowTonic");
    // After the promise ends, or about something else: no warning.
    expect(clashFor({ from: "2027-01-06", to: "2027-01-17", text: "a skincare brand" }, [note()], TZ)).toBeNull();
    expect(clashFor({ ...january, text: "We make running shoes" }, [note()], TZ)).toBeNull();
    expect(clashFor({ ...january, text: "Would you do a collab with our brand?" }, [note()], TZ)).toBeNull();
  });

  it("reads a clause outside the list by its own words, never by filler", () => {
    const mats = note({ exclusivity: "No other yoga mat brands" });
    expect(clashFor({ ...january, text: "Love to send you our yoga blocks" }, [mats], TZ)?.until).toBe("2027-01-03");
    expect(clashFor({ ...january, text: "We have other brands with us" }, [mats], TZ)).toBeNull();
  });

  it("comes with the ask, in the brand's own words", () => {
    const ask = askFrom({
      threadId: "t-kesar", handle: "kesarandclay", name: "Kesar & Clay", text: "A skincare brand from Jaipur. 2 reels + 3 stories in the first week of next month.", askedAt: NOW, exclusivities: [note()], timeZone: TZ,
      read: { deliverables: [{ format: "reel", count: 2 }, { format: "story", count: 3 }], dates: [{ label: "Launch", text: "soon" }, { label: "Timeline", text: "first week of next month" }] },
    });
    expect(ask).toMatchObject({ from: "2027-01-01", to: "2027-01-07", what: "2 reels + 3 stories", when: "first week of next month", clash: { brand: "GlowTonic" } });
    expect(askFrom({ threadId: "t", handle: "h", name: null, text: "x", askedAt: NOW, exclusivities: [], timeZone: TZ, read: { deliverables: [], dates: [{ label: "Launch", text: "soon" }] } })).toBeNull();
  });
});

const deal = (patch: Partial<Omit<DealDto, "terms">> & { terms?: Partial<DealTerms> } = {}): DealDto => ({
  id: "d-1", threadId: null, igAccountId: "ig-1", counterpartyHandle: "expo", counterpartyName: "Pune Run Expo", channel: null, title: "Race-day kit check", dealType: "brand", amountMinor: 80_000_00, currencyCode: "INR", stage: "agreed",
  agreedAt: "2026-12-01T00:00:00Z", dueAt: null, invoicedAt: null, paidAt: null, receivedMinor: null, tdsMinor: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
  ...patch, terms: { ...EMPTY_DEAL_TERMS, ...patch.terms },
});
const piece = (patch: Partial<DealTerms["deliverables"][number]> = {}) => ({ id: "p1", label: "Reel 2", dueAt: null, done: false, ...patch });

describe("what's booked, and when they're free", () => {
  it("lists work that still goes out, by the workspace's day", () => {
    const deals = [
      deal({ terms: { deliverables: [piece({ goLiveAt: "2026-12-22T20:00:00Z" }), piece({ id: "p2", label: "Reel 1", goLiveAt: "2026-12-10T10:00:00Z", status: "posted", done: true }), piece({ id: "p3", label: "Story" })] } }),
      deal({ id: "d-2", stage: "cancelled", terms: { deliverables: [piece({ goLiveAt: "2026-12-24T10:00:00Z" })] } }),
    ];
    expect(goLives(deals, TZ)).toEqual([{ day: "2026-12-23", dealId: "d-1", pieceId: "p1", label: "Reel 2", format: null, brand: "Pune Run Expo", dealTitle: "Race-day kit check" }]);
  });

  it("is today, or the first Monday with a clear week", () => {
    const base = { today: "2026-12-18", live: [], busy: [] };
    expect(freeFrom(base)).toBe("2026-12-18");
    // Something out a week from now doesn't block today; something out in the next seven days does.
    expect(freeFrom({ ...base, live: ["2026-12-25"] })).toBe("2026-12-18");
    expect(freeFrom({ ...base, live: ["2026-12-24"] })).toBe("2026-12-28");
    // A Sunday isn't free because the week has one day left.
    expect(freeFrom({ ...base, today: "2026-12-20", live: ["2026-12-22"] })).toBe("2026-12-28");
    expect(freeFrom({ ...base, live: ["2026-12-19", "2026-12-22", "2026-12-28"] })).toBe("2027-01-04");
    expect(freeFrom({ ...base, live: ["2026-12-19"], busy: [{ from: "2026-12-20", to: "2027-01-05" }] })).toBe("2027-01-11");
    // A promise ends on Sunday 3 January, so not before Monday the 4th.
    expect(freeFrom({ ...base, notBefore: "2027-01-04" })).toBe("2027-01-04");
    expect(freeFrom({ ...base, busy: [{ from: "2026-12-01", to: "2027-12-31" }] })).toBeNull();
  });
});

describe("brands and posts", () => {
  const deals = [
    deal({ id: "a", counterpartyName: "GlowTonic", stage: "paid", amountMinor: 75_000_00, receivedMinor: 67_500_00, tdsMinor: 7_500_00, paidAt: "2026-12-10T00:00:00Z", terms: { deliverables: [piece({ postUrl: "https://www.instagram.com/reel/A/", postedAt: "2026-12-05T00:00:00Z", format: "reel" })] } }),
    deal({ id: "b", counterpartyName: "glowtonic", stage: "paid", amountMinor: 10_000_00, paidAt: "2026-11-10T00:00:00Z" }),
    deal({ id: "c", counterpartyName: "Nomad Loop", amountMinor: 0 }),
    deal({ id: "d", counterpartyName: "Rhea", dealType: "coaching", stage: "paid", paidAt: "2026-12-11T00:00:00Z" }),
    deal({ id: "e", counterpartyName: "Pune Run Expo", paidMinor: 24_000_00 }),
  ];
  it("names only brands that paid, once each", () => {
    expect(workedWith(deals).map((brand) => [brand.name, brand.deals, brand.earnedMinor])).toEqual([["GlowTonic", 2, 85_000_00], ["Pune Run Expo", 1, 24_000_00]]);
  });

  it("shows only what was picked and is still true, and no amounts", () => {
    const page = { posts: ["a:p1", "gone:p9"], freeDates: true, brands: ["glowtonic", "Nomad Loop", "A Brand I Never Worked With"] };
    const shown = publicBrandPage({ page, deals, busy: [], niche: "Fitness", city: "Pune", today: "2026-12-18", timeZone: TZ });
    expect(shown).toEqual({ niche: "Fitness", city: "Pune", posts: [{ label: "Reel 2", format: "reel", url: "https://www.instagram.com/reel/A/", brand: "GlowTonic" }], freeFrom: "2026-12-18", brands: ["GlowTonic"] });
    expect(JSON.stringify(shown)).not.toMatch(/7500000|6750000|amount/i);
    expect(publicBrandPage({ page: parseBrandPage(null), deals, busy: [], niche: null, city: null, today: "2026-12-18", timeZone: TZ })).toEqual({ niche: null, city: null, posts: [], freeFrom: null, brands: [] });
    expect(creatorPosts(deals)).toHaveLength(1);
  });

  it("refuses a page with more than it can show, or with anything extra", () => {
    expect(BrandPageSchema.safeParse({ posts: Array.from({ length: 7 }, (_, i) => `a:p${i}`), freeDates: true, brands: [] }).success).toBe(false);
    expect(BrandPageSchema.safeParse({ posts: [], freeDates: true, brands: [], amounts: true }).success).toBe(false);
  });
});

describe("the one next thing", () => {
  const base: DoNextInput = { connected: true, waiting: [], late: [], due: [], questions: 0 };
  const waiting = [{ threadId: "t-1", name: "Email Co", closesAt: null }, { threadId: "t-2", name: "Tiffin Theory", closesAt: NOW + 35 * 60_000 }, { threadId: "t-3", name: "Monsoon", closesAt: NOW + 2 * 3_600_000 }];
  const late = [{ dealId: "d-1", name: "TeaLeaf", minor: 70_800_00, days: 4 }];
  const due = [{ dealId: "d-2", name: "Founders", what: "Session outline", at: "2026-12-19T00:00:00Z" }];

  it("goes: account, closest deadline, late money, work due, whoever waits, questions, nothing", () => {
    expect(doNext({ ...base, connected: false, waiting, late }, NOW)).toEqual({ kind: "reconnect" });
    expect(doNext({ ...base, waiting, late, due }, NOW)).toMatchObject({ kind: "reply_closing", name: "Tiffin Theory" });
    const calm = [{ threadId: "t-9", name: "Slow", closesAt: NOW + 30 * 3_600_000 }, waiting[0]!];
    expect(doNext({ ...base, waiting: calm, late, due }, NOW)).toMatchObject({ kind: "payment_late", name: "TeaLeaf" });
    expect(doNext({ ...base, waiting: calm, due }, NOW)).toMatchObject({ kind: "work_due", what: "Session outline" });
    expect(doNext({ ...base, waiting: calm, questions: 2 }, NOW)).toMatchObject({ kind: "reply", threadId: "t-9" });
    expect(doNext({ ...base, waiting: [waiting[0]!] }, NOW)).toMatchObject({ kind: "reply", threadId: "t-1" });
    expect(doNext({ ...base, questions: 2 }, NOW)).toEqual({ kind: "ask_creator", count: 2 });
    expect(doNext(base, NOW)).toEqual({ kind: "nothing" });
  });

  it("skips a window that already closed, and puts whoever needs the team first", () => {
    expect(doNext({ ...base, waiting: [{ threadId: "t-x", name: "Closed", closesAt: NOW - 1 }, waiting[2]!] }, NOW)).toMatchObject({ name: "Monsoon" });
    const order = [doNext(base, NOW), doNext({ ...base, waiting: [waiting[2]!] }, NOW), doNext({ ...base, connected: false }, NOW), doNext({ ...base, waiting: [waiting[1]!] }, NOW)].sort(byDoNext);
    expect(order.map((step) => step.kind)).toEqual(["reconnect", "reply_closing", "reply_closing", "nothing"]);
    expect(order[1]).toMatchObject({ name: "Tiffin Theory" });
  });
});

describe("who looks after them", () => {
  const kabir = { seatId: "s-k", name: "Kabir Rao" };
  const cover = { seatId: "s-d", name: "Diya Mehra", from: "2026-12-24", to: "2027-01-01" };
  it("is the cover only while its dates run, both ends included", () => {
    expect(lookedAfterToday({ lookedAfterBy: kabir, cover }, "2026-12-23")).toEqual({ ...kabir, covering: false });
    expect(lookedAfterToday({ lookedAfterBy: kabir, cover }, "2026-12-24")).toEqual({ seatId: "s-d", name: "Diya Mehra", covering: true });
    expect(lookedAfterToday({ lookedAfterBy: kabir, cover }, "2027-01-01")?.covering).toBe(true);
    expect(lookedAfterToday({ lookedAfterBy: kabir, cover }, "2027-01-02")).toEqual({ ...kabir, covering: false });
    expect(lookedAfterToday({ lookedAfterBy: null, cover }, "2027-01-02")).toBeNull();
  });

  it("is changed by a patch with real dates and something to change", () => {
    expect(CreatorPatchSchema.safeParse({ lookedAfterBySeatId: null }).success).toBe(true);
    expect(CreatorPatchSchema.safeParse({ goalMinor: 50_000_00, cover: { seatId: "s", from: "2026-12-24", to: "2027-01-01" } }).success).toBe(true);
    for (const bad of [{}, { goalMinor: 0 }, { goalMinor: 10.5 }, { cover: { seatId: "s", from: "2027-01-02", to: "2027-01-01" } }, { cover: { seatId: "s", from: "2026-02-30", to: "2026-03-01" } }, { handle: "x" }]) expect(CreatorPatchSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });
});

describe("setup", () => {
  it("counts what's missing and leaves out what About you would fill while it's off", () => {
    const setup = { instagram: true, email: false, voice: true, offers: 4, audienceMissing: 1, termsMissing: 4, payment: true };
    expect(setupSteps(setup).filter((step) => step.done).map((step) => step.id)).toEqual(["instagram", "voice", "offers", "payment"]);
    expect(setupSteps(setup)).toHaveLength(7);
    expect(setupSteps({ ...setup, audienceMissing: null, termsMissing: null }).map((step) => step.id)).toEqual(["instagram", "email", "voice", "offers", "payment"]);
    expect(setupSteps({ ...setup, payment: null }).map((step) => step.id)).not.toContain("payment");
  });

  it("uses what the creator typed before what Instagram says, and counts the gaps", () => {
    const audience = { followers: 48_200, avgViews: null, topCities: ["Pune"], ageRange: null, genderSplit: null, engagementPercent: null };
    const profile = { username: "diya", name: "Diya", biography: null, website: null, followers: 50_000, mediaCount: 200, pictureUrl: null, sampleSize: 12, avgLikes: 1_900, avgComments: 40, engagementPercent: 4.2, postsPerWeek: 3, lastPostAt: null, fetchedAt: "2026-12-16T04:00:00.000Z" };
    const numbers = creatorNumbers(audience, profile);
    expect(numbers).toEqual({ followers: 48_200, engagementPercent: 4.2, avgLikes: 1_900, avgViews: null, checkedAt: "2026-12-16T04:00:00.000Z" });
    expect(audienceMissing(numbers, audience.topCities)).toBe(1);
    expect(audienceMissing(creatorNumbers(null, null), [])).toBe(4);
    expect(termsMissing({ usageIncluded: "30 days", revisionsIncluded: 0, advancePercent: null, paymentDays: 15 })).toBe(1);
  });
});

const question = (patch: Partial<CreatorQuestion> = {}): CreatorQuestion => ({ threadId: "t-1", handle: "saffronpantry", name: "Saffron Pantry", fact: "your price for a 3-reel series", askedAt: "2026-12-18T02:00:00Z", ...patch });

describe("one message for a creator", () => {
  it("turns a draft's missing fact into a title and a question", () => {
    expect(questionTitle("your fee for a 90-minute team workshop")).toBe("Fee for a 90-minute team workshop");
    expect(questionText("your fee for a 90-minute team workshop")).toBe("What's your fee for a 90-minute team workshop?");
    expect(questionText("whether you can shoot before 1 January")).toBe("Can you shoot before 1 January?");
    expect(questionText("whether you travel for shoots")).toBe("Do you travel for shoots?");
    expect(questionText("a link to your media kit")).toBe("Can you send me a link to your media kit?");
    expect(questionText("when the next weekend class is")).toBe("When the next weekend class is?");
    expect(questionText("average views per reel.")).toBe("What's your average views per reel?");
    expect(isQuestion("check this brand doesn't compete with your exclusivity")).toBe(false);
    expect(isQuestion(" ")).toBe(false);
  });

  it("asks everything at once and says who is waiting", () => {
    expect(creatorMessage({ name: "Rohan", questions: [question()] })).toBe("Hi Rohan! One quick thing for Saffron Pantry:\n\nWhat's your price for a 3-reel series?");
    expect(creatorMessage({ name: "Rohan", questions: [question(), question({ fact: "whether you can shoot before 1 January" })] })).toBe("Hi Rohan! 2 quick things for Saffron Pantry:\n\n1. What's your price for a 3-reel series?\n2. Can you shoot before 1 January?");
    const two = creatorMessage({ name: "Rohan", questions: [question(), question({ threadId: "t-2", handle: "ananya.bakes", name: null, fact: "your next weekend class date" })], extra: "December so far: ₹1,20,000." });
    expect(two).toBe("Hi Rohan! 2 quick things for 2 people waiting:\n\n1. What's your price for a 3-reel series? (Saffron Pantry)\n2. What's your next weekend class date? (@ananya.bakes)\n\nDecember so far: ₹1,20,000.");
    expect(creatorMessage({ name: "Rohan", questions: [], extra: "All quiet." })).toBe("Hi Rohan! All quiet.");
    expect(creatorFirstName({ name: "Diya Mehra", handle: "diya.moves" })).toBe("Diya");
    expect(creatorFirstName({ name: null, handle: "rohan.cooks" })).toBe("@rohan.cooks");
  });
});

describe("the weekly update", () => {
  const input = {
    name: "Diya", received: [{ brand: "Stride Collective", minor: 45_000_00 }], late: [{ brand: "TeaLeaf", minor: 70_800_00, days: 4 }], fromThem: [{ what: "Session outline", day: "Sat 19 Dec" }, { what: "Reel 2 draft", day: "Mon 21 Dec" }],
    asking: { count: 13, biggest: { name: "Monsoon Athletica", minMinor: 120_000_00, maxMinor: 250_000_00 } }, amounts: true, language: "en" as const, money: { currency: "INR" as const, locale: "en-IN" },
  };
  it("says money in, late, what's theirs and who's asking", () => {
    expect(weeklyUpdate(input)).toBe("Hi Diya! Your week:\n\nIn: ₹45,000 from Stride Collective.\nLate: TeaLeaf, ₹70,800, 4 days late.\n\nFrom you: Session outline (Sat 19 Dec) and Reel 2 draft (Mon 21 Dec).\n\nAsking: 13 people, with Monsoon Athletica the biggest at ₹1.2L–₹2.5L.");
  });
  it("can leave every amount out", () => {
    expect(weeklyUpdate({ ...input, amounts: false })).not.toMatch(/₹|\d,\d/);
  });
  it("has Hinglish, and quiet weeks", () => {
    expect(weeklyUpdate({ ...input, language: "hinglish" })).toContain("Aaya: Stride Collective se ₹45,000.");
    expect(weeklyUpdate({ ...input, received: [], late: [], fromThem: [], asking: { count: 0, biggest: null } })).toBe("Hi Diya! Your week:\n\nIn: nothing new this week.\n\nFrom you: nothing in the next 7 days.\n\nAsking: nobody is waiting for a reply.");
    expect(weeklyUpdate({ ...input, asking: { count: 1, biggest: null } })).toContain("Asking: 1 person.");
  });
});

describe("a shortlist", () => {
  const request = { brandName: "Kesar & Clay", note: null, creators: [{ igAccountId: "ig-1", freeFrom: "2027-01-04" }], showPrices: true, showNumbers: false, threadId: null };
  it("needs a brand and one to five different creators", () => {
    expect(ShortlistRequestSchema.safeParse(request).success).toBe(true);
    expect(ShortlistRequestSchema.safeParse({ ...request, creators: [] }).success).toBe(false);
    expect(ShortlistRequestSchema.safeParse({ ...request, creators: [request.creators[0], request.creators[0]] }).success).toBe(false);
    expect(ShortlistRequestSchema.safeParse({ ...request, brandName: " " }).success).toBe(false);
  });
  it("works until it's turned off or runs out", () => {
    expect(isShortlistLive({ revokedAt: null, expiresAt: "2027-01-17T00:00:00Z" }, NOW)).toBe(true);
    expect(isShortlistLive({ revokedAt: "2026-12-18T00:00:00Z", expiresAt: "2027-01-17T00:00:00Z" }, NOW)).toBe(false);
    expect(isShortlistLive({ revokedAt: null, expiresAt: "2026-12-17T00:00:00Z" }, NOW)).toBe(false);
  });
});
