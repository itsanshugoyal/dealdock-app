"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { CreatorKnowledgeSchema, instagramFills, knowledgeSections, withInstagramProfile, type CreatorKnowledge, type KnowledgeResponse, type ProfileField } from "@dealdock/core";
import { CalendarDays, ChevronDown, ChevronRight, Pencil, Plus, Trash2, X } from "lucide-react";
import { ABOUT_SECTIONS, countFrom, listFrom, type AboutSectionId } from "../../lib/about-you";
import { formatDate, pluralize } from "../../lib/format";
import { appStore, useApp, useCan, useFeature, useKnowledge, useMoneyContext } from "../../lib/use-demo";
import { Group, LargeTitle, Tag } from "../../components/kit";
import { StudioTabs } from "../../components/studio-tabs";
import { DealSuggestions, FromInstagram, InstagramProfileCard } from "../../components/instagram-profile";
import { useMinuteClock } from "../../lib/keyboard";
import { DockyMark } from "../../components/docky";
import { Button } from "../../components/ui/button";
import { NeedsInstagram } from "../../components/needs-instagram";
import { ErrorState, Skeleton } from "../../components/ui/feedback";
import { MoneyField, Select, TextArea, TextField, moneyFieldText } from "../../components/ui/field";
import { Menu } from "../../components/ui/menu";
import { MoneyValue } from "../../components/ui/money-value";
import { Avatar } from "../../components/ui/sender";
import { Sheet } from "../../components/ui/sheet";
import { toastAction } from "../../components/ui/toast";
import NotFound from "../not-found";

export default function AboutYouPage() {
  return <Suspense fallback={null}><AboutYou /></Suspense>;
}

type Editing = AboutSectionId | { faq: number | "new" } | null;

/**
 * About you (flag creatorKnowledge): what drafts know about a creator beyond
 * prices and voice. Every answer is optional; drafts use only what is here.
 */
function AboutYou() {
  const enabled = useFeature("creatorKnowledge");
  const router = useRouter();
  const params = useSearchParams();
  const account = params?.get("account") ?? undefined;
  const { settings, state } = useApp();
  const knowledge = useKnowledge(account, enabled);
  const canEdit = useCan("manage_settings") === true;
  const [editing, setEditing] = useState<Editing>(null);
  const now = useMinuteClock() || Date.now();
  const data = knowledge.data;
  // Links like /about-you#faqs (from a draft's "Add it") land once the sections exist.
  const ready = Boolean(data);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (ready && id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [ready]);

  if (state === "idle" || state === "loading") return <div className="mx-auto w-full max-w-[var(--dd-page-w)] px-4 pt-9 md:px-8"><Skeleton className="h-40 rounded-card" /></div>;
  if (!enabled) return <NotFound />;
  if (settings.data && settings.data.accounts.length === 0) {
    return <NeedsInstagram title="About you starts with your Instagram">Connect it first. Then tell Docky your niche, your audience and your usual terms, and his drafts will know them.</NeedsInstagram>;
  }
  if (knowledge.status === "error" && !data) {
    return <ErrorState as="h1" thing="About you" reason={knowledge.error} onRetry={() => void appStore.loadKnowledge(account)} className="min-h-[60dvh] justify-center" />;
  }

  const accounts = settings.data?.accounts ?? [];
  const handle = accounts.find((item) => item.id === data?.igAccountId)?.handle ?? null;
  const switcher = data && accounts.length > 1 ? (
    <Menu
      label="Switch creator"
      align="end"
      items={accounts.map((item) => ({ label: `@${item.handle}`, checked: item.id === data.igAccountId, onSelect: () => router.replace(`/about-you?account=${encodeURIComponent(item.id)}`) }))}
      trigger={(props) => (
        <button {...props} type="button" className="dd-press inline-flex h-10 items-center gap-2 rounded-lg bg-surface pl-1.5 pr-3 text-label font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset">
          <Avatar handle={handle ?? "creator"} size={32} />
          <span className="max-w-[140px] truncate">@{handle ?? "creator"}</span>
          <ChevronDown aria-hidden size={16} className="text-ink-3" />
        </button>
      )}
    />
  ) : null;

  // Profile sync: Instagram's numbers count where the creator left a field empty.
  const shown = data ? withInstagramProfile(data.knowledge, data.instagram ?? null) : null;
  const progress = shown ? knowledgeSections(shown) : null;
  return (
    <div className="mx-auto w-full max-w-[var(--dd-page-w)] pb-12 *:max-w-[920px]">
      <LargeTitle
        nav={<StudioTabs />}
        // Like Your voice: the picker names the creator on a Roster, so the eyebrow names the page.
        eyebrow={accounts.length > 1 ? "What drafts can say" : handle ? `@${handle}` : " "}
        title="About you"
        subtitle="What drafts can say about you. Every answer is optional, and Docky only uses what's here."
        accessory={switcher}
      />
      <div className="flex flex-col gap-6 px-4 md:px-8">
        {!data || !progress ? <AboutSkeleton /> : (
          <>
            <div className="flex items-start gap-3 rounded-card bg-docky-tint px-4 py-3.5">
              <DockyMark mood={progress.filled === 0 ? "curious" : "happy"} size={32} className="shrink-0" />
              <p className="text-[14px] leading-5 text-ink">
                {progress.filled === 0
                  ? "Start with the questions brands ask you most. When a draft can't answer something, it links straight here."
                  : `${progress.filled} of ${progress.total} filled. Drafts use these when a message asks, and never invent the rest.`}
                {" "}Prices live in <Link href={account ? `/offers?account=${encodeURIComponent(account)}` : "/offers"} className="font-semibold text-brand underline-offset-2 hover:underline">Offers</Link>.
              </p>
            </div>
            <InstagramProfileCard data={data} canEdit={canEdit} now={now} />
            <DealSuggestions data={data} canEdit={canEdit} />
            <Sections data={data} canEdit={canEdit} onEdit={setEditing} />
          </>
        )}
      </div>
      {data && canEdit && editing !== null && <EditSheet data={data} editing={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function Sections({ data, canEdit, onEdit }: { data: KnowledgeResponse; canEdit: boolean; onEdit: (editing: Editing) => void }) {
  const fills = new Set(instagramFills(data.knowledge, data.instagram ?? null));
  const { you, audience, defaults, wontDo, busy, faqs } = withInstagramProfile(data.knowledge, data.instagram ?? null);
  const ig = (field: ProfileField, value: ReactNode) => (value !== null && fills.has(field) ? <>{value}<FromInstagram /></> : value);
  const { locale, timezone } = useMoneyContext();
  const count = new Intl.NumberFormat(locale);
  const section = (id: AboutSectionId) => ABOUT_SECTIONS.find((item) => item.id === id)!;
  const edit = (id: AboutSectionId, filled: boolean) => canEdit ? <Button size="sm" variant="ghost" icon={filled ? Pencil : Plus} onClick={() => onEdit(id)}>{filled ? "Edit" : "Add"}</Button> : null;
  const day = (iso: string) => formatDate(`${iso}T12:00:00Z`, locale, timezone, { day: "numeric", month: "short" });
  const barter = defaults.barter === null ? null : defaults.barter ? "Open to barter for products you love" : "Paid collaborations only";

  return (
    <>
      <Group id="you" title={section("you").title} description={section("you").description} action={edit("you", Boolean(you.niche || you.city || you.bio || you.languages.length || you.links.length))}>
        <Facts rows={[
          ["Niche", you.niche],
          ["Based in", you.city],
          ["Creates in", you.languages.join(", ") || null],
          ["In your words", ig("bio", you.bio)],
          ["Media kit and links", ig("links", you.links.length ? <span className="flex flex-col">{you.links.map((link) => <a key={link} href={link} target="_blank" rel="noreferrer" className="truncate text-brand underline-offset-2 hover:underline">{link.replace(/^https:\/\//, "")}</a>)}</span> : null)],
        ]} />
      </Group>

      <Group id="audience" title={section("audience").title} description={section("audience").description} action={edit("audience", Object.values(audience).some((value) => (Array.isArray(value) ? value.length > 0 : value !== null)))}>
        <Facts rows={[
          ["Followers", ig("followers", audience.followers === null ? null : count.format(audience.followers))],
          ["Average views per reel", audience.avgViews === null ? null : count.format(audience.avgViews)],
          ["Top cities", audience.topCities.join(", ") || null],
          ["Age", audience.ageRange],
          ["Gender split", audience.genderSplit],
          ["Engagement rate", ig("engagementPercent", audience.engagementPercent === null ? null : `${audience.engagementPercent}%`)],
        ]} />
      </Group>

      <Group id="terms" title={section("terms").title} description={section("terms").description} action={edit("terms", Object.values(defaults).some((value) => value !== null))}>
        <Facts rows={[
          ["Minimum fee", defaults.minimumFeeMinor === null ? null : <MoneyValue minor={defaults.minimumFeeMinor} mode="exact" kind="neutral" />],
          ["Usage included", defaults.usageIncluded],
          ["Revisions included", defaults.revisionsIncluded === null ? null : String(defaults.revisionsIncluded)],
          ["Advance", defaults.advancePercent === null ? null : `${defaults.advancePercent}% upfront`],
          ["Paid within", defaults.paymentDays === null ? null : `${defaults.paymentDays} ${pluralize(defaults.paymentDays, "day")}`],
          ["Turnaround", defaults.turnaroundDays === null ? null : `${defaults.turnaroundDays} ${pluralize(defaults.turnaroundDays, "day")} from brief to draft`],
          ["Barter", barter],
        ]} />
      </Group>

      <Group id="wont-do" title={section("wont-do").title} description={section("wont-do").description} action={edit("wont-do", wontDo.length > 0)} padded>
        {wontDo.length ? <div className="flex flex-wrap gap-2">{wontDo.map((item) => <Tag key={item}>{item}</Tag>)}</div> : <Empty>Nothing yet. Add categories like alcohol or betting apps.</Empty>}
      </Group>

      <Group id="busy" title={section("busy").title} description={section("busy").description} action={edit("busy", busy.length > 0)}>
        {busy.length ? (
          <ul>
            {busy.map((range, index) => (
              <li key={`${range.from}-${index}`} className={index > 0 ? "border-t border-hairline" : undefined}>
                <div className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-[15px]">
                  <CalendarDays aria-hidden size={16} className="shrink-0 text-ink-3" />
                  <span className="text-ink">{range.from === range.to ? day(range.from) : `${day(range.from)} to ${day(range.to)}`}</span>
                  {range.note && <span className="min-w-0 truncate text-ink-3">{range.note}</span>}
                </div>
              </li>
            ))}
          </ul>
        ) : <div className="px-4 py-3.5"><Empty>No dates blocked.</Empty></div>}
      </Group>

      <Group
        id="faqs"
        title={section("faqs").title}
        description={section("faqs").description}
        action={canEdit && faqs.length < 20 ? <Button size="sm" variant="ghost" icon={Plus} onClick={() => onEdit({ faq: "new" })}>Add</Button> : null}
      >
        {faqs.length ? (
          <ul>
            {faqs.map((faq, index) => (
              <li key={`${faq.question}-${index}`} className={index > 0 ? "border-t border-hairline" : undefined}>
                <FaqRow faq={faq} onEdit={canEdit ? () => onEdit({ faq: index }) : null} />
              </li>
            ))}
          </ul>
        ) : <div className="px-4 py-3.5"><Empty>Add the questions you answer again and again: media kit, turnaround, travel.</Empty></div>}
      </Group>

      <Group title="Brands you've worked with" description="From your paid deals. Drafts may mention them when it helps." padded>
        {data.pastBrands.length ? <div className="flex flex-wrap gap-2">{data.pastBrands.map((name) => <Tag key={name}>{name}</Tag>)}</div> : <Empty>Brands appear here once a deal is marked paid.</Empty>}
      </Group>
    </>
  );
}

function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl>
      {rows.map(([label, value], index) => (
        // A label column and the value beside it, left-aligned, so long answers and their source read as one line.
        <div key={label} className={`grid min-h-12 grid-cols-[minmax(0,1fr)] content-center gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[200px_minmax(0,1fr)] text-[15px]${index > 0 ? " border-t border-hairline" : ""}`}>
          <dt className="text-ink-2">{label}</dt>
          <dd className={`min-w-0 break-words ${value === null ? "text-ink-3" : "text-ink"}`}>{value ?? "Not added"}</dd>
        </div>
      ))}
    </dl>
  );
}

function FaqRow({ faq, onEdit }: { faq: CreatorKnowledge["faqs"][number]; onEdit: (() => void) | null }) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{faq.question}</span>
        <span className="mt-0.5 line-clamp-2 block text-[14px] text-ink-2">{faq.answer}</span>
      </span>
      {onEdit && <ChevronRight aria-hidden size={16} className="mt-1 shrink-0 text-ink-3" />}
    </>
  );
  return onEdit ? (
    <button type="button" onClick={onEdit} className="dd-row-press flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[color-mix(in_oklab,var(--dd-inset)_55%,transparent)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-info">{body}</button>
  ) : <div className="flex items-start gap-3 px-4 py-3">{body}</div>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-[14px] text-ink-3">{children}</p>;
}

function AboutSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-16 rounded-card" />
      {[0, 1, 2].map((key) => <Skeleton key={key} className="h-44 rounded-card" />)}
    </div>
  );
}

/* ── Editing ───────────────────────────────────────────────────────────── */

async function save(data: KnowledgeResponse, next: CreatorKnowledge, success: string): Promise<boolean> {
  const parsed = CreatorKnowledgeSchema.safeParse(next);
  if (!parsed.success) return false;
  const saved = await toastAction(() => appStore.saveKnowledge(data.igAccountId, parsed.data), { success, fallback: "That didn't save. Try again." });
  return Boolean(saved);
}

function EditSheet({ data, editing, onClose }: { data: KnowledgeResponse; editing: Exclude<Editing, null>; onClose: () => void }) {
  if (typeof editing === "object") return <FaqSheet data={data} index={editing.faq} onClose={onClose} />;
  if (editing === "you") return <YouSheet data={data} onClose={onClose} />;
  if (editing === "audience") return <AudienceSheet data={data} onClose={onClose} />;
  if (editing === "terms") return <TermsSheet data={data} onClose={onClose} />;
  if (editing === "wont-do") return <WontDoSheet data={data} onClose={onClose} />;
  return <BusySheet data={data} onClose={onClose} />;
}

/** One section's sheet: a form, the Save button, and the dirty check that guards closing. */
function SectionSheet<F>({ title, description, initial, onSave, onClose, children }: {
  title: string;
  description: string;
  initial: F;
  onSave: (form: F) => Promise<string | null>;
  onClose: () => void;
  children: (form: F, set: (patch: Partial<F>) => void, error: string | null) => ReactNode;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const submit = async () => {
    setBusy(true);
    const problem = await onSave(form);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };
  return (
    <Sheet open onClose={onClose} dirty={dirty} title={title} description={description} footer={<Button variant="primary" loading={busy} disabled={!dirty} onClick={() => void submit()}>Save</Button>}>
      <div className="flex flex-col gap-4 pb-1">{children(form, (patch) => setForm((current) => ({ ...current, ...patch })), error)}</div>
    </Sheet>
  );
}

const text = (value: string) => value.trim() || null;

function YouSheet({ data, onClose }: { data: KnowledgeResponse; onClose: () => void }) {
  const you = data.knowledge.you;
  return (
    <SectionSheet
      title="You"
      description="What you make and where you are."
      initial={{ niche: you.niche ?? "", city: you.city ?? "", languages: you.languages.join(", "), bio: you.bio ?? "", links: you.links.join("\n") }}
      onClose={onClose}
      onSave={async (form) => {
        const links = listFrom(form.links, 5);
        if (links.some((link) => !/^https:\/\/\S+$/i.test(link))) return "Links must start with https://";
        const ok = await save(data, { ...data.knowledge, you: { niche: text(form.niche), city: text(form.city), languages: listFrom(form.languages, 6), bio: text(form.bio), links } }, "Saved.");
        return ok ? null : "Check the answers and try again.";
      }}
    >
      {(form, set, error) => (
        <>
          <TextField label="Niche" placeholder="Fitness for desk workers" maxLength={80} value={form.niche} onChange={(event) => set({ niche: event.target.value })} />
          <TextField label="City" maxLength={60} value={form.city} onChange={(event) => set({ city: event.target.value })} />
          <TextField label="Languages you create in" helper="Separate with commas." value={form.languages} onChange={(event) => set({ languages: event.target.value })} />
          <TextArea label="A line about you" helper="How you'd introduce yourself to a brand." rows={2} maxLength={200} value={form.bio} onChange={(event) => set({ bio: event.target.value })} />
          <TextArea label="Media kit and links" helper="One per line, starting with https://" rows={2} value={form.links} error={error} onChange={(event) => set({ links: event.target.value })} />
        </>
      )}
    </SectionSheet>
  );
}

function AudienceSheet({ data, onClose }: { data: KnowledgeResponse; onClose: () => void }) {
  const audience = data.knowledge.audience;
  const typed = (value: number | null) => (value === null ? "" : String(value));
  return (
    <SectionSheet
      title="Your audience"
      description="From your Instagram insights. Brands ask for these first."
      initial={{ followers: typed(audience.followers), avgViews: typed(audience.avgViews), topCities: audience.topCities.join(", "), ageRange: audience.ageRange ?? "", genderSplit: audience.genderSplit ?? "", engagement: typed(audience.engagementPercent) }}
      onClose={onClose}
      onSave={async (form) => {
        const followers = countFrom(form.followers);
        const avgViews = countFrom(form.avgViews);
        const engagement = form.engagement.trim() ? Number(form.engagement.replace("%", "")) : null;
        if ((form.followers.trim() && followers === null) || (form.avgViews.trim() && avgViews === null)) return "Use a whole number, like 184000 or 18.4k.";
        if (engagement !== null && !(engagement >= 0 && engagement <= 100)) return "Engagement is a percentage between 0 and 100.";
        const ok = await save(data, { ...data.knowledge, audience: { followers, avgViews, topCities: listFrom(form.topCities, 5), ageRange: text(form.ageRange), genderSplit: text(form.genderSplit), engagementPercent: engagement === null ? null : Math.round(engagement * 10) / 10 } }, "Saved.");
        return ok ? null : "Check the answers and try again.";
      }}
    >
      {(form, set, error) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Followers" inputMode="numeric" placeholder="184000" value={form.followers} error={error} onChange={(event) => set({ followers: event.target.value })} />
            <TextField label="Average views per reel" inputMode="numeric" placeholder="42k" value={form.avgViews} onChange={(event) => set({ avgViews: event.target.value })} />
          </div>
          <TextField label="Top cities" helper="Separate with commas." value={form.topCities} onChange={(event) => set({ topCities: event.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Age" placeholder="18 to 34" maxLength={40} value={form.ageRange} onChange={(event) => set({ ageRange: event.target.value })} />
            <TextField label="Engagement rate (%)" inputMode="decimal" placeholder="4.2" value={form.engagement} onChange={(event) => set({ engagement: event.target.value })} />
          </div>
          <TextField label="Gender split" placeholder="62% women" maxLength={60} value={form.genderSplit} onChange={(event) => set({ genderSplit: event.target.value })} />
        </>
      )}
    </SectionSheet>
  );
}

function TermsSheet({ data, onClose }: { data: KnowledgeResponse; onClose: () => void }) {
  const defaults = data.knowledge.defaults;
  const typed = (value: number | null) => (value === null ? "" : String(value));
  return (
    <SectionSheet
      title="Your usual terms"
      description="What drafts can promise before you've discussed it. Prices stay in Offers."
      initial={{ minimum: moneyFieldText(defaults.minimumFeeMinor), minimumMinor: defaults.minimumFeeMinor, usage: defaults.usageIncluded ?? "", revisions: typed(defaults.revisionsIncluded), advance: typed(defaults.advancePercent), paymentDays: typed(defaults.paymentDays), turnaround: typed(defaults.turnaroundDays), barter: defaults.barter === null ? "" : defaults.barter ? "yes" : "no" }}
      onClose={onClose}
      onSave={async (form) => {
        const whole = (value: string, max: number) => (value.trim() === "" ? null : /^\d+$/.test(value.trim()) && Number(value) <= max ? Number(value) : NaN);
        const revisions = whole(form.revisions, 20), advance = whole(form.advance, 100), paymentDays = whole(form.paymentDays, 365), turnaround = whole(form.turnaround, 365);
        if ([revisions, advance, paymentDays, turnaround].some((value) => Number.isNaN(value))) return "Use whole numbers: revisions up to 20, advance up to 100%, days up to 365.";
        if (form.minimum.trim() && form.minimumMinor === null) return "Enter the minimum fee as an amount.";
        const ok = await save(data, { ...data.knowledge, defaults: { minimumFeeMinor: form.minimum.trim() ? form.minimumMinor : null, usageIncluded: text(form.usage), revisionsIncluded: revisions, advancePercent: advance, paymentDays, turnaroundDays: turnaround, barter: form.barter === "" ? null : form.barter === "yes" } }, "Saved.");
        return ok ? null : "Check the answers and try again.";
      }}
    >
      {(form, set, error) => (
        <>
          <MoneyField label="Minimum fee" optional value={form.minimum} error={error} helper="Drafts never agree to less for a paid collaboration." onChange={(value, minor) => set({ minimum: value, minimumMinor: minor })} />
          <TextField label="Usage included" placeholder="30 days organic, no paid ads" maxLength={120} value={form.usage} onChange={(event) => set({ usage: event.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Revisions included" inputMode="numeric" value={form.revisions} onChange={(event) => set({ revisions: event.target.value })} />
            <TextField label="Advance (%)" inputMode="numeric" placeholder="50" value={form.advance} onChange={(event) => set({ advance: event.target.value })} />
            <TextField label="Paid within (days)" inputMode="numeric" placeholder="30" value={form.paymentDays} onChange={(event) => set({ paymentDays: event.target.value })} />
            <TextField label="Turnaround (days)" inputMode="numeric" helper="Brief to first draft." value={form.turnaround} onChange={(event) => set({ turnaround: event.target.value })} />
          </div>
          <Select label="Barter" value={form.barter} onChange={(event) => set({ barter: event.target.value })}>
            <option value="">Not set</option>
            <option value="no">Paid collaborations only</option>
            <option value="yes">Open to barter for products I love</option>
          </Select>
        </>
      )}
    </SectionSheet>
  );
}

function WontDoSheet({ data, onClose }: { data: KnowledgeResponse; onClose: () => void }) {
  return (
    <SectionSheet
      title="What you won't promote"
      description="Categories or brands. Docky flags a brand that mentions one."
      initial={{ items: data.knowledge.wontDo.join(", ") }}
      onClose={onClose}
      onSave={async (form) => {
        const items = listFrom(form.items, 20);
        if (items.some((item) => item.length > 60)) return "Keep each one under 60 characters.";
        const ok = await save(data, { ...data.knowledge, wontDo: items }, "Saved.");
        return ok ? null : "Check the answers and try again.";
      }}
    >
      {(form, set, error) => <TextArea label="You don't promote" helper="Separate with commas: alcohol, betting apps, crypto." rows={3} value={form.items} error={error} onChange={(event) => set({ items: event.target.value })} />}
    </SectionSheet>
  );
}

function BusySheet({ data, onClose }: { data: KnowledgeResponse; onClose: () => void }) {
  type Row = { from: string; to: string; note: string };
  const blank: Row = { from: "", to: "", note: "" };
  const saved = data.knowledge.busy.map((range) => ({ from: range.from, to: range.to, note: range.note ?? "" }));
  return (
    <SectionSheet<{ rows: Row[] }>
      title="Busy dates"
      description="Drafts won't offer these days for shoots or posts."
      initial={{ rows: saved.length ? saved : [blank] }}
      onClose={onClose}
      onSave={async (form) => {
        const rows = form.rows.filter((row) => row.from || row.to || row.note.trim());
        if (rows.some((row) => !row.from || (row.to && row.to < row.from))) return "Each range needs a start, and its end can't be before it.";
        const busy = rows.map((row) => ({ from: row.from, to: row.to || row.from, note: text(row.note.slice(0, 60)) })).sort((a, b) => a.from.localeCompare(b.from));
        const ok = await save(data, { ...data.knowledge, busy }, "Saved.");
        return ok ? null : "Check the dates and try again.";
      }}
    >
      {(form, set, error) => (
        <>
          {form.rows.map((row, index) => {
            const update = (patch: Partial<Row>) => set({ rows: form.rows.map((item, at) => (at === index ? { ...item, ...patch } : item)) });
            return (
              <fieldset key={index} className="flex flex-col gap-2 rounded-2xl bg-inset p-3">
                <legend className="sr-only">Busy range {index + 1}</legend>
                <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                  <TextField label="From" type="date" value={row.from} onChange={(event) => update({ from: event.target.value })} />
                  <TextField label="To" type="date" value={row.to} onChange={(event) => update({ to: event.target.value })} />
                  <Button variant="ghost" icon={X} aria-label={`Remove range ${index + 1}`} onClick={() => set({ rows: form.rows.filter((_, at) => at !== index) })} />
                </div>
                <TextField label="Note" hideLabel placeholder="Goa shoot" maxLength={60} value={row.note} onChange={(event) => update({ note: event.target.value })} />
              </fieldset>
            );
          })}
          {error && <p role="alert" className="text-caption font-semibold text-danger">{error}</p>}
          {form.rows.length < 10 && <Button variant="secondary" icon={Plus} onClick={() => set({ rows: [...form.rows, blank] })}>Add dates</Button>}
        </>
      )}
    </SectionSheet>
  );
}

function FaqSheet({ data, index, onClose }: { data: KnowledgeResponse; index: number | "new"; onClose: () => void }) {
  const faqs = data.knowledge.faqs;
  const current = index === "new" ? null : faqs[index] ?? null;
  const [removing, setRemoving] = useState(false);
  const remove = async () => {
    if (index === "new") return;
    setRemoving(true);
    const ok = await save(data, { ...data.knowledge, faqs: faqs.filter((_, at) => at !== index) }, "Question removed.");
    setRemoving(false);
    if (ok) onClose();
  };
  return (
    <SectionSheet
      title={current ? "Edit question" : "Add a question"}
      description="Write the answer the way you'd say it. Drafts reuse it in your voice."
      initial={{ question: current?.question ?? "", answer: current?.answer ?? "" }}
      onClose={onClose}
      onSave={async (form) => {
        const question = form.question.trim(), answer = form.answer.trim();
        if (!question || !answer) return "Add both the question and your answer.";
        const next = index === "new" ? [...faqs, { question, answer }] : faqs.map((faq, at) => (at === index ? { question, answer } : faq));
        const ok = await save(data, { ...data.knowledge, faqs: next }, current ? "Saved." : "Question added.");
        return ok ? null : "Check the answers and try again.";
      }}
    >
      {(form, set, error) => (
        <>
          <TextField label="Question" placeholder="Can you share your media kit?" maxLength={160} value={form.question} onChange={(event) => set({ question: event.target.value })} />
          <TextArea label="Your answer" rows={4} maxLength={600} value={form.answer} error={error} onChange={(event) => set({ answer: event.target.value })} />
          {current && <div><Button variant="danger-ghost" icon={Trash2} loading={removing} onClick={() => void remove()}>Remove question</Button></div>}
        </>
      )}
    </SectionSheet>
  );
}
