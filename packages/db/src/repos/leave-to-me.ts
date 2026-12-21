import { DomainError, LeaveToMeSchema, parseLeaveToMe, type LeaveToMe, type LeaveToMeResponse } from "@dealdock/core";
import type { Prisma } from "@prisma/client";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { creatorAccountOf, requireIgAccountInOrg, requireSeatInOrg } from "../seat-scope";

/** Leave to me (flag leaveToMe) for one creator account; an email inbox reads its creator's. Never another org's. */
export async function getLeaveToMe(orgId: OrgId, accountId: string): Promise<LeaveToMeResponse> {
  const igAccountId = await creatorAccountOf(orgId, accountId);
  const account = await prisma.igAccount.findFirst({ where: { id: igAccountId, orgId }, select: { leaveToMe: true } });
  if (!account) throw new DomainError("ig_account_not_in_org", 404);
  return { igAccountId, settings: parseLeaveToMe(account.leaveToMe), saved: account.leaveToMe !== null };
}

/** Drafts written from now on follow it. What was turned on or off is in the audit row; the creator's own words aren't. */
export async function saveLeaveToMe(orgId: OrgId, igAccountId: string, seatId: string, input: LeaveToMe): Promise<LeaveToMeResponse> {
  await requireSeatInOrg(orgId, seatId);
  await requireIgAccountInOrg(orgId, igAccountId);
  const parsed = LeaveToMeSchema.safeParse(input);
  if (!parsed.success) throw new DomainError("invalid_leave_to_me", 400);
  await prisma.$transaction(async (tx) => {
    await tx.igAccount.update({ where: { id: igAccountId }, data: { leaveToMe: parsed.data as unknown as Prisma.InputJsonValue } });
    await writeAudit(tx, {
      orgId, seatId, action: "leave_to_me.updated", entityType: "ig_account", entityId: igAccountId,
      detail: { topics: Object.entries(parsed.data.topics).filter(([, on]) => on).map(([id]) => id), own: parsed.data.custom.filter((topic) => topic.on).length },
    });
  });
  return getLeaveToMe(orgId, igAccountId);
}
