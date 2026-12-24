"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy, Lock, MessageSquareText, Plus, Sparkles, Trash2 } from "lucide-react";
import { isDealOpen, parseMoneyInput, taxPercentOf, type DealDeliverable, type DealDto, type DealTerms, type DealType, type DeliverableFormat, type LeadEventDto } from "@dealdock/core";
import { counterpartyOf, dealWith, endOfDayIso, liveInvoices } from "../../lib/deals";
import { atHandle, dayKey, dealTypeForLabel, dealTypeText } from "../../lib/format";
import { withoutErrors } from "../../lib/form-errors";
import { dealMoneyPreview, splitPieces } from "../../lib/record-deal";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useBillingProfile, useCan, useMoneyContext, type DemoThread, useFeature } from "../../lib/use-demo";
import { CoverTile } from "../deal/cover-tile";
import { Docky } from "../docky";
import { paidWords } from "../pipeline";
import { Disclosure, SaveError, useLast } from "../sheet-parts";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { DealTypeSelect, MONEY_INPUT_ERROR, MoneyField, Select, Switch, TextArea, TextField, moneyFieldText } from "../ui/field";
import { Menu } from "../ui/menu";
import { formatMoney } from "../ui/money-value";
import { Sheet } from "../ui/sheet";
import { toast } from "../ui/toast";

/*
 * Recording and changing a deal (sheet 05): the brand, each piece on its own row, the money with its sums worked out
 * live, and the terms (a term nobody agreed stays "Not agreed"). Filling from the conversation only fills the form,
 * in Docky's orange; nothing is saved until the person saves. Nothing here is sent to the brand.
 */

interface PieceRow { id: string; label: string; format: DeliverableFormat | null; draft: string; live: string; due: string; done: boolean }
type UsageKind = "" | "organic" | "ads";
interface DealForm {
  /** A deal agreed elsewhere: who it's with, and whose deal it is. */
  who: string;
  creator: string;
  title: string;
  amount: string;
  dealType: DealType;
  paid: boolean;
  tds: string;
  /** Date inputs hold "YYYY-MM-DD" in the org's zone, or "". */
  due: string;
  pieces: PieceRow[];
  contact: string;
  usageKind: UsageKind;
  usage: string;
  usageEnds: string;
  exclusive: boolean;
  exclusivity: string;
  exclusivityEnds: string;
  /** "" is not agreed; "1", "2", "3" and any other count are rounds. */
  revisions: string;
  unlimited: boolean;
  advance: string;
  paymentDays: string;
  resultsDays: string;
  collab: boolean;
  collabWith: string;
  notes: string;
}
type ErrorKey = "who" | "creator" | "title" | "amount" | "tds" | "revisions" | "advance" | "paymentDays" | "resultsDays" | "contact";
type DealErrors = Partial<Record<ErrorKey, string>> & { pieces?: Record<string, string> };

// A closing phrase about money that already moved ("Payment's done") starts the deal as paid.
const PAID_PHRASE = /\b(?:paid|payment|sent|transferred|received)\b/i;
const digits = (text: string) => text.replace(/\D/g, "").slice(0, 3);
const numberText = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const rowId = () => `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function formFor(thread: DemoThread | undefined, deal: DealDto | null | undefined, timeZone: string, creator: string): DealForm {
  const day = (at: string | null | undefined) => (at ? dayKey(at, timeZone) : "");
  const terms = deal?.terms;
  const title = deal?.title ?? "";
  return {
    who: "",
    creator,
    title,
    amount: moneyFieldText(deal ? deal.amountMinor : thread?.dealSignal?.suggestedAmountMinor),
    dealType: deal?.dealType ?? thread?.dealSignal?.suggestedDealType ?? (thread ? dealTypeForLabel(thread.topLabel) : "brand"),
    paid: !deal && PAID_PHRASE.test(thread?.dealSignal?.phrase ?? ""),
    tds: "",
    due: day(deal?.dueAt),
    pieces: (terms?.deliverables ?? []).map((item) => ({ id: item.id, label: item.label, format: item.format ?? null, draft: day(item.draftDueAt), live: day(item.goLiveAt), due: day(item.dueAt), done: item.done })),
    contact: terms?.contactName ?? "",
    usageKind: terms?.usage ? (/organic/i.test(terms.usage) ? "organic" : "ads") : "",
    usage: terms?.usage && !/organic/i.test(terms.usage) ? terms.usage : "",
    usageEnds: day(terms?.usageEndsAt),
    exclusive: Boolean(terms?.exclusivity),
    exclusivity: terms?.exclusivity ?? "",
    exclusivityEnds: day(terms?.exclusivityEndsAt),
    revisions: numberText(terms?.revisionsIncluded),
    unlimited: Boolean(terms?.revisionsUnlimited),
    advance: numberText(terms?.advancePercent),
    paymentDays: numberText(terms?.paymentDays),
    resultsDays: numberText(terms?.resultsDueDays),
    collab: Boolean(terms?.collabWith),
    collabWith: terms?.collabWith ?? "",
    notes: terms?.notes ?? "",
  };
}

const piecesFromText = (text: string): PieceRow[] => splitPieces(text).map((piece) => ({ id: rowId(), label: piece.label, format: piece.format, draft: "", live: "", due: "", done: false }));

/** The group heading: small caps and a rule. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h3 className="flex items-center gap-3 text-eyebrow uppercase text-ink-3">{title}<span aria-hidden className="h-px flex-1 bg-hairline" /></h3>
      {children}
    </section>
  );
}

/** One of a piece's three dates: its word over a date field; the piece is in the name a screen reader hears. */
function PieceDate({ piece, word, value, onChange }: { piece: number; word: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11.8px] leading-4 text-ink-3"><span className="sr-only">{`Piece ${piece}: `}</span>{word}</span>
      <input type="date" aria-label={`Piece ${piece}: ${word.toLowerCase()}`} value={value} onChange={(event) => onChange(event.target.value)} className="dd-input !min-h-9 !px-2.5 !text-[13px]" />
    </label>
  );
}

/** A choice of a few: a radio group drawn as a row of segments, the picked one raised. */
function Choice({ label, hint, value, options, onChange, orange }: { label: string; hint?: string; value: string; options: ReadonlyArray<{ id: string; label: string }>; onChange: (id: string) => void; orange?: boolean }) {
  return (
    <div className="grid items-center gap-2 sm:grid-cols-[132px_minmax(0,1fr)]">
      <div><p className="text-[13px] font-semibold leading-[18px] text-ink-2">{label}</p>{hint && <p className="text-[12px] leading-4 text-ink-3">{hint}</p>}</div>
      <div role="radiogroup" aria-label={label} className={cx("dd-seg !flex flex-wrap", orange && "!bg-docky-tint")}>
        {options.map((option) => (
          <button key={option.id} type="button" role="radio" aria-checked={value === option.id} onClick={() => onChange(option.id)}>{option.label}</button>
        ))}
      </div>
    </div>
  );
}

/** A field Docky filled from the chat is orange, and says so; the person checks it like any other. */
const dockyField = (filled: boolean) => (filled ? "[&_.dd-input]:bg-docky-tint [&_.dd-input]:shadow-[inset_0_0_0_1px_var(--dd-docky)]" : "");
function FromChat({ show }: { show: boolean }) {
  return show ? <span className="mb-1 inline-flex items-center gap-1 text-caption font-semibold text-docky-ink"><Sparkles aria-hidden size={11} />from chat</span> : null;
}

/** The sums worked out under the fee: each cell is a figure and its name. */
function SumCell({ label, value, tone }: { label: string; value: string; tone?: "money" }) {
  return <div className="min-w-0 px-3.5 py-3"><p className="text-caption text-ink-3">{label}</p><p className={cx("mt-0.5 text-[14.5px] font-bold leading-5 tracking-[-0.015em]", tone === "money" ? "text-recovered" : "text-ink")}>{value}</p></div>;
}

/**
 * "Record a deal" from a conversation (`thread`), "Edit deal" (`deal`), or, with neither, "Add a deal" agreed outside
 * DealDock: then who it's with and (Roster) whose deal it is come first. Each piece is a row of its own with its own
 * dates. A paid deal has nothing left to track, so it has no pieces.
 */
export function DealSheet({ open, onClose, thread, deal, creators = [], igAccountId, payment = null }: {
  open: boolean;
  onClose: () => void;
  thread?: DemoThread;
  deal?: DealDto | null;
  /** Recording a payment a booking or payment tool reported in this conversation: it is handled with the sale. */
  payment?: LeadEventDto | null;
  /** "Add a deal": the creators it can be for (Roster offers a choice), and the one picked first. */
  creators?: Array<{ id: string; handle: string }>;
  igAccountId?: string;
}) {
  const { money, timezone, locale } = useMoneyContext();
  const editing = useLast(deal ?? null);
  const elsewhere = !thread && !editing;
  const reported = editing ? null : payment;
  // The reported amount fills the form only in the org's currency; otherwise the creator enters what reached them.
  const reportedMinor = reported?.amountMinor != null && reported.currencyCode === money.currency ? reported.amountMinor : null;
  const inr = money.currency === "INR";
  const handle = editing ? dealWith(editing) : thread ? atHandle(thread.handle) : null;
  // The fee is what its invoices bill shares of: it changes only once they're voided. A paid or cancelled deal keeps its fee and type.
  const settled = Boolean(editing && !isDealOpen(editing));
  const amountLocked = Boolean(editing && (liveInvoices(editing).length || settled));
  const base = formFor(thread, editing, timezone, igAccountId ?? creators[0]?.id ?? "");
  const initial = reported ? { ...base, paid: true, title: base.title || dealTypeText(base.dealType), amount: reportedMinor === null ? "" : moneyFieldText(reportedMinor) } : base;
  const start = useRef(initial);
  start.current = initial;
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<DealErrors>({});
  const [busy, setBusy] = useState(false);
  const [filling, setFilling] = useState(false);
  const [missing, setMissing] = useState<string[] | null>(null);
  const [fromChat, setFromChat] = useState<ReadonlySet<string>>(new Set());
  const [auto, setAuto] = useState(true);
  const [tds, setTds] = useState(inr);
  const [tdsOpen, setTdsOpen] = useState(false);
  const invoicing = useFeature("invoices");
  const [saveError, setSaveError] = useState<string | null>(null);
  // Beside the button that failed: the form's own error sits at its end, out of sight from here.
  const [fillError, setFillError] = useState<string | null>(null);
  const idempotency = useRef("");
  const formRef = useRef<HTMLFormElement>(null);
  const [advanceCustom, setAdvanceCustom] = useState(false);
  const canBilling = useCan("manage_settings");
  const billing = useBillingProfile(form.creator || undefined, open && canBilling !== false);
  const taxPercent = taxPercentOf(billing.data?.profile ?? null);
  useEffect(() => {
    if (!open) return;
    setForm(start.current);
    setErrors({});
    setMissing(null);
    setFromChat(new Set());
    setAuto(!editing);
    setAdvanceCustom(Boolean(start.current.advance) && !["30", "50"].includes(start.current.advance));
    setTds(inr);
    setTdsOpen(false);
    setSaveError(null);
    idempotency.current = `deal-${thread?.id ?? "elsewhere"}-${Date.now()}`;
    // Resets only when the sheet opens or its subject changes, never under the creator's typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, thread?.id, editing?.id, reported?.id]);

  const set = <K extends keyof DealForm>(key: K, value: DealForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    // The tax is checked against the fee, so a new fee settles both.
    setErrors((current) => withoutErrors(current, key, ...(key === "amount" ? ["tds"] : [])));
  };
  const setPiece = (id: string, patch: Partial<PieceRow>) => { setAuto(false); setErrors((current) => (current.pieces ? { ...current, pieces: withoutErrors(current.pieces, id) } : current)); setForm((current) => ({ ...current, pieces: current.pieces.map((row) => (row.id === id ? { ...row, ...patch } : row)) })); };
  const setTitle = (title: string) => {
    setForm((current) => ({ ...current, title, ...(auto && !current.paid ? { pieces: piecesFromText(title) } : {}) }));
    setErrors((current) => withoutErrors(current, "title"));
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const who = counterpartyOf(form.who);
  const filled = (key: string) => fromChat.has(key);

  const fill = async () => {
    if (!thread) return;
    setFilling(true);
    setFillError(null);
    try {
      const suggestion = await appStore.suggestDeal(thread.id);
      const terms = suggestion.terms;
      const day = (at: string | null) => (at ? dayKey(at, timezone) : "");
      const got = new Set<string>();
      setForm((current) => {
        const next: DealForm = { ...current };
        if (suggestion.title) { next.title = suggestion.title; got.add("title"); }
        if (suggestion.dealType) { next.dealType = suggestion.dealType; got.add("dealType"); }
        if (suggestion.amountMinor !== null) { next.amount = moneyFieldText(suggestion.amountMinor); got.add("amount"); }
        if (suggestion.dueAt) { next.due = day(suggestion.dueAt); got.add("due"); }
        if (terms.deliverables.length) {
          // "2 reels" is two pieces: a counted label from the chat is split into a row each, sharing its dates.
          next.pieces = terms.deliverables.flatMap((item) => {
            const parts = splitPieces(item.label);
            const dates = { draft: day(item.draftDueAt ?? null), live: day(item.goLiveAt ?? null), due: day(item.dueAt), done: item.done };
            if (parts.length < 2) return [{ id: item.id || rowId(), label: item.label, format: item.format ?? null, ...dates }];
            return parts.map((part) => ({ id: rowId(), label: part.label, format: part.format ?? item.format ?? null, ...dates }));
          });
          got.add("pieces");
        } else if (suggestion.title && !current.paid) next.pieces = piecesFromText(suggestion.title);
        if (terms.usage) { next.usageKind = /organic/i.test(terms.usage) ? "organic" : "ads"; next.usage = /organic/i.test(terms.usage) ? "" : terms.usage; got.add("usage"); }
        if (terms.usageEndsAt) next.usageEnds = day(terms.usageEndsAt);
        if (terms.exclusivity) { next.exclusive = true; next.exclusivity = terms.exclusivity; got.add("exclusivity"); }
        if (terms.exclusivityEndsAt) next.exclusivityEnds = day(terms.exclusivityEndsAt);
        if (terms.revisionsIncluded !== null) { next.revisions = String(terms.revisionsIncluded); next.unlimited = false; got.add("revisions"); }
        if (terms.advancePercent !== null) { next.advance = String(terms.advancePercent); got.add("advance"); }
        if (terms.paymentDays !== null) { next.paymentDays = String(terms.paymentDays); got.add("paymentDays"); }
        if (terms.notes) { next.notes = terms.notes; got.add("notes"); }
        return next;
      });
      setAuto(false);
      setErrors((current) => withoutErrors(current, ...got));
      setFromChat(got);
      setMissing(suggestion.missing);
    } catch (failure) {
      setFillError(errorMessage(failure, "Couldn't read the terms from this chat. Fill them in yourself."));
    } finally {
      setFilling(false);
    }
  };

  const iso = (original: string | null | undefined, value: string, kind: "noon" | "end"): string | null => {
    if (!value) return null;
    if (original && dayKey(original, timezone) === value) return original;
    const end = endOfDayIso(value, timezone);
    // A go-live or draft day with no time lands at noon; a deadline is the end of its day, so it isn't late until it is over.
    return end && kind === "noon" ? new Date(Date.parse(end) - (12 * 3600 - 1) * 1000).toISOString() : end;
  };

  const submit = async () => {
    const next: DealErrors = {};
    const amountMinor = form.amount ? parseMoneyInput(form.amount) : null;
    const tdsMinor = form.paid && inr && form.tds ? parseMoneyInput(form.tds) : null;
    const whole = (text: string, max: number, key: ErrorKey, message: string) => {
      if (text && Number(text) > max) next[key] = message;
      return text ? Number(text) : null;
    };
    if (elsewhere && !who) next.who = "Say who it's with: an @handle, an email address or a name.";
    if (elsewhere && !form.creator) next.creator = "Choose whose deal it is.";
    if (!form.title.trim()) next.title = "Say what it's for, like “1 reel + 2 stories”.";
    if (!amountMinor) next.amount = form.amount ? MONEY_INPUT_ERROR : "Add the fee, without GST. You can change it later.";
    if (form.paid && inr && form.tds && (tdsMinor === null || (amountMinor !== null && tdsMinor >= amountMinor))) next.tds = "Enter tax that is less than the amount.";
    const revisionsIncluded = form.unlimited ? null : whole(form.revisions, 20, "revisions", "Up to 20.");
    const advancePercent = whole(form.advance, 100, "advance", "Up to 100%.");
    const paymentDays = whole(form.paymentDays, 365, "paymentDays", "Up to 365 days.");
    const resultsDueDays = whole(form.resultsDays, 60, "resultsDays", "Up to 60 days.");
    const pieceErrors: Record<string, string> = {};
    if (!form.paid) {
      for (const row of form.pieces) {
        if (!row.label.trim()) continue;
        if (row.live && row.due && row.due < row.live) pieceErrors[row.id] = "The deadline is before it goes live. Change one of them.";
        else if (row.draft && row.live && row.draft > row.live) pieceErrors[row.id] = "The draft is due after it goes live. Change one of them.";
      }
    }
    if (Object.keys(pieceErrors).length) next.pieces = pieceErrors;
    setErrors(next);
    if (next.tds) setTdsOpen(true);
    if (Object.keys(next).length || !amountMinor) {
      // Save stays enabled and jumps to the first problem.
      requestAnimationFrame(() => {
        const field = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid=true]");
        field?.focus({ preventScroll: true });
        field?.scrollIntoView({ block: "center", behavior: "auto" });
      });
      return;
    }
    // A piece keeps its post and results through an edit; the checklist stays as ticked.
    const before = new Map((editing?.terms.deliverables ?? []).map((item) => [item.id, item]));
    const deliverables: DealDeliverable[] = form.paid ? [] : form.pieces.filter((row) => row.label.trim()).map((row) => {
      const old = before.get(row.id);
      return {
        ...old,
        id: row.id,
        label: row.label.trim(),
        format: row.format ?? old?.format ?? null,
        draftDueAt: iso(old?.draftDueAt, row.draft, "noon"),
        goLiveAt: iso(old?.goLiveAt, row.live, "noon"),
        dueAt: iso(old?.dueAt, row.due, "end"),
        done: row.done,
      };
    });
    const terms: DealTerms = {
      ...editing?.terms,
      deliverables,
      usage: form.usageKind === "organic" ? "Organic only" : form.usageKind === "ads" ? form.usage.trim() || "Ads too" : null,
      usageEndsAt: form.usageKind === "ads" ? endOfDayIso(form.usageEnds, timezone) : null,
      exclusivity: form.exclusive ? form.exclusivity.trim() || null : null,
      exclusivityEndsAt: form.exclusive ? endOfDayIso(form.exclusivityEnds, timezone) : null,
      revisionsIncluded,
      revisionsUnlimited: form.unlimited,
      contactName: form.contact.trim() || null,
      resultsDueDays,
      collabWith: form.collab ? form.collabWith.trim() || null : null,
      advancePercent,
      paymentDays,
      notes: form.notes.trim() || null,
      disclosure: editing?.terms.disclosure ?? [],
    };
    const dueAt = form.paid ? null : endOfDayIso(form.due, timezone);
    const amount = formatMoney(amountMinor, null, "exact", money);
    const paid = form.paid ? { paid: tdsMinor ? { tdsMinor } : {} } : {};
    setBusy(true);
    setSaveError(null);
    try {
      if (editing) {
        await appStore.updateDeal(editing.id, { title: form.title.trim(), ...(settled ? {} : { dealType: form.dealType }), ...(amountLocked ? {} : { amountMinor }), terms, ...(settled ? {} : { dueAt }) });
        toast("Deal updated.", { tone: "success" });
      } else {
        const subject = thread ? { threadId: thread.id } : { igAccountId: form.creator, ...who! };
        await appStore.createDeal({ ...subject, title: form.title.trim(), dealType: form.dealType, amountMinor, terms, dueAt, ...paid, idempotencyKey: idempotency.current, ...(reported ? { leadEventId: reported.id } : {}) });
        const pieces = deliverables.length;
        toast(form.paid ? `Deal recorded. ${amount} is in your revenue now.` : `Deal recorded${pieces ? ` · ${pieces} ${pieces === 1 ? "piece" : "pieces"}` : ""} · ${amount}.`, { tone: "success" });
      }
      onClose();
    } catch (failure) {
      setSaveError(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const feeMinor = form.amount ? parseMoneyInput(form.amount) ?? 0 : 0;
  const sums = dealMoneyPreview({ feeMinor, taxPercent, advancePercent: form.advance ? Math.min(100, Number(form.advance)) : null, tds: tds && inr });
  const show = (minor: number) => formatMoney(minor, null, "exact", money);
  const pieceCount = form.pieces.filter((row) => row.label.trim()).length;
  const filledCount = fromChat.size;
  const revisionOptions = [{ id: "", label: "Not agreed" }, { id: "1", label: "1" }, { id: "2", label: "2" }, { id: "3", label: "3" }, ...(form.revisions && !["1", "2", "3"].includes(form.revisions) && !form.unlimited ? [{ id: form.revisions, label: form.revisions }] : []), { id: "unlimited", label: "No limit" }];
  const advanceKind = advanceCustom || (form.advance && !["30", "50"].includes(form.advance)) ? "custom" : form.advance;
  const advanceOptions = [{ id: "", label: "None" }, { id: "30", label: "30%" }, { id: "50", label: "50%" }, { id: "custom", label: "Custom" }];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? "Edit deal" : "Record a deal"}
      description={reported
        ? <>{paidWords(reported, locale)}{reported.payerName ? <> by <bdi>{reported.payerName}</bdi></> : null}. {reportedMinor === null ? "Enter what reached you, then save." : "Check it, then save to add it to your revenue."}</>
        : elsewhere
        ? "For a deal agreed outside DealDock, like on a call or WhatsApp. Nothing is sent to the brand."
        : handle === null ? undefined : editing ? <>With <bdi>{handle}</bdi></> : <>What you agreed with <bdi>{handle}</bdi>. Nothing is sent to the brand.</>}
      placement="drawer"
      dirty={dirty && !busy}
      footer={(
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p className="inline-flex items-center gap-1.5 text-caption text-ink-3"><Lock aria-hidden size={12} />Saved to DealDock only</p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
            {/* 08 · E: emerald when it records money that arrived, ink when it is owed. */}
            <Button variant={!editing && form.paid ? "money" : "primary"} loading={busy} loadingLabel="Saving…" onClick={() => void submit()}>{editing ? "Save" : "Save deal"}</Button>
          </div>
        </div>
      )}
    >
      <form ref={formRef} className="flex flex-col gap-6" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {thread && !editing && (missing === null ? (
          <div className="flex flex-col items-start gap-2">
            <Button variant="secondary" size="sm" icon={MessageSquareText} loading={filling} loadingLabel="Reading the chat…" onClick={() => void fill()}>Fill from conversation</Button>
            <SaveError message={fillError} />
          </div>
        ) : (
          <div role="status" className="flex items-start gap-3 rounded-2xl bg-docky-tint px-4 py-3 text-[14px] leading-5 text-ink-2">
            <Docky mood="happy" size={36} variant="head" className="shrink-0" />
            <div>
              <p><b className="font-semibold text-docky-ink">Docky filled {filledCount} {filledCount === 1 ? "field" : "fields"} from the chat.</b> Check each one; orange fields came from Docky.</p>
              {missing.length > 0 && <p className="mt-0.5">Not in the chat: {missing.join(", ")}.</p>}
            </div>
          </div>
        ))}

        <Group title="Brand">
          {elsewhere && (
            <>
              <TextField label="Who it's with" value={form.who} maxLength={120} placeholder="@brand, an email address or a name" error={errors.who} helper="An Instagram @handle, an email address or a name, as it should show on your deals." onChange={(event) => set("who", event.target.value)} />
              {creators.length > 1 && (
                <Select label="Creator" value={form.creator} error={errors.creator} onChange={(event) => set("creator", event.target.value)}>
                  {creators.map((item) => <option key={item.id} value={item.id}>@{item.handle}</option>)}
                </Select>
              )}
            </>
          )}
          <div className={dockyField(filled("title"))}>
            <FromChat show={filled("title")} />
            <TextField label="What" value={form.title} maxLength={120} placeholder="2 reels + 1 story" error={errors.title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={dockyField(filled("dealType"))}>
              <FromChat show={filled("dealType")} />
              <DealTypeSelect label="Type" value={form.dealType} disabled={settled} onChange={(type) => set("dealType", type)} />
            </div>
            <TextField label="Reviews your drafts, optional" value={form.contact} maxLength={60} placeholder="Riya · marketing" onChange={(event) => set("contact", event.target.value)} helper="The name “Ask Riya” and the review link address." />
          </div>
        </Group>

        {!form.paid && (
          <Group title={`Pieces · ${pieceCount}`}>
            <div className={cx("flex flex-col gap-2", dockyField(filled("pieces")))}>
              <FromChat show={filled("pieces")} />
              {form.pieces.length === 0 && <p className="rounded-2xl bg-inset px-4 py-3 text-[14px] text-ink-2">Type what it is above, like “2 reels + 1 story”, and each piece gets a row. Or add them one at a time.</p>}
              {form.pieces.map((row, index) => (
                <div key={row.id} className="rounded-xl bg-surface p-3 shadow-[inset_0_0_0_1px_var(--dd-border)]" data-testid="piece-row">
                  <div className="flex items-center gap-2.5">
                    <CoverTile item={{ label: row.label, format: row.format }} index={index} seed={editing?.id ?? "new"} size={30} height={42} />
                    <TextField label={`Piece ${index + 1}`} hideLabel value={row.label} maxLength={120} placeholder="Reel 1" className="min-w-0 flex-1" onChange={(event) => setPiece(row.id, { label: event.target.value })} />
                    <Menu label={`More for piece ${index + 1}`} align="end" items={[
                      { label: "Duplicate", icon: Copy, onSelect: () => { setAuto(false); setForm((current) => { const at = current.pieces.findIndex((item) => item.id === row.id); const copy = { ...row, id: rowId(), done: false }; return { ...current, pieces: [...current.pieces.slice(0, at + 1), copy, ...current.pieces.slice(at + 1)] }; }); } },
                      { label: "Remove", icon: Trash2, destructive: true, onSelect: () => { setAuto(false); set("pieces", form.pieces.filter((item) => item.id !== row.id)); } },
                    ]} />
                  </div>
                  <div className="mt-2.5 grid gap-2 min-[420px]:grid-cols-3">
                    <PieceDate piece={index + 1} word="Draft by" value={row.draft} onChange={(draft) => setPiece(row.id, { draft })} />
                    <PieceDate piece={index + 1} word="Goes live" value={row.live} onChange={(live) => setPiece(row.id, { live })} />
                    <PieceDate piece={index + 1} word="Deadline" value={row.due} onChange={(due) => setPiece(row.id, { due })} />
                  </div>
                  {errors.pieces?.[row.id] && <p role="alert" tabIndex={-1} data-invalid="true" className="mt-2 text-caption text-danger">{errors.pieces[row.id]}</p>}
                </div>
              ))}
              <Button variant="secondary" icon={Plus} className="w-full justify-center" onClick={() => { setAuto(false); set("pieces", [...form.pieces, { id: rowId(), label: "", format: null, draft: "", live: "", due: "", done: false }]); }}>Add a piece</Button>
              <p className="rounded-2xl bg-inset px-4 py-3 text-caption text-ink-2">Two reels are two pieces. Each gets its own dates, review link, checklist and results, so one can be live while the other waits.</p>
            </div>
          </Group>
        )}

        <Group title="Money">
          <div className={dockyField(filled("amount"))}>
            <FromChat show={filled("amount")} />
            <MoneyField label="Amount" value={form.amount} disabled={amountLocked} onChange={(text) => set("amount", text)} error={errors.amount} placeholder="80000" helper={settled ? "A paid or cancelled deal keeps its amount." : amountLocked ? "Its invoices bill this amount. Void them to change it." : "The fee, without GST."} />
          </div>
          {!editing && (
            <Switch checked={form.paid} onChange={(paid) => setForm((current) => ({ ...current, paid, ...(paid ? { pieces: [] } : auto ? { pieces: piecesFromText(current.title) } : {}) }))} label="Already paid?" description={form.paid ? "It goes into your revenue now." : "DealDock keeps track of it until you're paid."} />
          )}
          {form.paid ? inr && (
            <Disclosure summary="Received less than this?" open={tdsOpen} onToggle={setTdsOpen}>
              <MoneyField label="Tax withheld (TDS)" optional value={form.tds} onChange={(text) => set("tds", text)} error={errors.tds} helper="Your revenue still records the full amount." />
            </Disclosure>
          ) : (
            <>
              {!settled && <TextField label="Payment due, optional" type="date" value={form.due} onChange={(event) => set("due", event.target.value)} />}
              <Choice label="Advance" hint="Share paid before the work" value={advanceKind} options={advanceOptions} onChange={(id) => { setAdvanceCustom(id === "custom"); if (id !== "custom") set("advance", id); }} orange={filled("advance")} />
              {advanceKind === "custom" && <TextField label="Advance (%)" inputMode="numeric" value={form.advance} error={errors.advance} placeholder="40" onChange={(event) => set("advance", digits(event.target.value))} />}
              <div className={cx("grid gap-4 sm:grid-cols-2", dockyField(filled("paymentDays")))}>
                <TextField label="Pay within (days)" inputMode="numeric" value={form.paymentDays} error={errors.paymentDays} helper={invoicing ? "Of each invoice" : "Counted from when you bill them"} onChange={(event) => set("paymentDays", digits(event.target.value))} />
                {inr && <Switch checked={tds} onChange={setTds} label="They hold TDS" description={`10% of the fee, for the sums below only`} />}
              </div>
              {feeMinor > 0 && (
                <div role="group" aria-label="Sums worked out from the fee" className="grid divide-hairline overflow-hidden rounded-xl bg-inset/40 shadow-[inset_0_0_0_1px_var(--dd-hairline)] sm:grid-cols-3 sm:divide-x">
                  <SumCell label={taxPercent > 0 ? `Total with GST ${taxPercent}%` : "Total"} value={show(sums.totalMinor)} />
                  <SumCell label={sums.advanceMinor > 0 ? "Advance · balance" : "Balance"} value={sums.advanceMinor > 0 ? `${show(sums.advanceMinor)} · ${show(sums.balanceMinor)}` : show(sums.balanceMinor)} />
                  <SumCell label="Reaches you" value={show(sums.reachesMinor)} tone="money" />
                </div>
              )}
              {feeMinor > 0 && <p className="-mt-2 text-caption text-ink-3">Advance and TDS are optional. “Reaches you” is the total less the TDS. The sums update as you type.</p>}
            </>
          )}
        </Group>

        <Group title="Terms">
          <TextField label="Results due (days after each post), optional" inputMode="numeric" value={form.resultsDays} error={errors.resultsDays} placeholder="7" onChange={(event) => set("resultsDays", digits(event.target.value))} />
          <Choice label="Post as" value={form.collab ? "collab" : "mine"} options={[{ id: "mine", label: "On my profile" }, { id: "collab", label: "Collab" }]} onChange={(id) => set("collab", id === "collab")} />
          {form.collab && <TextField label="Collab with" value={form.collabWith} maxLength={60} placeholder="@punerunexpo" onChange={(event) => set("collabWith", event.target.value)} />}
          <Choice label="Usage rights" hint="Can they reuse it?" value={form.usageKind} options={[{ id: "", label: "Not agreed" }, { id: "organic", label: "Organic only" }, { id: "ads", label: "Ads too" }]} onChange={(id) => set("usageKind", id as UsageKind)} orange={filled("usage")} />
          {form.usageKind === "ads" && (
            <div className="grid grid-cols-[minmax(0,1fr)_150px] items-start gap-2">
              <TextField label="Usage, optional" value={form.usage} maxLength={200} placeholder="Paid ads, 3 months" onChange={(event) => set("usage", event.target.value)} />
              <TextField label="Usage ends" type="date" value={form.usageEnds} onChange={(event) => set("usageEnds", event.target.value)} />
            </div>
          )}
          <Choice label="Exclusivity" value={form.exclusive ? "yes" : ""} options={[{ id: "", label: "Not agreed" }, { id: "yes", label: "Agreed" }]} onChange={(id) => set("exclusive", id === "yes")} orange={filled("exclusivity")} />
          {form.exclusive && (
            <div className="grid grid-cols-[minmax(0,1fr)_150px] items-start gap-2">
              <TextField label="Exclusivity, optional" value={form.exclusivity} maxLength={200} placeholder="No other skincare brands" onChange={(event) => set("exclusivity", event.target.value)} />
              <TextField label="Exclusivity ends" type="date" value={form.exclusivityEnds} onChange={(event) => set("exclusivityEnds", event.target.value)} />
            </div>
          )}
          {(form.usageEnds || form.exclusivityEnds) && <p className="-mt-2 text-caption text-ink-3">Today reminds you two weeks before usage ends, and other brands&apos; chats show the exclusivity until it ends.</p>}
          <Choice label="Revisions" value={form.unlimited ? "unlimited" : form.revisions} options={revisionOptions} onChange={(id) => { set("unlimited", id === "unlimited"); set("revisions", id === "unlimited" ? "" : id); }} orange={filled("revisions")} />
          {errors.revisions && <p role="alert" className="-mt-2 text-caption text-danger">{errors.revisions}</p>}
          <TextArea label="Notes, optional" rows={2} maxLength={500} value={form.notes} onChange={(event) => set("notes", event.target.value)} />
        </Group>
        <SaveError message={saveError} />
      </form>
    </Sheet>
  );
}
