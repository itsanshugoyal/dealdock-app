import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

const clerk = vi.hoisted(() => ({ createOrganizationInvitation: vi.fn(), getOrganizationInvitationList: vi.fn(), revokeOrganizationInvitation: vi.fn(), deleteOrganizationMembership: vi.fn() }));
vi.mock("@clerk/backend", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@clerk/backend")>()),
  createClerkClient: () => ({ organizations: clerk }),
}));
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  inviteSeat: vi.fn(),
  removeSeat: vi.fn(),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => { req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" }; },
}));

const app = buildServer();
app.log.level = "silent";
const invite = () => app.inject({ method: "POST", url: "/seats/invite", payload: { email: "asha@example.test", role: "assistant" } });
const remove = () => app.inject({ method: "DELETE", url: "/seats/seat_2" });
const refused = (code: string) => Object.assign(new Error("Unprocessable"), { errors: [{ code }] });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_x");
  vi.stubEnv("WEB_APP_URL", "https://app.example.test");
  vi.mocked(db.isOrgReadOnly).mockResolvedValue(false);
  vi.mocked(db.inviteSeat).mockResolvedValue({ id: "seat_2", role: "assistant" } as Awaited<ReturnType<typeof db.inviteSeat>>);
  vi.mocked(db.removeSeat).mockResolvedValue({ clerkUserId: "invited:asha@example.test", email: "asha@example.test" });
  clerk.createOrganizationInvitation.mockResolvedValue({ id: "inv_1" });
  clerk.getOrganizationInvitationList.mockResolvedValue({ data: [{ id: "inv_0", emailAddress: "other@example.test" }, { id: "inv_1", emailAddress: "Asha@example.test" }], totalCount: 2 });
});
afterEach(() => vi.unstubAllEnvs());

describe("inviting a teammate", () => {
  it("has Clerk email them a link into this workspace, as a member and not an admin", async () => {
    const answer = await invite();
    expect([answer.statusCode, answer.json()]).toEqual([200, { seatId: "seat_2", role: "assistant" }]);
    expect(clerk.createOrganizationInvitation).toHaveBeenCalledWith({
      organizationId: "org_1", inviterUserId: "user_1", emailAddress: "asha@example.test", role: "org:member", redirectUrl: "https://app.example.test/sign-in",
    });
  });

  it("takes the seat back and says so when the email can't go out", async () => {
    clerk.createOrganizationInvitation.mockRejectedValue(refused("organization_membership_quota_exceeded"));
    const answer = await invite();
    expect([answer.statusCode, answer.json()]).toEqual([502, { error: "invite_not_sent" }]);
    expect(db.removeSeat).toHaveBeenCalledWith("org_1", "seat_2", "seat_1");
  });

  it("keeps the seat for someone already in the sign-in organisation: they only need to open DealDock", async () => {
    clerk.createOrganizationInvitation.mockRejectedValue(refused("already_a_member_in_organization"));
    expect((await invite()).statusCode).toBe(200);
    expect(db.removeSeat).not.toHaveBeenCalled();
  });

  it("sends nothing when the plan has no seat left", async () => {
    vi.mocked(db.inviteSeat).mockRejectedValue(new Error("seat_limit: solo allows 1"));
    expect((await invite()).statusCode).toBe(409);
    expect(clerk.createOrganizationInvitation).not.toHaveBeenCalled();
  });
});

describe("removing a teammate", () => {
  it("withdraws an invitation nobody has accepted, so its link stops working", async () => {
    expect((await remove()).json()).toEqual({ removed: true });
    expect(clerk.revokeOrganizationInvitation).toHaveBeenCalledExactlyOnceWith({ organizationId: "org_1", invitationId: "inv_1", requestingUserId: "user_1" });
    expect(clerk.deleteOrganizationMembership).not.toHaveBeenCalled();
  });

  it("takes someone who joined out of the sign-in organisation", async () => {
    vi.mocked(db.removeSeat).mockResolvedValue({ clerkUserId: "user_2", email: "asha@example.test" });
    await remove();
    expect(clerk.deleteOrganizationMembership).toHaveBeenCalledExactlyOnceWith({ organizationId: "org_1", userId: "user_2" });
  });

  it("still removes them when Clerk doesn't answer: the seat is what gives access", async () => {
    clerk.getOrganizationInvitationList.mockRejectedValue(new Error("timeout"));
    expect((await remove()).statusCode).toBe(200);
  });
});
