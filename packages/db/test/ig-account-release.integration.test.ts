import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * An Instagram account or Gmail inbox already linked to another workspace moves only
 * when that link no longer counts (disconnected there, that workspace being deleted)
 * or the person connecting runs both workspaces. The old workspace keeps its history.
 */
const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("connecting an account linked to another workspace", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;
  const orgs: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.TOKEN_ENCRYPTION_KEY ||= "11".repeat(32);
    vi.resetModules();
    db = await import("../src/index");
    ({ prisma } = await import("../src/client"));
  }, 60000);
  afterAll(async () => {
    for (const id of orgs) await db.hardDeleteOrg(id).catch(() => undefined);
    await prisma?.$disconnect();
  });

  /** A workspace whose creator seat belongs to `clerkUserId`, with its own fixture Instagram account. */
  async function workspace(label: string, clerkUserId = `${crypto.randomUUID()}-${label}`) {
    const created = await db.createOrganizationWithCreator({
      name: label, tier: "roster", currencyCode: "INR", timezone: "Asia/Kolkata",
      creator: { clerkUserId, email: `${clerkUserId}@example.test` },
      igAccount: { igUserId: `${crypto.randomUUID()}-fixture`, handle: `${label}.fixture`, accountType: "creator" },
    });
    orgs.push(created.org.id);
    return { orgId: db.asOrgId(created.org.id), clerkUserId, seatId: created.seat.id };
  }

  /** `holder` has `igUserId` connected (with a thread on it), as the old workspace. */
  async function linked(holder: Awaited<ReturnType<typeof workspace>>, igUserId: string) {
    const account = await db.connectGraphAccount(holder.orgId, { igUserId, handle: "shared", accountType: "creator", accessToken: "IGQ.old" });
    const thread = await prisma.thread.create({ data: { orgId: holder.orgId, igAccountId: account.id, igThreadId: `t-${igUserId}`, participantHandle: "brand", participantIgId: `p-${igUserId}`, lastMessageAt: new Date() } });
    return { account, thread };
  }

  const connect = (orgId: Awaited<ReturnType<typeof workspace>>["orgId"], igUserId: string, claimantClerkUserId?: string) =>
    db.connectGraphAccount(orgId, { igUserId, handle: "shared", accountType: "creator", accessToken: "IGQ.new", ...(claimantClerkUserId ? { claimantClerkUserId } : {}) });

  /** The old workspace keeps its row (and the thread on it), released: marked id, no tokens, audited without a seat. */
  async function expectReleased(old: { orgId: string; accountId: string; threadId: string }, igUserId: string) {
    const row = await prisma.igAccount.findUniqueOrThrow({ where: { id: old.accountId } });
    expect(row).toMatchObject({ orgId: old.orgId, igUserId: `${igUserId}${db.RELEASED_MARK}${old.accountId}`, status: "disconnected", accessTokenEnc: null, refreshTokenEnc: null });
    expect(row.disconnectedAt).not.toBeNull();
    expect((await prisma.thread.findUniqueOrThrow({ where: { id: old.threadId } })).igAccountId).toBe(old.accountId);
    expect(await prisma.auditLog.count({ where: { orgId: old.orgId, action: "ig.released", entityId: old.accountId, seatId: null } })).toBe(1);
  }

  it("refuses an account still live in someone else's workspace, and changes nothing there", async () => {
    const igUserId = `${crypto.randomUUID()}-live`;
    const holder = await workspace("holder");
    const { account } = await linked(holder, igUserId);
    const other = await workspace("other");
    await expect(connect(other.orgId, igUserId, other.clerkUserId)).rejects.toMatchObject({ code: "account_connected_to_other_org", status: 409 });
    expect(await prisma.igAccount.findUniqueOrThrow({ where: { id: account.id } })).toMatchObject({ orgId: holder.orgId, igUserId, status: "active" });
  });

  it("refuses a teammate who can't manage settings in the other workspace", async () => {
    const igUserId = `${crypto.randomUUID()}-teammate`;
    const holder = await workspace("holder-team");
    await linked(holder, igUserId);
    const mine = await workspace("mine-team");
    const user = await prisma.user.findUniqueOrThrow({ where: { clerkUserId: mine.clerkUserId } });
    await prisma.seat.create({ data: { orgId: holder.orgId, userId: user.id, role: "manager" } });
    await expect(connect(mine.orgId, igUserId, mine.clerkUserId)).rejects.toMatchObject({ code: "account_connected_to_other_org" });
  });

  it("takes over an account that was disconnected in the other workspace", async () => {
    const igUserId = `${crypto.randomUUID()}-disconnected`;
    const holder = await workspace("holder-disc");
    const { account, thread } = await linked(holder, igUserId);
    await db.disconnectAccount(holder.orgId, account.id, holder.seatId);
    const other = await workspace("other-disc");
    const moved = await connect(other.orgId, igUserId);
    expect(moved).toMatchObject({ orgId: other.orgId, igUserId, status: "active" });
    expect(moved.id).not.toBe(account.id);
    await expectReleased({ orgId: holder.orgId, accountId: account.id, threadId: thread.id }, igUserId);
  });

  it("takes over a live account when the other workspace is being deleted", async () => {
    const igUserId = `${crypto.randomUUID()}-deleting`;
    const holder = await workspace("holder-del");
    const { account, thread } = await linked(holder, igUserId);
    await prisma.organization.update({ where: { id: holder.orgId }, data: { deletionRequestedAt: new Date() } });
    const other = await workspace("other-del");
    expect(await connect(other.orgId, igUserId)).toMatchObject({ orgId: other.orgId, igUserId });
    await expectReleased({ orgId: holder.orgId, accountId: account.id, threadId: thread.id }, igUserId);
  });

  it("moves a live account when the person connecting runs both workspaces", async () => {
    const igUserId = `${crypto.randomUUID()}-mine`;
    const clerkUserId = `${crypto.randomUUID()}-owner`;
    const first = await workspace("first", clerkUserId);
    const { account, thread } = await linked(first, igUserId);
    const second = await workspace("second", clerkUserId);
    expect(await connect(second.orgId, igUserId, clerkUserId)).toMatchObject({ orgId: second.orgId, igUserId, status: "active" });
    await expectReleased({ orgId: first.orgId, accountId: account.id, threadId: thread.id }, igUserId);
    // Webhooks for the account now reach only the new workspace.
    expect((await db.findAccountByPlatformUserId(igUserId))?.orgId).toBe(second.orgId);
    // And back again: the released row stays history, the first workspace gets a fresh one.
    const back = await connect(first.orgId, igUserId, clerkUserId);
    expect(back.id).not.toBe(account.id);
    expect(back.orgId).toBe(first.orgId);
  });

  it("a released account no longer takes the old workspace's place on its plan", async () => {
    const igUserId = `${crypto.randomUUID()}-cap`;
    const clerkUserId = `${crypto.randomUUID()}-cap-owner`;
    const solo = await workspace("cap-solo", clerkUserId);
    await prisma.organization.update({ where: { id: solo.orgId }, data: { tier: "solo" } });
    await prisma.igAccount.deleteMany({ where: { orgId: solo.orgId } });
    await linked(solo, igUserId);
    const second = await workspace("cap-second", clerkUserId);
    await connect(second.orgId, igUserId, clerkUserId);
    // Solo allows one account: the released one doesn't count, so another can connect.
    expect(await connect(solo.orgId, `${crypto.randomUUID()}-next`)).toMatchObject({ orgId: solo.orgId, status: "active" });
  });

  /** A Solo workspace (one Instagram account) with `igUserId` connected and nothing else. */
  async function solo(label: string, igUserId: string) {
    const org = await workspace(label);
    await prisma.organization.update({ where: { id: org.orgId }, data: { tier: "solo" } });
    await prisma.igAccount.deleteMany({ where: { orgId: org.orgId } });
    return { ...org, ...(await linked(org, igUserId)) };
  }

  it("a disconnected account frees its place, and its history stays", async () => {
    const mine = await solo("swap", `${crypto.randomUUID()}-first`);
    await expect(connect(mine.orgId, `${crypto.randomUUID()}-early`)).rejects.toMatchObject({ code: "ig_account_limit:1" });
    await db.disconnectAccount(mine.orgId, mine.account.id, mine.seatId);
    expect(await connect(mine.orgId, `${crypto.randomUUID()}-second`)).toMatchObject({ orgId: mine.orgId, status: "active" });
    // Onboarding's voice step and scan use the first account: the one in use.
    expect((await db.getOnboardingProfile(mine.orgId))?.igAccounts.map((account) => account.status)).toEqual(["active", "disconnected"]);
    expect((await prisma.thread.findUniqueOrThrow({ where: { id: mine.thread.id } })).igAccountId).toBe(mine.account.id);
  });

  it("reconnecting a disconnected account needs a free place too", async () => {
    const firstId = `${crypto.randomUUID()}-back`;
    const mine = await solo("swap-back", firstId);
    await db.disconnectAccount(mine.orgId, mine.account.id, mine.seatId);
    const second = await connect(mine.orgId, `${crypto.randomUUID()}-now`);
    await expect(connect(mine.orgId, firstId)).rejects.toMatchObject({ code: "ig_account_limit:1", status: 409 });
    expect((await prisma.igAccount.findUniqueOrThrow({ where: { id: mine.account.id } })).status).toBe("disconnected");
    await db.disconnectAccount(mine.orgId, second.id, mine.seatId);
    expect(await connect(mine.orgId, firstId)).toMatchObject({ id: mine.account.id, status: "active" });
  });

  it("an account whose access ran out keeps its place and reconnects", async () => {
    const igUserId = `${crypto.randomUUID()}-expired`;
    const mine = await solo("expired", igUserId);
    await db.markTokenExpired(mine.orgId, mine.account.id);
    await expect(connect(mine.orgId, `${crypto.randomUUID()}-other`)).rejects.toMatchObject({ code: "ig_account_limit:1" });
    expect(await connect(mine.orgId, igUserId)).toMatchObject({ id: mine.account.id, status: "active" });
  });

  it("a new Gmail inbox joins the account in use, not a disconnected one", async () => {
    const mine = await solo("swap-inbox", `${crypto.randomUUID()}-old`);
    await db.disconnectAccount(mine.orgId, mine.account.id, mine.seatId);
    const second = await connect(mine.orgId, `${crypto.randomUUID()}-live`);
    expect((await db.resolveInboxOwner(mine.orgId))?.id).toBe(second.id);
  });

  it("Meta's data deletion still finds a released row", async () => {
    const igUserId = `${crypto.randomUUID()}-meta`;
    const clerkUserId = `${crypto.randomUUID()}-meta-owner`;
    const first = await workspace("meta-first", clerkUserId);
    const { account } = await linked(first, igUserId);
    const second = await workspace("meta-second", clerkUserId);
    const moved = await connect(second.orgId, igUserId, clerkUserId);
    await db.createMetaDeletionRequest(igUserId);
    await db.processPendingMetaDeletions();
    expect(await prisma.igAccount.count({ where: { id: { in: [account.id, moved.id] } } })).toBe(0);
  });

  it("moves a Gmail inbox only when it was disconnected in the other workspace", async () => {
    const holder = await workspace("gmail-holder");
    const other = await workspace("gmail-other");
    const ownerOf = async (orgId: string) => (await prisma.igAccount.findFirstOrThrow({ where: { orgId, platform: "instagram" } })).id;
    const address = `${crypto.randomUUID()}@example.test`;
    const inbox = (orgId: typeof holder.orgId, ownerAccountId: string) =>
      db.connectEmailAccount(orgId, { ownerAccountId, address, accessToken: "ya29", refreshToken: "1//r", expiresIn: 3600 });
    const first = await inbox(holder.orgId, await ownerOf(holder.orgId));
    await expect(inbox(other.orgId, await ownerOf(other.orgId))).rejects.toMatchObject({ code: "account_connected_to_other_org" });
    await db.disconnectAccount(holder.orgId, first.id, holder.seatId, "email");
    const moved = await inbox(other.orgId, await ownerOf(other.orgId));
    expect(moved).toMatchObject({ orgId: other.orgId, igUserId: address, status: "active" });
    expect(await prisma.igAccount.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ orgId: holder.orgId, igUserId: `${address}${db.RELEASED_MARK}${first.id}`, refreshTokenEnc: null });
    expect(await prisma.auditLog.count({ where: { orgId: holder.orgId, action: "email.released", entityId: first.id } })).toBe(1);
  });
});
