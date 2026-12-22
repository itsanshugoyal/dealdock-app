import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import type { CreatorsResponse, PublicShortlist, ShortlistDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

const seat = vi.hoisted(() => ({ role: "creator" }));
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  countCreators: vi.fn(),
  listCreators: vi.fn(),
  updateCreator: vi.fn(),
  listCreatorNotes: vi.fn(),
  addCreatorNote: vi.fn(),
  deleteCreatorNote: vi.fn(),
  listAuditRows: vi.fn(),
  getBrandPage: vi.fn(),
  saveBrandPage: vi.fn(),
  listShortlists: vi.fn(),
  createShortlist: vi.fn(),
  revokeShortlist: vi.fn(),
  getPublicShortlist: vi.fn(),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => { req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: seat.role }; },
}));

const app = buildServer();
app.log.level = "silent";
const everyone: CreatorsResponse = { limit: 5, creators: [] };
const note = { body: "Prefers a call on Mondays.", idempotencyKey: "note-key-1" };
const page = { posts: ["deal_1:p1"], freeDates: true, brands: ["GlowTonic"] };
const shortlist = { brandName: "Kesar & Clay", note: null, creators: [{ igAccountId: "ig_1", freeFrom: "2027-01-04" }], showPrices: true, showNumbers: false, threadId: null };
const stored: ShortlistDto = { ...shortlist, id: "sl_1", token: "t".repeat(32), createdAt: "2026-12-18T00:00:00.000Z", expiresAt: "2027-01-17T00:00:00.000Z", revokedAt: null };
const call = (method: "GET" | "PUT" | "POST" | "DELETE", url: string, payload?: object) => app.inject({ method, url, ...(payload ? { payload } : {}) });
const on = (...names: string[]) => names.forEach((name) => vi.stubEnv(`FEATURE_${name}_ENABLED`, "true"));

beforeEach(() => {
  seat.role = "creator";
  vi.clearAllMocks();
  vi.mocked(db.isOrgReadOnly).mockResolvedValue(false);
  vi.mocked(db.countCreators).mockResolvedValue(3);
  vi.mocked(db.listCreators).mockResolvedValue(everyone);
  vi.mocked(db.listCreatorNotes).mockResolvedValue([]);
  vi.mocked(db.addCreatorNote).mockResolvedValue({ id: "note_1", body: note.body, createdAt: "2026-12-18T00:00:00.000Z", author: null, mine: true });
  vi.mocked(db.listAuditRows).mockResolvedValue([]);
  vi.mocked(db.getBrandPage).mockResolvedValue({ igAccountId: "ig_1", page });
  vi.mocked(db.saveBrandPage).mockResolvedValue({ igAccountId: "ig_1", page });
  vi.mocked(db.listShortlists).mockResolvedValue([stored]);
  vi.mocked(db.createShortlist).mockResolvedValue(stored);
  vi.mocked(db.revokeShortlist).mockResolvedValue({ ...stored, revokedAt: "2026-12-19T00:00:00.000Z" });
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("with their flags off", () => {
  it("every route answers feature_disabled and reads nothing", async () => {
    const answers = [
      await call("GET", "/creators"), await call("PUT", "/creators/ig_1", { goalMinor: 100 }), await call("GET", "/creators/ig_1/notes"), await call("POST", "/creators/ig_1/notes", note),
      await call("DELETE", "/creators/ig_1/notes/note_1"), await call("GET", "/creators/ig_1/activity"), await call("GET", "/creators/ig_1/brand-page"), await call("PUT", "/creators/ig_1/brand-page", page),
      await call("GET", "/shortlists"), await call("POST", "/shortlists", shortlist), await call("DELETE", "/shortlists/sl_1"), await call("GET", `/public/shortlists/${stored.token}`),
    ];
    for (const answer of answers) expect([answer.statusCode, answer.json()]).toEqual([404, { error: "feature_disabled" }]);
    for (const fn of [db.listCreators, db.updateCreator, db.addCreatorNote, db.deleteCreatorNote, db.listAuditRows, db.saveBrandPage, db.createShortlist, db.getPublicShortlist]) expect(fn).not.toHaveBeenCalled();
  });

  it("the public rate card isn't asked for the new parts", async () => {
    const card = vi.spyOn(db, "getPublicRateCard").mockResolvedValue(null);
    await call("GET", `/public/rate-cards/${stored.token}`);
    expect(card.mock.lastCall?.[1]).toMatchObject({ page: false });
    on("BRAND_PAGE");
    await call("GET", `/public/rate-cards/${stored.token}`);
    expect(card.mock.lastCall?.[1]).toMatchObject({ page: true, knowledge: false });
  });
});

describe("creators", () => {
  beforeEach(() => on("CREATOR_PAGES"));

  it("leave out what other flags keep off", async () => {
    expect((await call("GET", "/creators")).json()).toEqual(everyone);
    expect(db.listCreators).toHaveBeenLastCalledWith("org_1", { knowledge: false, profile: false, dealRead: false, invoices: true });
    on("CREATOR_KNOWLEDGE", "DEAL_READ");
    await call("GET", "/creators");
    expect(db.listCreators).toHaveBeenLastCalledWith("org_1", { knowledge: true, profile: false, dealRead: true, invoices: true });
  });

  it("are for those who see the roster, or for everyone when there's only one", async () => {
    seat.role = "assistant";
    expect((await call("GET", "/creators")).statusCode).toBe(403);
    expect((await call("POST", "/creators/ig_1/notes", note)).statusCode).toBe(403);
    vi.mocked(db.countCreators).mockResolvedValue(1);
    expect((await call("GET", "/creators")).statusCode).toBe(200);
    expect((await call("POST", "/creators/ig_1/notes", note)).statusCode).toBe(201);
    // Goals and labels stay with the owner and managers.
    expect((await call("PUT", "/creators/ig_1", { goalMinor: 100 })).statusCode).toBe(403);
    seat.role = "manager";
    expect((await call("GET", "/creators")).statusCode).toBe(200);
    expect((await call("PUT", "/creators/ig_1", { goalMinor: 100 })).statusCode).toBe(200);
  });

  it("change only with a valid goal, person or cover, and answer with everyone", async () => {
    const cover = { seatId: "seat_2", from: "2026-12-24", to: "2027-01-01" };
    expect((await call("PUT", "/creators/ig_1", { lookedAfterBySeatId: "seat_2", cover })).json()).toEqual(everyone);
    expect(db.updateCreator).toHaveBeenCalledWith("org_1", "seat_1", "ig_1", { lookedAfterBySeatId: "seat_2", cover });
    for (const bad of [{}, { goalMinor: -1 }, { goalMinor: 1.5 }, { cover: { ...cover, to: "2026-12-01" } }, { handle: "someone" }]) expect((await call("PUT", "/creators/ig_1", bad)).statusCode).toBe(400);
    expect(db.updateCreator).toHaveBeenCalledTimes(1);
  });

  it("have notes with words and a key, and activity for those who can read the log", async () => {
    expect((await call("POST", "/creators/ig_1/notes", { ...note, body: "  " })).statusCode).toBe(400);
    expect((await call("POST", "/creators/ig_1/notes", { body: "x" })).statusCode).toBe(400);
    expect((await call("DELETE", "/creators/ig_1/notes/note_1")).json()).toEqual({ deleted: true });
    expect((await call("GET", "/creators/ig_1/activity")).json()).toEqual({ rows: [] });
    expect(db.listAuditRows).toHaveBeenLastCalledWith("org_1", 100, "ig_1");
    seat.role = "assistant";
    vi.mocked(db.countCreators).mockResolvedValue(1);
    expect((await call("GET", "/creators/ig_1/activity")).statusCode).toBe(403);
  });

  it("change nothing once the workspace is read-only", async () => {
    vi.mocked(db.isOrgReadOnly).mockResolvedValue(true);
    expect((await call("PUT", "/creators/ig_1", { goalMinor: 100 })).statusCode).toBe(403);
    expect((await call("POST", "/creators/ig_1/notes", note)).statusCode).toBe(403);
    expect((await call("GET", "/creators")).statusCode).toBe(200);
  });
});

describe("what brands see", () => {
  it("is saved by the owner or a manager, without the Creators flag", async () => {
    on("BRAND_PAGE");
    expect((await call("GET", "/creators/ig_1/brand-page")).json()).toEqual({ igAccountId: "ig_1", page });
    expect((await call("PUT", "/creators/ig_1/brand-page", page)).statusCode).toBe(200);
    expect((await call("PUT", "/creators/ig_1/brand-page", { ...page, amounts: true })).statusCode).toBe(400);
    seat.role = "assistant";
    expect((await call("PUT", "/creators/ig_1/brand-page", page)).statusCode).toBe(403);
  });
});

describe("shortlists", () => {
  beforeEach(() => on("BRAND_SHORTLIST"));

  it("get a fresh unguessable link each time", async () => {
    expect((await call("POST", "/shortlists", shortlist)).statusCode).toBe(201);
    await call("POST", "/shortlists", shortlist);
    const tokens = vi.mocked(db.createShortlist).mock.calls.map((args) => args[3]);
    expect(tokens[0]).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(tokens[0]).not.toBe(tokens[1]);
    expect((await call("POST", "/shortlists", { ...shortlist, creators: [] })).statusCode).toBe(400);
    expect((await call("DELETE", "/shortlists/sl_1")).json().revokedAt).toBeTruthy();
    seat.role = "assistant";
    expect((await call("GET", "/shortlists")).statusCode).toBe(403);
  });

  it("open for a brand without signing in, and are never cached or indexed", async () => {
    const shown: PublicShortlist = { brandName: "Kesar & Clay", note: null, from: "Moves & Co", createdAt: stored.createdAt, currencyCode: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", creators: [] };
    vi.mocked(db.getPublicShortlist).mockResolvedValue(shown);
    const answer = await call("GET", `/public/shortlists/${stored.token}`);
    expect(answer.json()).toEqual(shown);
    expect(answer.headers["cache-control"]).toBe("no-store");
    expect(answer.headers["x-robots-tag"]).toBe("noindex, nofollow");
    vi.mocked(db.getPublicShortlist).mockResolvedValue(null);
    expect((await call("GET", `/public/shortlists/${stored.token}`)).json()).toEqual({ error: "not_found" });
    vi.mocked(db.getPublicShortlist).mockClear();
    expect((await call("GET", "/public/shortlists/nope")).statusCode).toBe(404);
    expect(db.getPublicShortlist).not.toHaveBeenCalled();
  });
});
