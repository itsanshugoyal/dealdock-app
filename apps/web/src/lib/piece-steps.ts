import { isContentDeliverable, isStoryDeliverable, pieceStage, resultsDueAt, type DealDeliverable, type DealDto, type PieceStage } from "@dealdock/core";
import { weekdayDate, weekdayDateTime } from "./deal-words";

/**
 * The steps a piece goes through (08 · B1), by kind of piece: a reel or post with a brand review has up to
 * six (Brief, Draft v1, Changes asked, Round 2, Live, Results), one approved first time has five, a story
 * three (Brief, Live, Numbers) and a session or event three (Booked, Happens, Done). Pure: the page draws it.
 */

export interface PieceStep {
  id: string;
  label: string;
  /** The small line under the label: a date, "waiting", "due Sat 26". */
  when: string | null;
  state: "done" | "current" | "next";
}

interface StepContext {
  timeZone: string;
  locale?: string;
  now: number;
}

const rank = (status: DealDeliverable["status"]) => ["todo", "drafting", "approval", "approved", "posted", "results"].indexOf(status ?? "todo");

export function pieceSteps(deal: DealDto, item: DealDeliverable, ctx: StepContext): PieceStep[] {
  const locale = ctx.locale ?? "en-IN";
  const day = (at: string | null | undefined) => (at ? weekdayDate(at, locale, ctx.timeZone) : null);
  const status = item.status ?? (item.done ? "posted" : "todo");
  const posted = rank(status) >= rank("posted") || item.done;
  const resultsSent = status === "results";
  const resultsDue = resultsDueAt(deal, item);
  const finish = (steps: Array<Omit<PieceStep, "state"> & { done: boolean }>): PieceStep[] => {
    let currentSet = false;
    return steps.map(({ done, ...step }) => {
      if (done) return { ...step, state: "done" as const };
      if (!currentSet) { currentSet = true; return { ...step, state: "current" as const }; }
      return { ...step, state: "next" as const };
    });
  };

  if (!isContentDeliverable(item)) {
    return finish([
      { id: "booked", label: "Booked", when: day(deal.agreedAt), done: true },
      { id: "happens", label: "Happens", when: item.dueAt ? weekdayDateTime(item.dueAt, locale, ctx.timeZone).replace(/, 12 pm$/, "") : null, done: posted },
      { id: "done", label: "Done", when: posted ? day(item.postedAt ?? item.dueAt) : "mark it done", done: posted },
    ]);
  }
  if (isStoryDeliverable(item.label)) {
    return finish([
      { id: "brief", label: "Brief", when: day(deal.agreedAt), done: true },
      { id: "live", label: "Live", when: day(item.postedAt ?? item.goLiveAt), done: posted },
      { id: "numbers", label: "Numbers", when: resultsSent || item.metrics ? "saved" : posted ? "save within 24 hours" : "after it's live", done: resultsSent || Boolean(item.metrics) },
    ]);
  }

  const links = (deal.reviews ?? []).filter((link) => link.deliverableId === item.id && link.status !== "revoked").sort((a, b) => a.round - b.round);
  const changes = links.filter((link) => link.status === "changes");
  const approvedLink = links.find((link) => link.status === "approved");
  const approved = rank(status) >= rank("approved") || Boolean(approvedLink);
  const sent = rank(status) >= rank("approval") || links.length > 0;
  const steps: Array<Omit<PieceStep, "state"> & { done: boolean }> = [
    { id: "brief", label: "Brief", when: day(deal.agreedAt), done: true },
    { id: "draft", label: "Draft v1", when: sent ? day(links[0]?.createdAt ?? item.draftDueAt) : item.draftDueAt ? `due ${day(item.draftDueAt)}` : null, done: sent },
  ];
  if (changes.length > 0) {
    const last = changes[changes.length - 1]!;
    const who = last.decidedBy?.trim().split(/\s+/)[0];
    steps.push({ id: "changes", label: "Changes asked", when: [day(last.decidedAt), who].filter(Boolean).join(" · ") || null, done: true });
  }
  if (approved) {
    const round = approvedLink?.round ?? links.length;
    const via = item.approvedVia && item.approvedVia !== "link" ? ` · ${item.approvedVia}` : round === 1 && changes.length === 0 ? " · first round" : "";
    steps.push({ id: "approved", label: "Approved", when: `${day(item.approvedAt ?? approvedLink?.decidedAt) ?? "approved"}${via}`, done: true });
  } else if (links.length > 0) {
    const open = links[links.length - 1]!.status === "open";
    steps.push({ id: "round", label: `Round ${changes.length + 1}`, when: open ? `${day(links[links.length - 1]!.createdAt)} · waiting` : "to share", done: false });
  } else {
    steps.push({ id: "approved", label: "Approved", when: null, done: false });
  }
  steps.push({ id: "live", label: "Live", when: posted ? day(item.postedAt) : day(item.goLiveAt), done: posted });
  steps.push({ id: "results", label: "Results", when: resultsSent ? "sent" : resultsDue ? `due ${day(resultsDue)}` : item.goLiveAt ? `due ${day(new Date(Date.parse(item.goLiveAt) + 7 * 86_400_000).toISOString())}` : null, done: resultsSent });
  return finish(steps);
}

/** Which colour the current step's ring takes: the piece's stage colour. */
export function stepTone(stage: PieceStage): "neutral" | "review" | "info" | "ink" {
  return stage === "with_brand" ? "review" : stage === "ready_to_post" ? "info" : stage === "live" ? "ink" : "neutral";
}

export { pieceStage };
