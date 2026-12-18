"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, CircleCheck, Clock, Pencil } from "lucide-react";
import {
  BRIEF_ITEM_IDS, DELIVERABLE_STAGES, DELIVERABLE_STAGE_TEXT, DISCLOSURE_ITEMS, STAGE_STATUS, dealOwedMinor, dealProgress, deliverableStage, deliverableStageText, isContentDeliverable, isDelivered, normalizeBrief,
  type BriefItemId, type DealBriefTerms, type DealDeliverable, type DealDto, type DeliverableStage, type DueItem,
} from "@dealdock/core";
import { dealStage, dealWith, deliverableName } from "../lib/deals";
import { deliverableWhen, nextStep, statusText } from "../lib/deal-work";
import { atHandle, pluralize } from "../lib/format";
import { appStore, useFeature, useMoneyContext } from "../lib/use-demo";
import { Tag } from "./kit";
import { ReviewLine } from "./brand-review";
import { PostQuestionLine } from "./detection";
import { Button } from "./ui/button";
import { cx } from "./ui/cx";
import { Select, TextArea, TextField } from "./ui/field";
import { MoneyValue } from "./ui/money-value";
import { Avatar } from "./ui/sender";
import { Sheet } from "./ui/sheet";
import { toastAction } from "./ui/toast";

/** The Deals workspace (flag dealsWorkspace): the screens' shared pieces. */

export const dealHref = (dealId: string) => `/deals/${encodeURIComponent(dealId)}`;

// Emerald is for money only: a live post is done, not paid.
const STAGE_TONE: Record<DeliverableStage, "neutral" | "info" | "review"> = { make: "neutral", brand: "review", ready: "info", live: "neutral" };

/** The four stages a creator sees: To make, With the brand, Ready to post, Live. */
export function StatusTag({ item }: { item: DealDeliverable }) {
  return <Tag tone={STAGE_TONE[deliverableStage(item)]}>{deliverableStageText(item)}</Tag>;
}

/** The one-tap next step on a deliverable. Changes the deal only; nothing goes to the brand. */
export function NextStepButton({ deal, item, size = "sm" }: { deal: DealDto; item: DealDeliverable; size?: "sm" | "md" }) {
  const [busy, setBusy] = useState(false);
  const step = nextStep(item);
  if (!step) return null;
  const move = async () => {
    setBusy(true);
    await toastAction(() => appStore.updateDeliverable(deal.id, item.id, step.status === "approved" ? { status: step.status, approvedVia: "chat" } : { status: step.status }), {
      success: `${deliverableName(item.label)}: ${deliverableStageText({ ...item, status: step.status }).toLowerCase()}.`,
      fallback: "That didn't save. Try again.",
    });
    setBusy(false);
  };
  return (
    <Button size={size} variant="secondary" icon={CircleCheck} loading={busy} onClick={() => void move()} aria-label={`${step.label}: ${deliverableName(item.label)}, ${dealWith(deal)}`}>
      {step.label}
    </Button>
  );
}

/** Today and Deals: one deliverable due soon, with its date and the next step. */
export function DueRow({ entry, now, creator }: { entry: DueItem<DealDto>; now: number; creator?: string | null }) {
  const { locale, timezone } = useMoneyContext();
  const { deal, item } = entry;
  const when = deliverableWhen(item, now, locale, timezone);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={40} />
      <div className="min-w-0 flex-1">
        <Link href={dealHref(deal.id)} className="block truncate text-[15px] font-semibold leading-5 text-ink hover:underline">
          {deliverableName(item.label)} <span className="font-normal text-ink-3">· <bdi>{dealWith(deal)}</bdi></span>
        </Link>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption">
          {creator && <span className="text-ink-3">{atHandle(creator)}</span>}
          {when && <span className={cx("inline-flex items-center gap-1", when.late ? "font-semibold text-waiting" : "text-ink-2")}><Clock aria-hidden size={13} />{when.text}</span>}
          <StatusTag item={item} />
        </p>
      </div>
      <div className="max-sm:basis-full max-sm:pl-[52px]"><NextStepButton deal={deal} item={item} /></div>
    </li>
  );
}

/** Deals: a deal card in its group: brand, fee, progress, the next item and the payment state. */
export function DealWorkRow({ deal, now, creator }: { deal: DealDto; now: number; creator?: string | null }) {
  const { locale, timezone } = useMoneyContext();
  const { delivered, total } = dealProgress(deal);
  const next = deal.terms.deliverables.find((item) => !isDelivered(item));
  const when = next ? deliverableWhen(next, now, locale, timezone) : null;
  const stage = dealStage(deal, now);
  const owed = dealOwedMinor(deal);
  return (
    <li>
      <Link href={dealHref(deal.id)} className="dd-row-press flex items-center gap-3 px-4 py-3 outline-none hover:bg-[color-mix(in_oklab,var(--dd-inset)_60%,transparent)] focus-visible:bg-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus">
        <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={44} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-5 text-ink"><bdi>{dealWith(deal)}</bdi></span>
            <MoneyValue minor={deal.amountMinor} mode="exact" kind="neutral" className="shrink-0 text-[14px] font-semibold" />
          </span>
          <span className="mt-0.5 block truncate text-caption text-ink-2">{deal.title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption">
            {creator && <span className="text-ink-3">{atHandle(creator)}</span>}
            {total > 0 && <span className="text-ink-2">{delivered} of {total} delivered</span>}
            {next && <span className={when?.late ? "font-semibold text-waiting" : "text-ink-2"}>{deliverableName(next.label)}{when ? ` · ${when.text.charAt(0).toLowerCase()}${when.text.slice(1)}` : ""}</span>}
            {deal.stage !== "agreed" ? <Tag tone={stage.tone === "money" ? "money" : stage.tone === "waiting" ? "waiting" : "neutral"}>{stage.text}</Tag>
              : owed < deal.amountMinor && <Tag>Advance paid</Tag>}
          </span>
        </span>
        <ChevronRight aria-hidden size={16} className="shrink-0 text-ink-3" />
      </Link>
    </li>
  );
}

/** The deal page: each deliverable with its status, dates and revisions. */
export function DeliverableCard({ deal, item, now }: { deal: DealDto; item: DealDeliverable; now: number }) {
  const { locale, timezone } = useMoneyContext();
  const [editing, setEditing] = useState(false);
  const when = deliverableWhen(item, now, locale, timezone);
  // Content still to make: the approval link below is the way to the brand, so the one-tap step steps aside.
  const reviewing = useFeature("brandReview") && isContentDeliverable(item) && deliverableStage(item) === "make";
  return (
    <li className="rounded-xl border border-separator px-4 py-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink">{deliverableName(item.label)}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-2">
            <StatusTag item={item} />
            {when && <span className={when.late ? "font-semibold text-waiting" : undefined}>{when.text}</span>}
            {deal.terms.revisionsIncluded !== null && <span>{item.revisionsUsed ?? 0} of {deal.terms.revisionsIncluded} {pluralize(deal.terms.revisionsIncluded, "revision")} used</span>}
            {item.postUrl && <a href={item.postUrl} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-2">See the post</a>}
          </p>
        </div>
        <div className="flex items-center gap-2 max-sm:basis-full">
          {!reviewing && <NextStepButton deal={deal} item={item} />}
          <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Change ${deliverableName(item.label)}`} onClick={() => setEditing(true)}>Edit</Button>
        </div>
      </div>
      <ReviewLine deal={deal} item={item} now={now} />
      <PostQuestionLine deal={deal} item={item} now={now} />
      {editing && <DeliverableSheet deal={deal} item={item} onClose={() => setEditing(false)} />}
    </li>
  );
}

const dayOf = (at: string | null | undefined, timeZone: string) => (at ? new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at)) : "");
/** A day picked in the org's time zone, as the end of that day. */
function endOfDay(day: string, timeZone: string): string | null {
  if (!day) return null;
  const guess = new Date(`${day}T23:59:59Z`);
  const offset = new Date(guess.toLocaleString("en-US", { timeZone })).getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(guess.getTime() - offset).toISOString();
}

function DeliverableSheet({ deal, item, onClose }: { deal: DealDto; item: DealDeliverable; onClose: () => void }) {
  const { timezone } = useMoneyContext();
  const stage = deliverableStage(item);
  // A service has two steps; one saved mid-way (before this rule) shows as to do.
  const content = isContentDeliverable(item);
  const [form, setForm] = useState({ stage: content || stage === "live" ? stage : "make" as DeliverableStage, draftDueAt: dayOf(item.draftDueAt, timezone), goLiveAt: dayOf(item.goLiveAt, timezone), revisionsUsed: item.revisionsUsed === null || item.revisionsUsed === undefined ? "" : String(item.revisionsUsed) });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const saved = await toastAction(() => appStore.updateDeliverable(deal.id, item.id, {
      ...(form.stage !== stage ? { status: STAGE_STATUS[form.stage], ...(STAGE_STATUS[form.stage] === "approved" ? { approvedVia: "chat" as const } : {}) } : {}),
      draftDueAt: endOfDay(form.draftDueAt, timezone),
      goLiveAt: endOfDay(form.goLiveAt, timezone),
      revisionsUsed: form.revisionsUsed === "" ? null : Math.max(0, Math.min(50, Math.round(Number(form.revisionsUsed)) || 0)),
    }), { success: "Saved.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (saved) onClose();
  };
  return (
    <Sheet open onClose={onClose} title={deliverableName(item.label)} description={<bdi>{dealWith(deal)}</bdi>} footer={<Button variant="primary" loading={busy} onClick={() => void save()}>Save</Button>}>
      <div className="flex flex-col gap-4 pb-1">
        <Select label="Stage" value={form.stage} onChange={(event) => setForm({ ...form, stage: event.target.value as DeliverableStage })}>
          {content
            ? DELIVERABLE_STAGES.map((value) => <option key={value} value={value}>{DELIVERABLE_STAGE_TEXT[value]}</option>)
            : (["make", "live"] as const).map((value) => <option key={value} value={value}>{value === "make" ? "To do" : "Done"}</option>)}
        </Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField type="date" label="Draft to the brand by" value={form.draftDueAt} onChange={(event) => setForm({ ...form, draftDueAt: event.target.value })} />
          <TextField type="date" label="Goes live" value={form.goLiveAt} onChange={(event) => setForm({ ...form, goLiveAt: event.target.value })} />
        </div>
        <TextField type="number" inputMode="numeric" min={0} max={50} label="Revisions used" helper={deal.terms.revisionsIncluded !== null ? `${deal.terms.revisionsIncluded} included in the deal.` : undefined} value={form.revisionsUsed} onChange={(event) => setForm({ ...form, revisionsUsed: event.target.value })} />
        <p className="text-caption text-ink-3">Only your deal changes. Nothing is sent to the brand.</p>
      </div>
    </Sheet>
  );
}

export const EMPTY_BRIEF: DealBriefTerms = { mustInclude: [], hashtags: [], mentions: [], links: [], promoCode: null, avoid: [], productShipped: false, productReceived: false, checked: [] };

/** Disclosure tags: the ASCI item "#ad or #collab at the start" covers them, so the brief's hashtag row leaves them out. */
const DISCLOSURE_TAG = /^#(ad|ads|collab|sponsored|paidpartnership|partnership)$/i;

/** Brief items as the checklist shows them, with what the brief says for each. */
export function briefRows(brief: DealBriefTerms): Array<{ id: BriefItemId; label: string; detail: string }> {
  const rows: Array<{ id: BriefItemId; label: string; detail: string }> = [];
  const campaignTags = brief.hashtags.filter((tag) => !DISCLOSURE_TAG.test(tag));
  if (brief.mustInclude.length) rows.push({ id: "must_include", label: "Talking points covered", detail: brief.mustInclude.join(" · ") });
  if (campaignTags.length) rows.push({ id: "hashtags", label: "Campaign hashtags in the caption", detail: campaignTags.join(" ") });
  if (brief.mentions.length) rows.push({ id: "mentions", label: "Accounts tagged in the post", detail: brief.mentions.join(" ") });
  if (brief.links.length) rows.push({ id: "links", label: "Link added", detail: brief.links.join(" ") });
  if (brief.promoCode) rows.push({ id: "promo_code", label: "Code in the caption", detail: brief.promoCode });
  if (brief.avoid.length) rows.push({ id: "avoid", label: "Nothing they asked to avoid", detail: brief.avoid.join(" · ") });
  return rows;
}

/** The brief checklist to tick before posting: the brand's asks, then the disclosure items (ASCI). */
export function BriefChecklist({ deal }: { deal: DealDto }) {
  const brief = deal.terms.brief ?? null;
  const [editing, setEditing] = useState(false);
  const [ticking, setTicking] = useState<{ checked: string[]; disclosure: string[] } | null>(null);
  const checked = ticking?.checked ?? brief?.checked ?? [];
  const disclosure = ticking?.disclosure ?? deal.terms.disclosure;
  const rows = brief ? briefRows(brief) : [];

  // The brief's "Accounts tagged" row stands in for ASCI's "Brand tagged": one row, both ticked together.
  const tagsBrand = rows.some((row) => row.id === "mentions");
  const disclosureItems = DISCLOSURE_ITEMS.filter((item) => !(tagsBrand && item.id === "brand_tagged"));
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((item) => item !== id));

  const tick = async (kind: "brief" | "disclosure", id: string, on: boolean) => {
    const nextChecked = kind === "brief" ? toggle(checked, id, on) : checked;
    const nextDisclosure = kind === "disclosure" ? toggle(disclosure, id, on) : id === "mentions" ? toggle(disclosure, "brand_tagged", on) : disclosure;
    setTicking({ checked: nextChecked, disclosure: nextDisclosure });
    await toastAction(async () => {
      if (nextChecked !== checked) await appStore.saveDealBrief(deal.id, { ...(brief ?? EMPTY_BRIEF), checked: nextChecked });
      if (nextDisclosure !== disclosure) await appStore.updateDeal(deal.id, { terms: { disclosure: nextDisclosure } });
    }, { fallback: "That didn't save. Try again." });
    setTicking(null);
  };

  const box = (kind: "brief" | "disclosure", id: string, label: string, detail: string | null, on: boolean) => (
    <li key={`${kind}-${id}`}>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-[14px] text-ink">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand" checked={on} onChange={(event) => void tick(kind, id, event.target.checked)} />
        <span className="min-w-0"><span className="block">{label}</span>{detail && <span className="block break-words text-caption text-ink-3">{detail}</span>}</span>
      </label>
    </li>
  );

  const total = rows.length + disclosureItems.length;
  const done = rows.filter((row) => checked.includes(row.id)).length + disclosureItems.filter((item) => disclosure.includes(item.id)).length;
  return (
    <section aria-labelledby="brief-heading" className="rounded-card bg-surface px-4 py-4 shadow-card md:px-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="brief-heading" className="text-[17px] font-semibold text-ink">Before you post</h2>
          <p className="text-caption text-ink-3">{done} of {total} ticked</p>
        </div>
        <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>{brief ? "Edit brief" : "Add the brief"}</Button>
      </div>
      {brief && (brief.productShipped || brief.productReceived) && (
        <p className="mt-2 text-caption text-ink-2">{brief.productReceived ? "Product received." : "Product on its way."}</p>
      )}
      {rows.length > 0 && (
        <>
          <h3 className="mt-3 text-label font-semibold text-ink-3">From the brief</h3>
          <ul className="flex flex-col">{rows.map((row) => box("brief", row.id, row.label, row.detail, checked.includes(row.id)))}</ul>
        </>
      )}
      <h3 className="mt-3 text-label font-semibold text-ink-3">Disclosure (ASCI)</h3>
      <p className="text-caption text-ink-3">For Reels and Stories, the label also has to be in the video itself.</p>
      <ul className="flex flex-col">{disclosureItems.map((item) => box("disclosure", item.id, item.label, null, disclosure.includes(item.id)))}</ul>
      {!brief && <p className="mt-1 text-caption text-ink-3">Add the brand&apos;s hashtags, tags, links, code and talking points to check them here before you post.</p>}
      {editing && <BriefSheet deal={deal} brief={brief ?? EMPTY_BRIEF} onClose={() => setEditing(false)} />}
    </section>
  );
}

const lines = (text: string) => text.split(/\n|,(?![^\s])|\s{2,}/).map((line) => line.trim()).filter(Boolean);
const words = (text: string) => text.split(/[\s,]+/).map((word) => word.trim()).filter(Boolean);

export function BriefSheet({ deal, brief, onClose }: { deal: DealDto; brief: DealBriefTerms; onClose: () => void }) {
  const [form, setForm] = useState({
    mustInclude: brief.mustInclude.join("\n"), hashtags: brief.hashtags.join(" "), mentions: brief.mentions.join(" "), links: brief.links.join("\n"),
    promoCode: brief.promoCode ?? "", avoid: brief.avoid.join("\n"), productShipped: brief.productShipped, productReceived: brief.productReceived,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify({ mustInclude: brief.mustInclude.join("\n"), hashtags: brief.hashtags.join(" "), mentions: brief.mentions.join(" "), links: brief.links.join("\n"), promoCode: brief.promoCode ?? "", avoid: brief.avoid.join("\n"), productShipped: brief.productShipped, productReceived: brief.productReceived });
  const save = async () => {
    const links = lines(form.links);
    if (links.some((link) => !/^https:\/\/\S+$/i.test(link))) { setError("Links must start with https://"); return; }
    setError(null);
    setBusy(true);
    const next = normalizeBrief({
      mustInclude: lines(form.mustInclude).slice(0, 12), hashtags: words(form.hashtags).slice(0, 20), mentions: words(form.mentions).slice(0, 10), links: links.slice(0, 5),
      promoCode: form.promoCode, avoid: lines(form.avoid).slice(0, 12), productShipped: form.productShipped, productReceived: form.productReceived,
      checked: brief.checked.filter((id) => (BRIEF_ITEM_IDS as readonly string[]).includes(id)),
    });
    const saved = await toastAction(() => appStore.saveDealBrief(deal.id, next), { success: "Brief saved.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (saved) onClose();
  };
  return (
    <Sheet open onClose={onClose} dirty={dirty} title="The brand's brief" description="What every post needs. Only your deal changes." footer={<Button variant="primary" loading={busy} onClick={() => void save()}>Save brief</Button>}>
      <div className="flex flex-col gap-4 pb-1">
        <TextArea label="Talking points" helper="One per line." rows={3} value={form.mustInclude} onChange={(event) => setForm({ ...form, mustInclude: event.target.value })} />
        <TextField label="Hashtags" placeholder="#ad #brandname" value={form.hashtags} onChange={(event) => setForm({ ...form, hashtags: event.target.value })} />
        <TextField label="Accounts to tag" placeholder="@brand" value={form.mentions} onChange={(event) => setForm({ ...form, mentions: event.target.value })} />
        <TextArea label="Links" helper="One per line, starting with https://" rows={2} value={form.links} error={error ?? undefined} onChange={(event) => setForm({ ...form, links: event.target.value })} />
        <TextField label="Discount code" value={form.promoCode} maxLength={40} onChange={(event) => setForm({ ...form, promoCode: event.target.value })} />
        <TextArea label="Don't say or show" helper="One per line." rows={2} value={form.avoid} onChange={(event) => setForm({ ...form, avoid: event.target.value })} />
        <div className="flex flex-col gap-2 text-[14px] text-ink">
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-brand" checked={form.productShipped} onChange={(event) => setForm({ ...form, productShipped: event.target.checked })} />They&apos;ve sent the product</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-brand" checked={form.productReceived} onChange={(event) => setForm({ ...form, productReceived: event.target.checked })} />It arrived</label>
        </div>
      </div>
    </Sheet>
  );
}

/** The conversation's side panel once a deal is agreed: its deliverables and the next step on each. */
export function DealChecklist({ deal, now }: { deal: DealDto; now: number }) {
  const { locale, timezone } = useMoneyContext();
  const { delivered, total } = dealProgress(deal);
  return (
    <section aria-labelledby={`checklist-${deal.id}`} className="rounded-card bg-surface p-4 shadow-card">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={`checklist-${deal.id}`} className="text-[15px] font-semibold text-ink">{total ? `${delivered} of ${total} delivered` : "Deal agreed"}</h2>
        <Link href={dealHref(deal.id)} className="dd-hit inline-flex items-center gap-0.5 text-caption font-semibold text-ink-2 hover:text-ink">Open deal<ChevronRight aria-hidden size={13} /></Link>
      </div>
      <p className="truncate text-caption text-ink-3">{deal.title}</p>
      {total > 0 && (
        <ul className="mt-3 flex flex-col gap-3 border-t border-hairline pt-3">
          {deal.terms.deliverables.map((item) => {
            const when = deliverableWhen(item, now, locale, timezone);
            return (
              <li key={item.id} className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]">
                  <span className="font-semibold text-ink">{deliverableName(item.label)}</span>
                  <StatusTag item={item} />
                </div>
                {when && <span className={cx("text-caption", when.late ? "font-semibold text-waiting" : "text-ink-3")}>{when.text}</span>}
                {!isDelivered(item) && <div><NextStepButton deal={deal} item={item} /></div>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
