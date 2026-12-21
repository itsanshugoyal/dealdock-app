"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, ChevronRight, Clock, PenLine, Plus, Settings2, X } from "lucide-react";
import { normalizeCommentKeywords, type CommentLeadDto } from "@dealdock/core";
import { isExpiredLead, isOpenLead, leadsInScope, replyTimeLeft } from "../lib/comment-leads";
import { atHandle, pluralize, textLang } from "../lib/format";
import { useMinuteClock } from "../lib/keyboard";
import { errorMessage } from "../lib/snapshot";
import { appStore, useCan, useCommentLeads, useSettings } from "../lib/use-demo";
import { inboxSearch } from "../lib/inbox-navigation";
import { leadHref } from "./comment-pane";
import { Docky } from "./docky";
import { Marked } from "./inbox-row";
import { Group } from "./kit";
import { Button, buttonClasses } from "./ui/button";
import { cx } from "./ui/cx";
import { ErrorState, Skeleton } from "./ui/feedback";
import { Select, TextField } from "./ui/field";
import { Avatar } from "./ui/sender";
import { toast, toastAction } from "./ui/toast";

/**
 * Inbox → Comments: people who commented one of a creator's keywords, each
 * with the one private reply Instagram allows, drafted in their voice. One
 * lead is open at a time; its reply goes only when a person sends it, with
 * the same undo window as every send.
 */
export function CommentLeadsPanel({ account }: { account: string | null }) {
  const slice = useCommentLeads();
  const settings = useSettings();
  const clock = useMinuteClock();
  const now = clock || Date.now();
  const canSend = useCan("send") !== false;
  const canManage = useCan("manage_settings") !== false;
  const params = useSearchParams();
  const selected = params?.get("lead") ?? null;
  const back = `/inbox${inboxSearch(params ?? new URLSearchParams())}`;
  // Leads past their 7 days fold into one line; "Show" lists them, Clear removes them.
  const [showLate, setShowLate] = useState(false);
  const [clearing, setClearing] = useState(false);

  if (slice.status === "error" && !slice.data) {
    return <ErrorState thing="your comments" reason={slice.error} onRetry={() => void appStore.loadCommentLeads()} className="mt-4" />;
  }
  if (!slice.data) {
    return <div className="space-y-2 px-4 pt-4">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-16 rounded-card" />)}</div>;
  }

  const view = slice.data;
  const accounts = settings.data?.accounts ?? [];
  const roster = settings.data?.tier === "roster" && accounts.length > 1;
  const creatorOf = (lead: CommentLeadDto) => (roster && !account ? accounts.find((item) => item.id === lead.igAccountId)?.handle ?? null : null);
  const leads = leadsInScope(view, account);
  const open = leads.filter((lead) => isOpenLead(lead, now)).sort((a, b) => Date.parse(a.replyBy) - Date.parse(b.replyBy));
  const sent = leads.filter((lead) => lead.status === "sent");
  const expired = leads.filter((lead) => isExpiredLead(lead, now));
  const keywords = [...new Set((account ? view.keywords[account] ?? [] : Object.values(view.keywords).flat()))];
  const clear = async () => {
    setClearing(true);
    await toastAction(() => appStore.clearExpiredCommentLeads(account ?? undefined), { success: `Cleared ${expired.length} ${pluralize(expired.length, "comment")} too late to answer.`, fallback: "Couldn't clear them. Try again." });
    setClearing(false);
  };

  return (
    <div className="pb-2">
      <div className="px-4 pt-3">
        <p className="text-[13px] leading-[19px] text-ink-2">
          Private replies to people who commented {keywordsText(keywords)}. Nothing sends until you approve it.
        </p>
        <details className="group">
          <summary className="dd-summary inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold text-brand max-md:min-h-11">
            How private replies work<ChevronDown aria-hidden size={14} className="transition-transform group-open:rotate-180" />
          </summary>
          <ul className="list-disc space-y-1 pb-2 pl-5 text-[13px] leading-[19px] text-ink-2">
            <li>Instagram allows one private reply per comment, within 7 days of it.</li>
            <li>They&apos;ll see it in their messages (or message requests if they don&apos;t follow you). If they reply, the conversation appears in your inbox.</li>
            <li><Link href="/settings#comment-leads" className="font-semibold text-ink underline decoration-separator underline-offset-2">Change your keywords</Link></li>
          </ul>
        </details>
      </div>

      {keywords.length === 0 && leads.length === 0 ? (
        <Quiet title="No keywords yet" body="Add a word people comment, like PRICE. DealDock drafts a private reply to each one for you to approve.">
          {canManage && <Link href="/settings#comment-leads" className={buttonClasses({ variant: "secondary", size: "sm" })}><Settings2 aria-hidden size={16} />Add keywords</Link>}
        </Quiet>
      ) : (
        <>
          {open.length > 0 ? (
            <section aria-label="To answer" className="pt-1">
              <ul className="flex flex-col gap-0.5">
                {open.map((lead) => <li key={lead.id}><LeadRow lead={lead} now={now} creator={creatorOf(lead)} selected={lead.id === selected} href={leadHref(back, lead.id)} /></li>)}
              </ul>
            </section>
          ) : (
            <Quiet wave title="Every comment has its answer" body={`When someone comments ${keywordsText(keywords)} on a post, they show up here with a private reply drafted.`}>
              {canManage && <Link href="/settings#comment-leads" className="dd-press dd-hit inline-flex min-h-9 items-center gap-0.5 text-label font-semibold text-brand">Change your keywords<ChevronRight aria-hidden size={14} /></Link>}
            </Quiet>
          )}

          {sent.length > 0 && (
            <details className="group mt-2">
              <summary className="dd-summary mx-4 flex min-h-11 items-center justify-between text-micro uppercase text-ink-3">
                <span>Sent <span className="normal-case tracking-normal">{sent.length}</span></span>
                <ChevronDown aria-hidden size={15} className="transition-transform group-open:rotate-180" />
              </summary>
              <ul className="flex flex-col gap-0.5">
                {sent.map((lead) => <li key={lead.id}><LeadRow lead={lead} now={now} creator={creatorOf(lead)} selected={lead.id === selected} href={leadHref(back, lead.id)} /></li>)}
              </ul>
            </details>
          )}

          {expired.length > 0 && (
            <section aria-labelledby="comments-too-late" className="mt-2">
              <div className="mx-2 flex min-h-10 items-center gap-1 rounded-xl bg-inset pl-3 pr-1">
                <Clock aria-hidden size={15} className="mr-1 shrink-0 text-ink-3" />
                <h3 id="comments-too-late" className="min-w-0 flex-1 truncate text-caption font-normal text-ink-2">{expired.length} {pluralize(expired.length, "comment")} past 7 days</h3>
                {showLate && canSend && <Button variant="ghost" size="sm" loading={clearing} loadingLabel="Clearing…" onClick={() => void clear()}>Clear</Button>}
                <Button variant="ghost" size="sm" className="!text-brand" aria-expanded={showLate} onClick={() => setShowLate((value) => !value)}>{showLate ? "Hide" : "Show"}</Button>
              </div>
              {showLate && (
                <>
                  <p className="mx-4 mt-2 text-caption text-ink-3">Too late to reply privately: Instagram takes one only within 7 days.</p>
                  <ul className="mt-1 flex flex-col gap-0.5">
                    {expired.map((lead) => <li key={lead.id}><LeadRow lead={lead} now={now} creator={creatorOf(lead)} selected={lead.id === selected} href={leadHref(back, lead.id)} /></li>)}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** Comments with nothing to list (09 · A4, A5). */
function Quiet({ title, body, wave = false, children }: { title: string; body: string; wave?: boolean; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-xs flex-col items-center px-6 py-10 text-center">
      <Docky mood={wave ? "wink" : "happy"} size={84} className="mb-3" />
      <h3 className="text-heading text-ink">{title}</h3>
      <p className="mt-1 text-[13.5px] leading-5 text-ink-2">{body}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

const KEYWORD_ERRORS: Record<string, string> = {
  too_many_keywords: "Keep it to 10 keywords. Remove one first.",
  keyword_too_long: "Keep each keyword to 30 characters.",
  keyword_needs_a_word: "A keyword needs a letter, number or emoji.",
};

/**
 * Settings → Comment leads: each creator's keywords (on Roster, the creator
 * is chosen first). Hidden where the API says comment leads aren't on.
 */
export function CommentKeywordsSection() {
  const slice = useCommentLeads();
  const settings = useSettings().data;
  const canManage = useCan("manage_settings") !== false;
  const [scope, setScope] = useState("");
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!settings || (slice.data && !slice.data.available)) return null;

  const accounts = settings.accounts;
  const roster = settings.tier === "roster" && accounts.length > 1;
  const account = accounts.find((item) => item.id === scope) ?? accounts[0] ?? null;
  const keywords = account ? (slice.data?.keywords[account.id] ?? []) : [];
  const save = async (next: string[], done: string) => {
    if (!account) return false;
    setBusy(true);
    setError(null);
    try {
      await appStore.setCommentKeywords(next, account.id);
      toast(done, { tone: "success" });
      return true;
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't save the keywords. Try again."));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const result = normalizeCommentKeywords([...keywords, word]);
    if (!result.ok) { setError(KEYWORD_ERRORS[result.error] ?? "Check that keyword."); return; }
    const added = result.keywords[keywords.length];
    if (!added) { setError(word.trim() ? `${word.trim()} is already a keyword.` : "Type a word people comment, like PRICE."); return; }
    if (await save(result.keywords, `Comments with ${added} now get a private reply drafted.`)) setWord("");
  };

  return (
    <Group id="comment-leads" title="Comment leads" description="When someone comments one of these words on your post, DealDock drafts a private reply for you to approve.">
      {slice.status === "error" && !slice.data ? (
        <ErrorState thing="your comment keywords" reason={slice.error} onRetry={() => void appStore.loadCommentLeads()} />
      ) : !slice.data ? <div className="p-4"><Skeleton className="h-12" /></div> : !account ? (
        <p className="px-4 py-4 text-body text-ink-2 md:px-5">Connect Instagram first: keywords belong to a creator&apos;s posts.</p>
      ) : (
        <>
          {roster && (
            <div className="border-b border-hairline px-4 pb-3 pt-3 md:px-5">
              <Select label="Keywords for" value={account.id} onChange={(event) => { setScope(event.target.value); setError(null); }}>
                {accounts.map((item) => <option key={item.id} value={item.id}>@{item.handle}</option>)}
              </Select>
            </div>
          )}
          <div className="px-4 py-4 md:px-5">
            {keywords.length > 0 ? (
              <ul aria-label={`Keywords for @${account.handle}`} className="mb-4 flex flex-wrap gap-2">
                {keywords.map((item) => (
                  <li key={item} className="inline-flex h-9 items-center gap-1 rounded-full bg-inset pl-3 pr-1 text-[14px] font-semibold text-ink">
                    {item}
                    {canManage && (
                      <button type="button" aria-label={`Remove the keyword ${item}`} disabled={busy} onClick={() => void save(keywords.filter((entry) => entry !== item), `${item} removed. Comments that use it stay as they are.`)} className="dd-press dd-hit flex h-7 w-7 items-center justify-center rounded-full text-ink-3 hover:bg-fill hover:text-ink disabled:opacity-60">
                        <X aria-hidden size={15} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="mb-4 text-body text-ink-2">No keywords yet.</p>}
            {canManage ? (
              <form className="flex items-start gap-2" onSubmit={(event) => { event.preventDefault(); void add(); }}>
                <TextField label="Keyword" hideLabel placeholder="PRICE" value={word} maxLength={60} autoCapitalize="none" autoCorrect="off" onChange={(event) => { setWord(event.target.value); setError(null); }} error={error} helper={error ? undefined : "A whole word or phrase, any case. Up to 10."} className="flex-1" />
                <Button type="submit" variant="secondary" icon={Plus} loading={busy} loadingLabel="Saving…">Add</Button>
              </form>
            ) : <p className="text-caption text-ink-3">Only the creator can change keywords.</p>}
          </div>
          <div className="border-t border-hairline bg-inset/50 px-4 py-3 text-caption text-ink-2 md:px-5">
            Instagram allows one private reply per comment, within 7 days. Replies wait in Inbox › Comments and never send on their own.
          </div>
        </>
      )}
    </Group>
  );
}

/** Comments still waiting for their private reply (Docky's finds on Today); empty while the feature is off. */
export function useOpenCommentLeads(): CommentLeadDto[] {
  const slice = useCommentLeads();
  const clock = useMinuteClock();
  if (!slice.data?.available) return [];
  return slice.data.leads.filter((lead) => isOpenLead(lead, clock || Date.now()));
}

/** "PRICE", "PRICE or LINK", "PRICE, LINK or SHOP"; "your keywords" when there are none or many. */
function keywordsText(keywords: string[]): string {
  if (keywords.length === 0 || keywords.length > 3) return "your keywords";
  return keywords.length === 1 ? keywords[0]! : `${keywords.slice(0, -1).join(", ")} or ${keywords.at(-1)}`;
}

/**
 * One keyword comment, drawn like a conversation's row: who, what they wrote and where, then the step on the left and how
 * long Instagram still takes a private reply on the right. `query` marks a search's words and names the view.
 */
export function LeadRow({ lead, now, creator, selected, href, query = "" }: { lead: CommentLeadDto; now: number; creator: string | null; selected: boolean; href: string; query?: string }) {
  const left = replyTimeLeft(lead, now);
  const sent = lead.status === "sent";
  const late = isExpiredLead(lead, now);
  return (
    <Link
      href={href}
      aria-current={selected ? "true" : undefined}
      data-comment-lead={lead.id}
      className={cx(
        "dd-row-press group relative mx-2 flex min-w-0 items-start gap-3 rounded-xl border px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus",
        selected ? "border-hairline bg-surface shadow-card" : "border-transparent hover:bg-[color-mix(in_oklab,var(--dd-inset)_70%,transparent)]",
      )}
    >
      {selected && <span aria-hidden className="absolute -left-2 inset-y-1.5 w-[3px] rounded-r-full bg-brand" />}
      <Avatar handle={lead.commenterHandle} size={40} channel="instagram" className={cx("mt-0.5", late && "grayscale")} />
      <span className="block min-w-0 flex-1">
        <span className={cx("block truncate text-[14.5px] leading-5 tracking-[-0.01em] text-ink", sent || late ? "font-medium" : "font-semibold")}><Marked text={atHandle(lead.commenterHandle)} query={query} /></span>
        <span lang={textLang(lead.text)} className={cx("mt-0.5 block truncate text-[13.5px] leading-5", sent || late ? "text-ink-3" : "text-ink-2")}>&ldquo;<Marked text={lead.text} query={query} />&rdquo;{creator && <span className="text-ink-3"> · on @{creator}&apos;s post</span>}</span>
        <span className="mt-1.5 flex min-h-6 min-w-0 items-center gap-2">
          {sent || late ? (
            <span className="inline-flex h-6 items-center gap-1 text-[12.5px] font-medium text-ink-3">{sent && <Check aria-hidden size={13} />}{sent ? "Replied privately" : "Past 7 days"}</span>
          ) : (
            <span className={cx("inline-flex h-6 min-w-0 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium", selected ? "bg-brand-tint text-brand" : "bg-inset text-ink-2")}>{lead.draftBody ? <PenLine aria-hidden size={13} /> : <ArrowRight aria-hidden size={13} />}Reply privately</span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-2 text-caption">
            {query ? <span className="text-ink-3">Comments</span> : !sent && !late && (
              <span className={cx("inline-flex items-center gap-1 tabular-nums", left.tone === "danger" ? "font-semibold text-danger" : left.tone === "strong" ? "font-semibold text-docky-ink" : "text-ink-3")}>{left.tone !== "muted" && <Clock aria-hidden size={12} />}{left.text}</span>
            )}
            {creator && <Avatar handle={creator} size={18} />}
          </span>
        </span>
      </span>
    </Link>
  );
}
