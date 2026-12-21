"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, Copy, Eye, ListChecks, Lock } from "lucide-react";
import { dayIn, formatMoneyExact, isShortlistLive, SHORTLIST_DAYS, SHORTLIST_MAX, type MoneyContext, type ShortlistDto, type ShortlistRequest } from "@dealdock/core";
import { copyText } from "../../lib/clipboard";
import { askName, dayLong, threadHref } from "../../lib/creators";
import { pluralize } from "../../lib/format";
import { askNote, previewShortlist, privateNote, shortlistAsks, shortlistRows } from "../../lib/shortlist";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useApp, useCan, useFeature, useFlagsReady, useOffers, useSettings, useShortlists } from "../../lib/use-demo";
import { Button, buttonClasses } from "../ui/button";
import { cx } from "../ui/cx";
import { EmptyState, ErrorState, Skeleton } from "../ui/feedback";
import { Select, Switch, TextField } from "../ui/field";
import { Avatar } from "../ui/sender";
import { toast } from "../ui/toast";
import { Panel } from "./parts";
import { ShortlistBody } from "./shortlist-view";
import { useCreatorsDesk } from "./use-creators-desk";

export const shortlistUrl = (token: string): string => `${window.location.origin}/s/${encodeURIComponent(token)}`;

const OTHER = "other";

/**
 * Shortlist for a brand (Roster, flag brandShortlist): pick creators, see the
 * page the brand will see, then put its link in the reply or copy it. Making
 * one sends nothing, and why someone isn't free stays on this screen.
 */
export function ShortlistPage() {
  const router = useRouter();
  const search = useSearchParams();
  const on = useFeature("brandShortlist");
  const pages = useFeature("creatorPages");
  const flagsReady = useFlagsReady();
  const allowed = useCan("view_roster");
  const settings = useSettings();
  const roster = settings.data?.tier === "roster";
  const ready = on && pages && allowed === true && roster;
  const desk = useCreatorsDesk(ready);
  const offers = useOffers();
  const links = useShortlists(ready);
  const { workspaceName } = useApp();
  const { views, ctx } = desk;

  const asks = useMemo(() => (views ? shortlistAsks(views) : []), [views]);
  const [chosen, setChosen] = useState<string | null>(search?.get("thread") ?? null);
  const ask = asks.find((item) => item.ask.threadId === chosen) ?? null;
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [prices, setPrices] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [busy, setBusy] = useState<"reply" | "copy" | null>(null);
  const made = useRef(new Map<string, ShortlistDto>());

  // Picking a conversation fills in what it's for and the creator they wrote to.
  const filled = useRef<string | null>(null);
  useEffect(() => {
    if (!ask || filled.current === ask.ask.threadId) return;
    filled.current = ask.ask.threadId;
    setNote(askNote(ask.ask, ctx.locale));
    setPicked([ask.accountId]);
  }, [ask, ctx.locale]);

  const rows = useMemo(
    () => (views ? shortlistRows({ views, ask, offers: offers.data ?? [], now: ctx.now, timeZone: ctx.timeZone }) : []),
    [views, ask, offers.data, ctx.now, ctx.timeZone],
  );

  if (flagsReady && settings.data && (!on || !pages || !roster)) return <EmptyState as="h1" icon={ListChecks} title="Shortlists aren't available here." description="They're for workspaces that look after several creators." action={<Link href="/" className={buttonClasses({ variant: "primary" })}>Open Today</Link>} className="min-h-[60dvh] justify-center" />;
  if (allowed === false) return <EmptyState as="h1" icon={ListChecks} title="Shortlists are for managers." description="Ask the workspace owner if you need to make one." action={<Link href="/inbox" className={buttonClasses({ variant: "primary" })}>Open the Inbox</Link>} className="min-h-[60dvh] justify-center" />;
  if (desk.failed) return <ErrorState as="h1" thing="your creators" reason={desk.error} onRetry={() => void Promise.all([appStore.loadCreators(), appStore.loadDeals({ status: "all" })])} className="min-h-[60dvh] justify-center" />;
  if (!views) return <div aria-busy="true" aria-label="Loading" className="grid gap-5 px-4 pt-5 md:px-8 lg:grid-cols-2"><Skeleton className="h-[480px] rounded-card" /><Skeleton className="h-[480px] rounded-card" /></div>;

  const today = dayIn(ctx.now, ctx.timeZone);
  const someoneElse = !ask && (chosen === OTHER || asks.length === 0);
  const brandName = (ask ? askName(ask.ask) : someoneElse ? name : "").trim();
  const statsOn = new Set((settings.data?.accounts ?? []).filter((account) => account.rateCardStats).map((account) => account.id));
  const request: ShortlistRequest = {
    brandName,
    note: note.trim() || null,
    creators: rows.filter((row) => picked.includes(row.view.creator.id)).map((row) => ({ igAccountId: row.view.creator.id, freeFrom: row.freeFrom })),
    showPrices: prices,
    showNumbers: numbers,
    threadId: ask?.ask.threadId ?? null,
  };
  const count = request.creators.length;
  const away = views.filter((view) => !view.creator.connected);
  const complete = brandName.length > 0 && count > 0;
  const full = count >= SHORTLIST_MAX;

  const choose = (value: string) => {
    setChosen(value);
    if (value === OTHER) { filled.current = null; setNote(""); }
  };
  const toggle = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((item) => item !== id) : [...now, id]));

  /** One link per set of choices: copying twice, or copying then replying, uses the same one. */
  const link = async (): Promise<ShortlistDto> => {
    const key = JSON.stringify(request);
    const before = made.current.get(key);
    if (before && links.data?.find((item) => item.id === before.id)?.revokedAt === null) return before;
    const row = await appStore.createShortlist(request);
    made.current.set(key, row);
    return row;
  };
  const use = async (how: "copy" | "reply") => {
    setBusy(how);
    try {
      const row = await link();
      if (how === "reply" && ask) {
        router.push(`${threadHref(ask.ask.threadId, ask.accountId)}&shortlist=${encodeURIComponent(row.id)}`);
        return;
      }
      await copyText(shortlistUrl(row.token), "Link copied.");
    } catch (failure) {
      toast(errorMessage(failure, "The link didn't work. Try again."), { tone: "error" });
    }
    setBusy(null);
  };

  return (
    <div className="grid w-full items-start gap-5 px-4 pb-12 pt-4 md:px-8 md:pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(360px,460px)]">
      <div className="flex min-w-0 flex-col gap-5">
        <header>
          <Link href="/roster" className="dd-press dd-hit mb-2 inline-flex items-center gap-1 text-label font-semibold text-ink-2 md:hidden"><ChevronLeft aria-hidden size={16} />Creators</Link>
          <h1 className="text-title text-ink">Shortlist for a brand</h1>
          <p className="mt-1 text-body text-ink-2">One link with the creators you pick, their prices and when they&apos;re free.</p>
        </header>

        <section aria-label="Who it's for" className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-card">
          {asks.length > 0 && (
            <Select label="Who is it for?" value={ask ? ask.ask.threadId : someoneElse ? OTHER : ""} onChange={(event) => choose(event.target.value)}>
              <option value="" disabled>Choose a conversation…</option>
              {asks.map((item) => <option key={item.ask.threadId} value={item.ask.threadId}>{askName(item.ask)} (wrote to @{views.find((view) => view.creator.id === item.accountId)?.creator.handle})</option>)}
              <option value={OTHER}>Someone else…</option>
            </Select>
          )}
          {someoneElse && <TextField label="Brand's name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />}
          <TextField label="What it's for" helper="The brand reads this at the top of the page." placeholder="2 reels and 3 stories in January" value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} />
        </section>

        <Panel id="pick" title="Creators" note={`${count} picked`}>
          {rows.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">No connected creators. Reconnect Instagram in Settings first.</p> : (
            <ul className="mt-2 divide-y divide-hairline">
              {rows.map((row) => {
                const { creator } = row.view;
                const checked = picked.includes(creator.id);
                const known = privateNote(row, today, ctx.locale);
                const offer = row.priced[0];
                return (
                  <li key={creator.id} className="flex items-center gap-x-3 gap-y-1 py-3.5 max-md:flex-wrap">
                    <label className={cx("flex min-w-0 flex-1 cursor-pointer items-center gap-3 max-md:basis-full", !checked && full && "cursor-not-allowed opacity-50")}>
                      <input type="checkbox" className="peer sr-only" checked={checked} disabled={!checked && full} onChange={() => toggle(creator.id)} />
                      <span aria-hidden className={cx("flex h-5 w-5 shrink-0 items-center justify-center rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-info", checked ? "bg-primary text-on-primary" : "border-[1.5px] border-ink-3")}>{checked && <Check size={14} strokeWidth={3} />}</span>
                      <Avatar handle={creator.handle} name={creator.name} size={40} />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold text-ink">@{creator.handle}</span>
                        <span className={cx("block text-caption", known.warn ? "font-semibold text-waiting" : "text-ink-3")}>{known.text}</span>
                        {known.warn && known.page && <span className="block text-caption text-ink-3">Only you see that. The page says &quot;{known.page}&quot;.</span>}
                      </span>
                    </label>
                    <span className="shrink-0 text-right max-md:flex max-md:flex-wrap max-md:items-baseline max-md:gap-x-2 max-md:pl-[84px] max-md:text-left">
                      <span className="block text-[15px] font-semibold text-ink">{offer ? priceText(offer, ctx.money) : "On request"}</span>
                      {offer
                        ? <span className="block text-caption text-ink-3">{row.priced.length > 1 ? `${row.priced.length} offers` : offer.name}</span>
                        : <Link href={`/offers?account=${encodeURIComponent(creator.id)}`} className="dd-hit block text-caption font-semibold text-brand hover:text-brand-strong">Add a price</Link>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {away.length > 0 && <p className="mt-3 text-caption text-ink-3">{away.map((view) => `@${view.creator.handle}`).join(", ")} can join once Instagram is reconnected.</p>}
        </Panel>

        <section aria-label="What shows" className="divide-y divide-hairline rounded-card bg-surface px-5 shadow-card">
          <Switch className="py-4" checked={prices} onChange={setPrices} label={<span className="font-semibold">Show prices</span>} description="Off says the price is on request, for everyone." />
          <Switch className="py-4" checked={numbers} onChange={setNumbers} label={<span className="font-semibold">Show Instagram numbers</span>} description="Only for creators who turned theirs on." />
        </section>

        <div className="flex flex-wrap items-center gap-2.5">
          {ask && <Button variant="primary" disabled={!complete || busy !== null} loading={busy === "reply"} loadingLabel="Adding it…" onClick={() => void use("reply")}>Put the link in the reply</Button>}
          <Button variant={ask ? "secondary" : "primary"} icon={Copy} disabled={!complete || busy !== null} loading={busy === "copy"} loadingLabel="Making it…" onClick={() => void use("copy")}>Copy link</Button>
          <p className="flex items-center gap-1.5 text-caption text-ink-3"><Lock aria-hidden size={14} />{ask ? "You approve the reply before it's sent." : `The link works for ${SHORTLIST_DAYS} days.`}</p>
        </div>

        <Links rows={links.data ?? []} now={ctx.now} locale={ctx.locale} timeZone={ctx.timeZone} />
      </div>

      <section aria-label={`What ${brandName || "the brand"} sees`} className="rounded-card bg-inset p-3 md:p-4 lg:sticky lg:top-20">
        <p className="mb-3 flex items-center gap-2 px-1 text-label font-semibold text-ink-2"><Eye aria-hidden size={16} />What {brandName || "the brand"} sees</p>
        <div className="rounded-2xl bg-canvas p-5 shadow-card">
          {count === 0 ? <p className="py-10 text-center text-[14px] text-ink-2">Pick a creator and the page shows here.</p> : (
            // Read-only here: the links work on the page itself.
            <div inert><ShortlistBody heading="h2" page={previewShortlist({ request: { ...request, brandName: brandName || "your brand" }, rows, statsOn, from: workspaceName ?? "Your workspace", money: ctx.money, timeZone: ctx.timeZone, now: ctx.now })} /></div>
          )}
        </div>
      </section>
    </div>
  );
}

function priceText({ priceMinMinor: low, priceMaxMinor: high }: { priceMinMinor: number | null; priceMaxMinor: number | null }, money: MoneyContext): string {
  if (low === null) return high === null ? "On request" : `Up to ${formatMoneyExact(high, money)}`;
  return high !== null && high !== low ? `${formatMoneyExact(low, money)}–${formatMoneyExact(high, money)}` : formatMoneyExact(low, money);
}

/** Links already made that still work: copy one again, or turn it off. */
function Links({ rows, now, locale, timeZone }: { rows: readonly ShortlistDto[]; now: number; locale: string; timeZone: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const live = rows.filter((row) => isShortlistLive(row, now));
  if (!live.length) return null;
  const off = async (row: ShortlistDto) => {
    setBusy(row.id);
    try {
      await appStore.revokeShortlist(row.id);
      toast(`The link for ${row.brandName} is off.`, { tone: "success" });
    } catch (failure) {
      toast(errorMessage(failure, "That didn't work. Try again."), { tone: "error" });
    }
    setBusy(null);
  };
  return (
    <Panel id="links" title="Links that work" note={String(live.length)}>
      <ul className="mt-2 divide-y divide-hairline">
        {live.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <span className="min-w-[160px] flex-1">
              <span className="block truncate text-[15px] font-semibold text-ink">{row.brandName}</span>
              <span className="block text-caption text-ink-3">{row.creators.length} {pluralize(row.creators.length, "creator")} · works until {dayLong(dayIn(Date.parse(row.expiresAt), timeZone), locale)}</span>
            </span>
            <span className="flex gap-2">
              <Button size="sm" icon={Copy} aria-label={`Copy the link for ${row.brandName}`} onClick={() => void copyText(shortlistUrl(row.token), "Link copied.")}>Copy link</Button>
              <Button size="sm" variant="ghost" aria-label={`Turn off the link for ${row.brandName}`} loading={busy === row.id} loadingLabel="Turning off…" onClick={() => void off(row)}>Turn off</Button>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
