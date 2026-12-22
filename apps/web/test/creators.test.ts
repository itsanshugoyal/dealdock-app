import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BRAND_PAGE, overlaps, type CreatorPerson } from "@dealdock/core";
import { askName, bioHeadline, clashKey, closesAt, coverPieces, creatorFinds, creatorHref, creatorLine, creatorSlots, creatorViews, creatorsLine, daysText, leftText, nextWords, numberTiles, otherDatesInstruction, replyNote, weeklyInput, type CreatorView, type WordsContext } from "../src/lib/creators";
import { DEMO_ACCOUNT_ID } from "../src/lib/demo-data";
import { demoStore } from "../src/lib/demo-store";
import { askNote, freeWords, previewShortlist, privateNote, shortlistAsks, shortlistRows, withShortlist } from "../src/lib/shortlist";
import { previewsOff } from "./previews-off";

// Creators (flags creatorPages, brandPage, brandShortlist): what each screen
// says, worked out from the demo's world on one fixed day, and the demo
// refusing writes while a preview is off.

const NOW = Date.parse("2026-12-20T04:30:00Z"); // Sun 20 Dec, 10 am in Pune
const ZONE = "Asia/Kolkata";
const ROHAN = "ig-demo-rohan";
const IRA = "ig-demo-ira";
const ON = { dealRead: true, creatorPages: true, brandPage: true, brandShortlist: true, dealsWorkspace: true, creatorKnowledge: true, instagramProfileSync: true };

const storage = new Map<string, string>();
function previews(on: Record<string, boolean>, plan = "roster") {
  storage.set("dealdock-demo-previews", JSON.stringify(previewsOff(on)));
  storage.set("dealdock-demo-plan", plan);
}
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
beforeEach(async () => {
  previews(ON);
  await demoStore.refresh();
});

async function world(): Promise<{ views: CreatorView[]; ctx: WordsContext; of: (id: string) => CreatorView }> {
  await Promise.all([demoStore.loadCreators(), demoStore.loadDeals({ status: "all" }), demoStore.loadOffers()]);
  const snapshot = demoStore.getSnapshot();
  const views = creatorViews({ creators: snapshot.creators.data!.creators, threads: snapshot.threads, deals: snapshot.deals.data!, now: NOW, timeZone: ZONE, flags: { invoices: true, dealsWorkspace: true } });
  const ctx: WordsContext = { now: NOW, locale: "en-IN", timeZone: ZONE, money: { currency: "INR", locale: "en-IN" }, canConnect: true, dealsWorkspace: true };
  return { views, ctx, of: (id) => views.find((view) => view.creator.id === id)! };
}

describe("one view per creator", () => {
  it("puts whoever needs the team first at the top, and a list that agrees with the next thing", async () => {
    const { views } = await world();
    expect(views.map((view) => view.creator.id)).toEqual([IRA, DEMO_ACCOUNT_ID, ROHAN]);
    for (const view of views) if (view.todo.length) expect(view.todo[0]).toEqual(view.next);
    expect(creatorsLine(views)).toMatchObject({ rest: "One creator is disconnected." });
    expect(creatorsLine(views).waiting).toBe(views.reduce((sum, view) => sum + view.reply.count, 0));
  });

  it("counts money as Revenue does: owed rows add up, and the month is against the goal", async () => {
    const { of } = await world();
    const diya = of(DEMO_ACCOUNT_ID);
    expect(diya.owedRows.reduce((sum, row) => sum + row.owedMinor, 0)).toBe(diya.owed.owedMinor + diya.owed.agreedMinor);
    expect(diya.goalPct).toBe(Math.round((diya.earnedMinor * 100) / diya.creator.goalMinor!));
    // Nobody's sales are counted twice or lost.
    await demoStore.loadLedger();
    const rows = demoStore.getSnapshot().ledger;
    const mine = rows.filter((row) => row.igAccountId === DEMO_ACCOUNT_ID).reduce((sum, row) => sum + row.amountMinor, 0);
    expect(mine).toBe(diya.earnedMinor);
    expect(of(IRA).earnedMinor).toBe(0);
  });

  it("offers a reconnect to the owner, and a message to everyone else", async () => {
    const { of, ctx } = await world();
    const ira = of(IRA);
    expect(nextWords(ira.next, ira, ctx)).toMatchObject({ title: "Reconnect Instagram", sub: "Only Ira can sign in", action: { label: "Reconnect", href: "/settings#instagram" } });
    expect(nextWords(ira.next, ira, { ...ctx, canConnect: false }).action).toEqual({ label: "Message Ira", sheet: "reconnect" });
  });

  it("reads a closed window as closed, and no window as no limit", () => {
    const at = (offset: number) => new Date(NOW + offset * 3_600_000).toISOString();
    expect(closesAt({ replyWindow: { status: "none" } as never }, NOW)).toBeNull();
    expect(closesAt({ replyWindow: { status: "open", standardClosesAt: at(5), extendedClosesAt: at(150) } as never }, NOW)).toBe(NOW + 5 * 3_600_000);
    expect(closesAt({ replyWindow: { status: "closed", standardClosesAt: at(-200), extendedClosesAt: at(-50) } as never }, NOW)).toBe("closed");
  });
});

describe("words", () => {
  it("writes dates and time left", () => {
    expect(daysText({ from: "2027-01-01", to: "2027-01-07" }, "en-IN")).toBe("1–7 Jan");
    expect(daysText({ from: "2026-12-24", to: "2027-01-03" }, "en-IN")).toBe("24 Dec – 3 Jan");
    expect(daysText({ from: "2026-12-22", to: "2026-12-22" }, "en-IN")).toBe("22 Dec");
    expect([leftText(20_000), leftText(35 * 60_000), leftText(5.5 * 3_600_000), leftText(50 * 3_600_000)]).toEqual(["1 min", "35 min", "5h", "2d"]);
  });

  it("takes the first phrase of a bio, and falls back to niche, city or when they joined", () => {
    expect(bioHeadline("Running & strength coach in Pune 🏃 DM for coaching")).toBe("Running & strength coach in Pune");
    expect(bioHeadline("🏃")).toBeNull();
    expect(bioHeadline(null)).toBeNull();
    const base = { bio: null, niche: null, city: null, since: "2026-12-03T06:00:00Z" };
    expect(creatorLine({ ...base, niche: "Food", city: "Mumbai" }, "en-IN", ZONE)).toBe("Food · Mumbai");
    expect(creatorLine({ ...base, niche: "Travel" }, "en-IN", ZONE)).toBe("Travel · here since 3 Dec");
    expect(creatorLine(base, "en-IN", ZONE)).toBe("Here since 3 Dec");
  });

  it("says what's to check first under the reply count", () => {
    const ctx = { now: NOW, locale: "en-IN", timeZone: ZONE };
    expect(replyNote({ count: 3, toCheck: 5, closed: 1, newestAt: NOW }, ctx)).toBe("5 to check");
    expect(replyNote({ count: 3, toCheck: 0, closed: 1, newestAt: NOW }, ctx)).toBe("1 window closed");
    expect(replyNote({ count: 0, toCheck: 0, closed: 0, newestAt: null }, ctx)).toBe("Nobody waiting");
  });

  it("offers to add a missing number, but never average likes: only Instagram knows those", () => {
    const none = { followers: null, engagementPercent: null, avgLikes: null, avgViews: null, fetchedAt: null } as never;
    expect(numberTiles(none).map((tile) => tile.label)).toEqual(["Followers", "Engagement", "Average views per reel"]);
    expect(numberTiles({ ...(none as object), avgLikes: 4900 } as never).map((tile) => tile.label)).toContain("Average likes");
  });

  it("keeps the account id whole in an address", () => {
    expect(creatorHref("a/b?c", "deals")).toBe("/roster/a%2Fb%3Fc?tab=deals");
    expect(creatorHref("a", "overview")).toBe("/roster/a");
  });
});

describe("who's free", () => {
  const window = { from: "2026-12-20", to: "2027-01-16" };
  it("draws nothing on top of something else", async () => {
    const { views } = await world();
    for (const view of views) {
      const { slots, lanes } = creatorSlots(view, window, { locale: "en-IN", timeZone: ZONE, dealsWorkspace: true, notClashes: new Set() });
      for (const [index, slot] of slots.entries()) {
        expect(slot.lane).toBeLessThan(lanes);
        for (const other of slots.slice(index + 1)) if (other.lane === slot.lane) expect(overlaps(slot, other)).toBe(false);
      }
    }
  });

  it("marks an ask that runs into a promise, until a person says it isn't one", async () => {
    const { of, ctx } = await world();
    const diya = of(DEMO_ACCOUNT_ID);
    const ask = diya.creator.asks.find((item) => item.clash)!;
    expect(askName(ask)).toBe("Kesar & Clay");
    const kind = (notClashes: ReadonlySet<string>) => creatorSlots(diya, window, { ...ctx, notClashes }).slots.find((slot) => slot.key === `ask-${ask.threadId}`)?.kind;
    expect(kind(new Set())).toBe("clash");
    expect(kind(new Set([clashKey(ask)]))).toBe("ask");
    // Docky's draft offers later dates, and is told not to say why or who.
    const told = otherDatesInstruction(ask, "en-IN");
    expect(told).toContain("after Sun 3 Jan");
    expect(told).toContain("Don't say why");
    expect(told).not.toContain(ask.clash!.brand);
  });

  it("keeps the row clear after a short bar, where its words go", async () => {
    const { of, ctx } = await world();
    const diya = of(DEMO_ACCOUNT_ID);
    const asks = [["a", "2026-12-21", "2026-12-21"], ["b", "2026-12-23", "2027-01-05"]].map(([threadId, from, to]) => ({ ...diya.creator.asks[0]!, threadId: threadId!, from: from!, to: to!, clash: null }));
    const { slots } = creatorSlots({ creator: { ...diya.creator, asks, busy: [] }, live: [], promises: [] }, window, { ...ctx, notClashes: new Set() });
    expect(slots.map((slot) => slot.lane)).toEqual([0, 1]);
  });
});

describe("Docky noticed", () => {
  it("lists clashes, then missing prices, then questions, and drops a clash a person dismissed", async () => {
    const { views } = await world();
    const finds = creatorFinds(views, new Set());
    // Diya has no workshop fee (Tiffin Theory asked) and Rohan no 3-reel price; each also has questions only they can answer.
    expect(finds.map((find) => find.kind)).toEqual(["clash", "no_price", "no_price", "questions", "questions"]);
    const clash = finds[0]!;
    if (clash.kind !== "clash") throw new Error("expected a clash");
    expect(creatorFinds(views, new Set([clashKey(clash.ask)])).map((find) => find.kind)).toEqual(["no_price", "no_price", "questions", "questions"]);
  });
});

describe("the weekly update", () => {
  it("has the last seven days' money, and leaves out anyone who looks like a scam", async () => {
    const { of, ctx } = await world();
    const diya = of(DEMO_ACCOUNT_ID);
    await demoStore.loadLedger();
    const ledger = demoStore.getSnapshot().ledger;
    const input = weeklyInput(diya, ledger, { amounts: true, language: "en" }, ctx);
    const week = ledger.filter((row) => row.igAccountId === DEMO_ACCOUNT_ID && row.closedAt >= NOW - 7 * 86_400_000 && row.closedAt <= NOW);
    expect(input.received.map((item) => item.minor).sort()).toEqual(week.map((row) => row.amountMinor).sort());
    const scams = diya.asking.filter((thread) => thread.scamReason).map((thread) => thread.handle);
    expect(scams).not.toContain(input.asking.biggest?.name);
    // Another creator's sale is never in it.
    expect(weeklyInput(of(IRA), ledger, { amounts: true, language: "en" }, ctx).received).toEqual([]);
  });
});

describe("the cover", () => {
  it("shows what went out first, then what's next, and never a cancelled deal", async () => {
    const { of } = await world();
    const { deals } = of(DEMO_ACCOUNT_ID);
    expect(coverPieces(deals)).toHaveLength(7);
    expect(coverPieces(deals.map((deal) => ({ ...deal, stage: "cancelled" as const })))).toEqual([]);
    expect(coverPieces([])).toEqual([]);
  });
});

describe("a shortlist", () => {
  async function kesar() {
    const { views } = await world();
    const ask = shortlistAsks(views).find((item) => item.ask.threadId === "t-kesar")!;
    const rows = shortlistRows({ views, ask, offers: demoStore.getSnapshot().offers.data!, now: NOW, timeZone: ZONE });
    return { views, ask, rows };
  }

  it("starts with the creator they wrote to, leaves out the disconnected, and fills in what it's for", async () => {
    const { ask, rows } = await kesar();
    expect(rows.map((row) => row.view.creator.id)).toEqual([DEMO_ACCOUNT_ID, ROHAN]);
    expect(askNote(ask.ask, "en-IN")).toBe("2 reels + 3 stories, 1–7 Jan");
  });

  it("tells the team why, and the brand only when", async () => {
    const { ask, rows } = await kesar();
    const mine = rows[0]!;
    expect(mine.freeFrom).toBe("2027-01-04");
    expect(privateNote(mine, "2026-12-20", "en-IN")).toEqual({ text: "No other skincare brands until Sun 3 Jan, for GlowTonic", warn: true, page: "Free from Mon 4 Jan" });
    const page = previewShortlist({
      request: { brandName: askName(ask.ask), note: null, creators: rows.map((row) => ({ igAccountId: row.view.creator.id, freeFrom: row.freeFrom })), showPrices: false, showNumbers: true, threadId: ask.ask.threadId },
      rows, statsOn: new Set([ROHAN]), from: "Diya Mehra Studio", money: { currency: "INR", locale: "en-IN" }, timeZone: ZONE, now: NOW,
    });
    expect(JSON.stringify(page)).not.toMatch(/GlowTonic|skincare brands|igAccountId|ig-demo/);
    expect(page.creators.map((creator) => creator.offers)).toEqual([null, null]);
    // Numbers only for the creator who turned theirs on.
    expect(page.creators[0]!.followers).toBeNull();
    expect(page.creators[1]!.followers).toBeGreaterThan(0);
  });

  it("says when there's no free week, and adds the link to a draft once", () => {
    expect(freeWords(null, "2026-12-20", "en-IN")).toBeNull();
    expect(freeWords("2026-12-20", "2026-12-20", "en-IN")).toBe("Free now");
    expect(privateNote({ clash: null, freeFrom: null }, "2026-12-20", "en-IN").text).toBe("No free week in the next six months");
    const once = withShortlist("Hi!", 2, "https://app.example/s/abc");
    expect(once).toMatch(/^Hi!\n\n.*https:\/\/app\.example\/s\/abc$/s);
    expect(withShortlist(once, 2, "https://app.example/s/abc")).toBe(once);
    expect(withShortlist("", 1, "https://app.example/s/abc").startsWith("\n")).toBe(false);
  });
});

describe("the demo's Creators", () => {
  const shortlist = { brandName: "Kesar & Clay", note: null, creators: [{ igAccountId: DEMO_ACCOUNT_ID, freeFrom: "2027-01-04" }, { igAccountId: ROHAN, freeFrom: null }], showPrices: true, showNumbers: true, threadId: "t-kesar" };

  it("refuses every write while its preview is off, as the API does", async () => {
    previews({});
    await demoStore.refresh();
    const refused = { status: 404, code: "feature_disabled" };
    await expect(demoStore.updateCreator(ROHAN, { goalMinor: 100_00 })).rejects.toMatchObject(refused);
    await expect(demoStore.addCreatorNote(ROHAN, "Hello", "key-12345678")).rejects.toMatchObject(refused);
    await expect(demoStore.deleteCreatorNote(ROHAN, "cnote-1")).rejects.toMatchObject(refused);
    await expect(demoStore.saveBrandPage(ROHAN, EMPTY_BRAND_PAGE)).rejects.toMatchObject(refused);
    await expect(demoStore.createShortlist(shortlist)).rejects.toMatchObject(refused);
    await expect(demoStore.revokeShortlist("x")).rejects.toMatchObject(refused);
    // The seeds that came with the previews go too.
    expect(JSON.stringify(demoStore.getSnapshot().deals.data ?? [])).not.toMatch(/DEMOGLOW1|No other skincare brands/);
  });

  it("sets who looks after a creator, and refuses someone who isn't on the team", async () => {
    await demoStore.loadSeats();
    const people = demoStore.getSnapshot().seats.data!;
    const after = await demoStore.updateCreator(IRA, { lookedAfterBySeatId: people[0]!.id, goalMinor: 150_000_00 });
    const ira = after.creators.find((creator) => creator.id === IRA)!;
    expect((ira.lookedAfterBy as CreatorPerson).seatId).toBe(people[0]!.id);
    expect(ira.goalMinor).toBe(150_000_00);
    await expect(demoStore.updateCreator(IRA, { lookedAfterBySeatId: "seat-nobody" })).rejects.toMatchObject({ status: 404 });
    await expect(demoStore.updateCreator("ig-someone-else", { goalMinor: null })).rejects.toMatchObject({ status: 404 });
    await demoStore.updateCreator(IRA, { lookedAfterBySeatId: null, goalMinor: null });
  });

  it("adds a note once however often it's sent, and only for that creator", async () => {
    const first = await demoStore.addCreatorNote(ROHAN, "  Away on Fridays. ", "key-abcdefgh");
    const again = await demoStore.addCreatorNote(ROHAN, "Away on Fridays.", "key-abcdefgh");
    expect(again.id).toBe(first.id);
    expect(first).toMatchObject({ body: "Away on Fridays.", mine: true });
    await demoStore.loadCreatorNotes(ROHAN);
    expect(demoStore.getSnapshot().creatorNotes.data!.notes.filter((note) => note.body === "Away on Fridays.")).toHaveLength(1);
    await demoStore.loadCreatorNotes(DEMO_ACCOUNT_ID);
    expect(demoStore.getSnapshot().creatorNotes.data!.notes.some((note) => note.body === "Away on Fridays.")).toBe(false);
    await demoStore.deleteCreatorNote(ROHAN, first.id);
  });

  it("opens a shortlist by its link, with no reasons or ids on it, until it's turned off", async () => {
    const made = await demoStore.createShortlist(shortlist);
    const page = await demoStore.loadPublicShortlist(made.token);
    expect(page).toMatchObject({ brandName: "Kesar & Clay", creators: [{ handle: "diya.moves", freeFrom: "2027-01-04" }, { handle: "rohan.cooks", freeFrom: null }] });
    expect(JSON.stringify(page)).not.toMatch(/ig-demo|t-kesar|GlowTonic|"id"/);
    expect(await demoStore.loadPublicShortlist("not-a-token")).toBeNull();
    await demoStore.revokeShortlist(made.id);
    expect(await demoStore.loadPublicShortlist(made.token)).toBeNull();
  });

  it("shows brands only what was picked, and nothing extra while the preview is off", async () => {
    const token = await demoStore.setRateCardLink(DEMO_ACCOUNT_ID, true);
    expect((await demoStore.loadPublicRateCard(token!))?.page).toBeUndefined();
    await demoStore.saveBrandPage(DEMO_ACCOUNT_ID, { posts: [], freeDates: true, brands: ["glowtonic.in"] });
    const card = await demoStore.loadPublicRateCard(token!);
    expect(card?.page?.freeFrom).toBe("2027-01-04");
    expect(JSON.stringify(card?.page)).not.toMatch(/Minor|75000|Pune Run Expo/);
    previews({ ...ON, brandPage: false });
    await demoStore.refresh();
    expect((await demoStore.loadPublicRateCard(token!))?.page).toBeUndefined();
    await demoStore.setRateCardLink(DEMO_ACCOUNT_ID, false);
  });

  it("shows one creator on Solo and Studio, and everyone again on Roster", async () => {
    for (const [plan, seats] of [["solo", 1], ["studio", 2]] as const) {
      previews(ON, plan);
      await demoStore.refresh();
      await Promise.all([demoStore.loadCreators(), demoStore.loadSeats(), demoStore.loadSettings()]);
      const snapshot = demoStore.getSnapshot();
      expect(snapshot.settings.data).toMatchObject({ tier: plan });
      expect(snapshot.creators.data!.creators.map((creator) => creator.id)).toEqual([DEMO_ACCOUNT_ID]);
      expect(snapshot.seats.data).toHaveLength(seats);
      expect(snapshot.threads.every((thread) => thread.igAccountId === DEMO_ACCOUNT_ID)).toBe(true);
    }
    previews(ON);
    await demoStore.refresh();
    await demoStore.loadCreators();
    expect(demoStore.getSnapshot().creators.data!.creators).toHaveLength(3);
  });
});
