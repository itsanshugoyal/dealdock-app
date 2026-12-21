"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CircleOff, Copy, ExternalLink, Lock } from "lucide-react";
import { addDays, creatorMessage, dayIn, formatMoneyExact, parseMoneyInput, questionTitle, weeklyUpdate, type CreatorQuestion } from "@dealdock/core";
import { copyText } from "../../lib/clipboard";
import { dayShort, daysText, monthText, threadHref, UPDATE_DAYS, weeklyInput, type CreatorView, type WordsContext } from "../../lib/creators";
import { agoText, pluralize, roleText } from "../../lib/format";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useApp, useSeats } from "../../lib/use-demo";
import { GoalSheet } from "../goal-editor";
import { Button, buttonClasses } from "../ui/button";
import { cx } from "../ui/cx";
import { Skeleton } from "../ui/feedback";
import { MONEY_INPUT_ERROR, MoneyField, moneyFieldText, Select, Switch, TextField } from "../ui/field";
import { Avatar } from "../ui/sender";
import { Sheet } from "../ui/sheet";
import { toast } from "../ui/toast";

export type CreatorSheetState = { kind: "ask" | "update" | "who" | "goal" | "reconnect"; id: string } | { kind: "add" } | null;

const whatsApp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** DealDock writes the words; a person copies or opens them and sends. */
function YouSendIt() {
  return <p className="mr-auto flex items-center gap-1.5 text-caption text-ink-3"><Lock aria-hidden size={14} />You send it</p>;
}

function Words({ text, label }: { text: string; label: string }) {
  return <p role="region" aria-label={label} aria-live="polite" className="whitespace-pre-line break-words rounded-2xl rounded-br-md bg-inset px-4 py-3 text-body leading-6 text-ink">{text}</p>;
}

/** Every Creators sheet, opened by one state. Each starts fresh when it opens. */
export function CreatorSheets({ state, views, ctx, limit, single = false, onClose }: {
  state: CreatorSheetState;
  views: readonly CreatorView[];
  ctx: WordsContext;
  limit: number;
  /** Solo and Studio: the goal is the workspace's own. */
  single?: boolean;
  onClose: () => void;
}) {
  const view = state && "id" in state ? views.find((item) => item.creator.id === state.id) ?? null : null;
  const open = (kind: string) => state?.kind === kind;
  return (
    <>
      <AddSheet open={open("add")} used={views.length} limit={limit} canConnect={ctx.canConnect} onClose={onClose} />
      {view && (
        <>
          <AskSheet open={open("ask")} view={view} ctx={ctx} onClose={onClose} />
          <UpdateSheet open={open("update")} view={view} ctx={ctx} onClose={onClose} />
          <WhoSheet open={open("who")} view={view} ctx={ctx} onClose={onClose} views={views} />
          <ReconnectSheet open={open("reconnect")} view={view} onClose={onClose} />
          {single ? <GoalSheet open={open("goal")} onClose={onClose} current={view.creator.goalMinor} /> : <CreatorGoalSheet open={open("goal")} view={view} onClose={onClose} />}
        </>
      )}
    </>
  );
}

const questionKey = (question: CreatorQuestion) => `${question.threadId}:${question.fact}`;

/** One message with everything only the creator can answer. */
function AskSheet({ open, view, ctx, onClose }: { open: boolean; view: CreatorView; ctx: WordsContext; onClose: () => void }) {
  const { questions, earned } = view.creator;
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [money, setMoney] = useState(false);
  useEffect(() => { if (open) { setOff(new Set()); setMoney(false); } }, [open]);
  const month = earned.at(-1)?.month ?? "";
  const monthName = month ? monthText(month, ctx.locale) : "";
  const soFar = `${monthName} so far: ${formatMoneyExact(view.earnedMinor, ctx.money)}.`;
  const picked = questions.filter((question) => !off.has(questionKey(question)));
  const text = creatorMessage({ name: view.first, questions: picked, extra: money ? soFar : null });
  const conversations = new Set(questions.map((question) => question.threadId)).size;
  const flip = (key: string) => setOff((current) => { const next = new Set(current); if (!next.delete(key)) next.add(key); return next; });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Message for ${view.first}`}
      description={questions.length ? `${questions.length} ${pluralize(questions.length, "question")} from ${conversations} ${pluralize(conversations, "conversation")}` : "Nothing is waiting on an answer"}
      initialFocus="title"
      footer={
        <>
          <YouSendIt />
          <a href={whatsApp(text)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary" })}><ExternalLink aria-hidden size={18} />Open in WhatsApp</a>
          <Button variant="primary" icon={Copy} disabled={!picked.length && !money} onClick={() => void copyText(text, "Message copied.")}>Copy message</Button>
        </>
      }
    >
      <ul className="divide-y divide-hairline border-y border-hairline">
        {questions.map((question) => {
          const key = questionKey(question);
          return (
            <li key={key} className="flex items-start gap-3 py-3">
              <Check id={`ask-${key}`} checked={!off.has(key)} onChange={() => flip(key)} label={questionTitle(question.fact)} />
              <Link href={threadHref(question.threadId, view.creator.id)} className="ml-auto shrink-0 pt-0.5 text-caption text-ink-3 underline-offset-2 hover:text-ink hover:underline">
                {question.name ?? `@${question.handle}`} asked {agoText(Date.parse(question.askedAt), ctx.now, ctx.locale, ctx.timeZone)}
              </Link>
            </li>
          );
        })}
        <li className="flex items-start gap-3 py-3">
          <Check id="ask-money" checked={money} onChange={() => setMoney((on) => !on)} label={`Add ${monthName} so far`} />
        </li>
      </ul>
      <div className="mt-4"><Words text={text} label="The message" /></div>
      {questions.length > 0 && <p className="mt-3 text-caption text-ink-3">Put the answers into the waiting drafts. You still approve each reply.</p>}
    </Sheet>
  );
}

function Check({ id, checked, onChange, label }: { id: string; checked: boolean; onChange: () => void; label: string }) {
  return (
    <label htmlFor={id} className="flex min-w-0 cursor-pointer items-start gap-3 text-body text-ink">
      <input id={id} type="checkbox" checked={checked} onChange={onChange} className="mt-0.5 dd-check" />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

/** The creator's week in words, from the records. */
function UpdateSheet({ open, view, ctx, onClose }: { open: boolean; view: CreatorView; ctx: WordsContext; onClose: () => void }) {
  const { ledger } = useApp();
  const [amounts, setAmounts] = useState(true);
  const [hinglish, setHinglish] = useState(false);
  const text = useMemo(() => weeklyUpdate(weeklyInput(view, ledger, { amounts, language: hinglish ? "hinglish" : "en" }, ctx)), [view, ledger, amounts, hinglish, ctx]);
  const today = dayIn(ctx.now, ctx.timeZone);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Update for ${view.first}`}
      description={`The last ${UPDATE_DAYS} days, ${daysText({ from: addDays(today, 1 - UPDATE_DAYS), to: today }, ctx.locale)}`}
      initialFocus="title"
      footer={
        <>
          <YouSendIt />
          <a href={whatsApp(text)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary" })}><ExternalLink aria-hidden size={18} />Open in WhatsApp</a>
          <Button variant="primary" icon={Copy} onClick={() => void copyText(text, "Update copied.")}>Copy update</Button>
        </>
      }
    >
      <Words text={text} label="The update" />
      <div className="mt-4 divide-y divide-hairline border-t border-hairline">
        <Switch className="py-3" checked={amounts} onChange={setAmounts} label="Include amounts" />
        <Switch className="py-3" checked={hinglish} onChange={setHinglish} label="Write it in Hinglish" />
      </div>
    </Sheet>
  );
}

/** Who looks after a creator, and who covers while they're away. A label: everyone keeps the access they have. */
function WhoSheet({ open, view, ctx, onClose, views }: { open: boolean; view: CreatorView; ctx: WordsContext; onClose: () => void; views: readonly CreatorView[] }) {
  const seats = useSeats();
  const { lookedAfterBy, cover } = view.creator;
  const today = dayIn(ctx.now, ctx.timeZone);
  const [who, setWho] = useState<string | null>(null);
  const [covered, setCovered] = useState(false);
  const [by, setBy] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setWho(lookedAfterBy?.seatId ?? null);
    setCovered(cover !== null);
    setBy(cover?.seatId ?? "");
    setFrom(cover?.from ?? today);
    setTo(cover?.to ?? addDays(today, 7));
    setError(null);
    // Only opening starts it again; a background refresh must not undo a choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const people = seats.data ?? [];
  const nameOf = (id: string) => { const seat = people.find((item) => item.id === id); return seat?.name ?? seat?.email ?? "them"; };
  const looksAfter = (id: string) => views.filter((item) => item.creator.lookedAfterBy?.seatId === id).length;
  const standIns = people.filter((seat) => seat.id !== who);
  const coverOn = covered && who !== null && standIns.length > 0;
  const standIn = standIns.some((seat) => seat.id === by) ? by : standIns[0]?.id ?? "";

  const save = async () => {
    if (coverOn && (!from || !to || from > to)) { setError("The last day comes before the first."); return; }
    setBusy(true);
    setError(null);
    try {
      await appStore.updateCreator(view.creator.id, { lookedAfterBySeatId: who, cover: coverOn ? { seatId: standIn, from, to } : null });
      toast(who ? `${nameOf(who)} looks after ${view.first}.` : `Nobody is set to look after ${view.first}.`, { tone: "success" });
      onClose();
    } catch (failure) {
      setError(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Who looks after ${view.first}`}
      description="A name on the list, so everyone knows who answers. It changes nobody's access."
      initialFocus="title"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} loadingLabel="Saving…" disabled={!seats.data} onClick={() => void save()}>Save</Button></>}
    >
      {!seats.data ? <div className="flex flex-col gap-2"><Skeleton className="h-14 rounded-xl" /><Skeleton className="h-14 rounded-xl" /></div> : (
        <fieldset className="divide-y divide-hairline border-y border-hairline">
          <legend className="sr-only">Who looks after {view.first}</legend>
          {people.map((seat) => {
            const count = looksAfter(seat.id);
            return (
              <PersonRow key={seat.id} name={seat.name ?? seat.email} handle={seat.name ?? seat.email} note={[roleText(seat.role), count ? `looks after ${count} ${pluralize(count, "creator")}` : null].filter(Boolean).join(" · ")} checked={who === seat.id} onChange={() => setWho(seat.id)} />
            );
          })}
          <PersonRow name="Nobody" note="Anyone on the team can pick things up" checked={who === null} onChange={() => setWho(null)} />
        </fieldset>
      )}
      {who !== null && standIns.length > 0 && (
        <div className="mt-4 rounded-2xl bg-inset p-4">
          <Switch checked={covered} onChange={setCovered} label={<span className="font-semibold">Someone covers while {nameOf(who)} is away</span>} />
          {covered && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Select label="Who" className="sm:col-span-2" value={standIn} onChange={(event) => setBy(event.target.value)}>
                {standIns.map((seat) => <option key={seat.id} value={seat.id}>{seat.name ?? seat.email}</option>)}
              </Select>
              <TextField label="First day" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
              <TextField label="Last day" type="date" min={from} value={to} onChange={(event) => setTo(event.target.value)} />
              <p className="text-caption text-ink-3 sm:col-span-2">It ends by itself{to ? ` after ${dayShort(to, ctx.locale)}` : ""}.</p>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-caption text-danger">{error}</p>}
    </Sheet>
  );
}

function PersonRow({ name, handle, note, checked, onChange }: { name: string; handle?: string; note: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-3">
      {handle ? <Avatar handle={handle} name={name} size={32} /> : <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-inset text-ink-3"><CircleOff size={16} /></span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">{name}</span>
        <span className="block text-caption text-ink-3">{note}</span>
      </span>
      <input type="radio" name="looked-after" checked={checked} onChange={onChange} className="dd-check" />
    </label>
  );
}

/** A creator's own monthly goal (Roster). */
function CreatorGoalSheet({ open, view, onClose }: { open: boolean; view: CreatorView; onClose: () => void }) {
  const current = view.creator.goalMinor;
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setText(moneyFieldText(current)); setError(null); } }, [open, current]);
  const save = async (clear = false) => {
    const goalMinor = clear ? null : parseMoneyInput(text);
    if (!clear && (!goalMinor || goalMinor <= 0)) { setError(MONEY_INPUT_ERROR); return; }
    setBusy(true);
    try {
      await appStore.updateCreator(view.creator.id, { goalMinor });
      toast(clear ? "Goal removed." : "Goal saved.", { tone: "success" });
      onClose();
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't save the goal. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`${view.first}'s monthly goal`}
      placement="dialog"
      footer={<>{current !== null && <Button variant="danger-ghost" className="mr-auto" disabled={busy} onClick={() => void save(true)}>Remove goal</Button>}<Button variant="primary" loading={busy} loadingLabel="Saving…" disabled={!text.trim()} onClick={() => void save()}>Save goal</Button></>}
    >
      <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <MoneyField label="Goal" value={text} onChange={setText} error={error} placeholder="150000" helper="Only money that arrived counts toward it." preview={(amount) => <>That&apos;s {amount} a month.</>} />
      </form>
    </Sheet>
  );
}

/** A message asking the creator to sign Instagram in again: only they can. */
function ReconnectSheet({ open, view, onClose }: { open: boolean; view: CreatorView; onClose: () => void }) {
  const waiting = view.reply.count;
  const text = `Hi ${view.first}! Instagram signed DealDock out, so ${waiting ? `nobody can answer the ${waiting === 1 ? "person" : `${waiting} people`} waiting for you` : "new messages aren't coming in"}. When can we sign you in again? It takes a minute, on Instagram's own page, and I never see your password.`;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Reconnect ${view.first}'s Instagram`}
      description={`Only ${view.first} can sign in. The workspace owner opens it from Settings › Instagram.`}
      initialFocus="title"
      footer={<><YouSendIt /><a href={whatsApp(text)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary" })}><ExternalLink aria-hidden size={18} />Open in WhatsApp</a><Button variant="primary" icon={Copy} onClick={() => void copyText(text, "Message copied.")}>Copy message</Button></>}
    >
      <Words text={text} label="The message" />
    </Sheet>
  );
}

const INVITE = "Hi! I'd like to add your Instagram to DealDock, so I can answer brands for you. You sign in on Instagram's own page and I never see your password. Every reply is approved by a person before it's sent. When are you free for five minutes?";

/** Adding a creator: how it works, how many places are left, and the words to ask with. */
function AddSheet({ open, used, limit, canConnect, onClose }: { open: boolean; used: number; limit: number; canConnect: boolean; onClose: () => void }) {
  const left = Math.max(0, limit - used);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add a creator"
      description={left ? `${left} of ${limit} ${pluralize(limit, "place")} left on your plan` : `All ${limit} ${pluralize(limit, "place")} on your plan are taken`}
      initialFocus="title"
      footer={left > 0 ? (
        <>
          <Button variant="secondary" icon={Copy} onClick={() => void copyText(INVITE, "Message copied.")}>Copy a message for them</Button>
          {canConnect && <Link href="/settings#instagram" className={buttonClasses({ variant: "primary" })}>Connect Instagram</Link>}
        </>
      ) : undefined}
    >
      {left === 0 ? (
        <p className="text-body text-ink-2">Disconnect an account in Settings › Instagram to make room. Its conversations, money and voice stay here.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {[
            ["Be with them, or on a call", "They sign in on this computer. You never need their password."],
            ["They sign in on Instagram's page", canConnect ? "Connect Instagram opens it from Settings." : "The workspace owner opens it from Settings › Instagram."],
            ["They show up here", "Add their prices and voice next, so drafts sound like them."],
          ].map(([title, text], index) => (
            <li key={title} className="flex gap-3">
              <span aria-hidden className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-inset text-label font-semibold text-ink-2")}>{index + 1}</span>
              <span><span className="block text-[15px] font-semibold text-ink">{title}</span><span className="block text-body text-ink-2">{text}</span></span>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
