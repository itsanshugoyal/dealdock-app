import { createClerkClient } from "@clerk/backend";

/**
 * A teammate needs two things: a Seat here (what they may do) and membership of
 * the workspace's Clerk organization (what their session can open). Clerk emails
 * the invitation; its link signs them up or in and adds them as a plain member.
 * The web then claims their Seat through POST /seats/activate.
 */
function organizations() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  return secretKey ? createClerkClient({ secretKey }).organizations : null;
}

function clerkCodes(error: unknown): string[] {
  const errors = (error as { errors?: Array<{ code?: string }> } | null)?.errors;
  return Array.isArray(errors) ? errors.map((item) => item.code ?? "") : [];
}

/** Throws when the email didn't go out. Local development without Clerk sends nothing. */
export async function emailTeamInvite(input: { orgId: string; email: string; inviterClerkId: string }): Promise<void> {
  const clerk = organizations();
  if (!clerk) return;
  try {
    await clerk.createOrganizationInvitation({
      organizationId: input.orgId,
      inviterUserId: input.inviterClerkId,
      emailAddress: input.email,
      role: "org:member",
      redirectUrl: `${process.env.WEB_APP_URL ?? "http://localhost:3100"}/sign-in`,
    });
  } catch (error) {
    // Already in the organization (an earlier invite): their next visit claims the seat.
    if (clerkCodes(error).includes("already_a_member_in_organization")) return;
    throw error;
  }
}

/** After a seat is removed: withdraw its unanswered invitation, or take the person out of the organization. */
export async function withdrawTeamAccess(input: { orgId: string; clerkUserId: string; email: string; removedByClerkId: string }): Promise<void> {
  const clerk = organizations();
  if (!clerk) return;
  if (!input.clerkUserId.startsWith("invited:")) {
    await clerk.deleteOrganizationMembership({ organizationId: input.orgId, userId: input.clerkUserId });
    return;
  }
  const { data } = await clerk.getOrganizationInvitationList({ organizationId: input.orgId, status: ["pending"], limit: 100 });
  const email = input.email.toLowerCase();
  for (const invitation of data) {
    if (invitation.emailAddress.toLowerCase() === email) await clerk.revokeOrganizationInvitation({ organizationId: input.orgId, invitationId: invitation.id, requestingUserId: input.removedByClerkId });
  }
}
