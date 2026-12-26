"use client";

import { useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  AudioLines, Banknote, BookUser, CircleHelp, Command as CommandIcon, Download, HandCoins, Hourglass, Inbox, Keyboard, Monitor, Moon, Pause,
  Handshake, Link2, RefreshCw, Search, Settings, Sparkles, Sun, Tag, Target, UserPlus, Users, type LucideIcon,
} from "lucide-react";
import { dispatchCommand } from "../lib/commands";
import { DOCKY_HREF, type CreatorsPlace } from "../lib/frame";
import { paletteFilter } from "../lib/palette-filter";
import { accountBigOneThreshold, atHandle, byValueDesc, isBigOne, needsYou, toCheck } from "../lib/format";
import { visibleSettingsSections, type SettingsSectionId } from "../lib/settings-sections";
import { setUiPref, useUiPrefs } from "../lib/ui-prefs";
import { IS_DEMO_MODE, appStore, useApp, useFeatures, useSettings, type DemoThread } from "../lib/use-demo";
import { useCreatorsPlace } from "../lib/use-creators-place";
import { Kbd } from "./ui/kbd";
import { LabelChip } from "./ui/label-chip";
import { MoneyValue } from "./ui/money-value";
import { toastAction } from "./ui/toast";

const GROUP = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-caption [&_[cmdk-group-heading]]:text-ink-3";
const ITEM = "flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-body text-ink data-[selected=true]:bg-inset data-[disabled=true]:opacity-45 [@media(pointer:coarse)]:min-h-11";

function Item({ icon: Icon, value, keywords, kbd, onSelect, children }: { icon?: LucideIcon; value: string; keywords?: string[]; kbd?: string; onSelect: () => void; children: ReactNode }) {
  return (
    <Command.Item value={value} keywords={keywords} onSelect={onSelect} className={ITEM}>
      {Icon && <Icon size={16} className="shrink-0 text-ink-2" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {kbd && <Kbd keys={kbd} />}
    </Command.Item>
  );
}

/** Creators as this person has them: the list and each creator's page, Your page, or the old All creators. */
function CreatorsItems({ place, roster, pages, shortlist, accounts, go }: { place: CreatorsPlace; roster: boolean; pages: boolean; shortlist: boolean; accounts: ReadonlyArray<{ id: string; handle: string }>; go: (href: string) => void }) {
  if (!pages) return roster ? <Item icon={Users} value="All creators roster" onSelect={() => go("/roster")}>All creators</Item> : null;
  if (place === "yours") return <Item icon={Users} value="Your page" keywords={["profile", "brands", "rate card"]} onSelect={() => go("/roster")}>Your page</Item>;
  if (place !== "list") return null;
  return (
    <>
      <Item icon={Users} value="Creators roster" keywords={["all creators", "who's free"]} onSelect={() => go("/roster")}>Creators</Item>
      {accounts.map((account) => <Item key={account.id} icon={Users} value={`Creators ${account.handle}`} onSelect={() => go(`/roster/${encodeURIComponent(account.id)}`)}>Creators › <bdi>@{account.handle}</bdi></Item>)}
      {shortlist && <Item icon={Users} value="Shortlist for a brand" onSelect={() => go("/shortlist")}>Shortlist for a brand</Item>}
    </>
  );
}

/** Other words people search for a settings section by. */
const SECTION_KEYWORDS: Partial<Record<SettingsSectionId, string[]>> = {
  instagram: ["accounts", "connect"],
  email: ["gmail", "email", "inbox", "connect"],
  "comment-leads": ["comments", "keywords", "private reply"],
  business: ["prices", "rates", "profile", "what you sell"],
  billing: ["billing", "invoice", "invoices", "gst", "gstin", "upi", "bank", "pan", "vat", "tax"],
  team: ["seats", "invite"],
  plan: ["billing", "subscription"],
  appearance: ["theme", "undo"],
  previews: ["demo", "try", "beta", "preview"],
  data: ["export", "delete account"],
};

/** Palette body (lazy-loaded with cmdk). Conversations search the loaded inbox and review rows. */
export default function PaletteContent({ onClose, initialSearch = "" }: { onClose: () => void; initialSearch?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { threads, money, offers, emailAccounts, commentLeads } = useApp();
  // Read what's already loaded (no fetch from the palette): a section the API says isn't set up renders nothing.
  const sectionAvailability = { email: emailAccounts.data?.available, commentLeads: commentLeads.data?.available };
  const settings = useSettings();
  const features = useFeatures();
  const prefs = useUiPrefs();
  const [search, setSearch] = useState(initialSearch);
  const threadId = pathname.startsWith("/thread/") ? decodeURIComponent(pathname.split("/")[2] ?? "") : null;
  const current = threadId ? threads.find((thread) => thread.id === threadId) ?? null : null;
  const roster = settings.data?.tier === "roster";
  // Nobody to record a deal for until Instagram is connected.
  const noCreator = settings.data?.accounts.length === 0;
  const creatorsAs = useCreatorsPlace();

  const go = (href: string) => {
    onClose();
    const [path, hash] = href.split("#");
    // On the same page a router push fires no hashchange, which Settings listens for to switch groups.
    if (hash && path === window.location.pathname) window.location.hash = hash;
    else router.push(href);
  };
  const run = (action: () => void) => { onClose(); action(); };

  // The inbox's "Big ones" rule; offers count once they are loaded, the palette never fetches them.
  const nextBigOne = useMemo(() => {
    const bigOne = (thread: DemoThread) => isBigOne(thread, accountBigOneThreshold(money.currency, offers.data, thread.igAccountId));
    return threads.filter((thread) => needsYou(thread) && bigOne(thread) && thread.id !== threadId).sort(byValueDesc)[0] ?? null;
  }, [threads, money.currency, offers.data, threadId]);
  const reviewCount = threads.filter(toCheck).length;

  return (
    <Command label="Search or jump to" loop filter={paletteFilter} className="flex max-h-[inherit] min-h-0 flex-1 flex-col">
      <div className="flex h-[52px] shrink-0 items-center gap-3 border-b border-hairline px-4">
        <Search aria-hidden size={20} className="shrink-0 text-ink-2" />
        <Command.Input
          autoFocus
          value={search}
          onValueChange={setSearch}
          aria-label="Search or jump to"
          placeholder="Search conversations, actions, settings"
          className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
        />
        <button type="button" onClick={onClose} className="text-label text-ink-2 hover:text-ink md:hidden">Close</button>
      </div>
      <Command.List className={`min-h-0 flex-1 overflow-y-auto p-2 md:max-h-[60vh] ${GROUP}`}>
        <Command.Empty className="px-3 py-8 text-center text-body text-ink-2">No matches for “{search}”.</Command.Empty>

        {/* Searching: places first (cmdk doesn't reorder groups reliably), then people, then actions. */}
        {search.trim() ? (
          <>
            <Command.Group heading="Go to">
              <Item icon={Sun} value="Today" kbd="g t" onSelect={() => go("/")}>Today</Item>
              <Item icon={Inbox} value="Inbox" kbd="g i" onSelect={() => go("/inbox")}>Inbox</Item>
              {features.dealsWorkspace && <Item icon={Handshake} value="Deals deliverables brief" onSelect={() => go("/deals")}>Deals</Item>}
              <Item icon={Banknote} value="Revenue ledger" kbd="g r" onSelect={() => go("/ledger")}>Revenue</Item>
              <Item icon={AudioLines} value="Your voice" kbd="g v" onSelect={() => go("/voice")}>Your voice</Item>
              <Item icon={Tag} value="Offers" kbd="g o" onSelect={() => go("/offers")}>Offers</Item>
              {features.creatorKnowledge && <Item icon={BookUser} value="About you audience terms FAQs" onSelect={() => go("/about-you")}>About you</Item>}
              {features.dockyPage && <Item icon={Sparkles} value="Docky finds" keywords={["finds", "teach", "drafted", "watching"]} kbd="g d" onSelect={() => go(DOCKY_HREF)}>Docky</Item>}
              <Item icon={Settings} value="Settings" kbd="g s" onSelect={() => go("/settings")}>Settings</Item>
              <Item icon={CommandIcon} value="Activity audit" onSelect={() => go("/activity")}>Activity</Item>
              <CreatorsItems place={creatorsAs} roster={roster} pages={features.creatorPages} shortlist={features.brandShortlist} accounts={settings.data?.accounts ?? []} go={go} />
              {visibleSettingsSections(features, sectionAvailability, IS_DEMO_MODE).map((section) => (
                <Item key={section.id} icon={Settings} value={`Settings ${section.label}`} keywords={SECTION_KEYWORDS[section.id]} onSelect={() => go(`/settings#${section.id}`)}>Settings › {section.label}</Item>
              ))}
            </Command.Group>
            <Command.Group heading="Conversations">
              {threads.map((thread) => (
                <Command.Item
                  key={`${thread.routedTo}-${thread.id}`}
                  value={`conversation ${thread.id} ${atHandle(thread.handle)}`}
                  keywords={[thread.participant.name ?? "", thread.preview, thread.subject ?? ""]}
                  onSelect={() => go(thread.routedTo === "review_queue" ? "/review" : `/thread/${encodeURIComponent(thread.id)}`)}
                  className={ITEM}
                >
                  <span className="min-w-0 flex-1 truncate"><bdi>{atHandle(thread.handle)}</bdi>{thread.participant.name && <span className="ml-2 text-ink-3">{thread.participant.name}</span>}</span>
                  {thread.topLabel && <LabelChip label={thread.topLabel} />}
                  {thread.estValueMaxMinor !== null && <MoneyValue minor={thread.estValueMinMinor ?? thread.estValueMaxMinor} maxMinor={thread.estValueMaxMinor} mode="range" source={thread.estValueSource} kind="estimate" size="row" />}
                </Command.Item>
              ))}
            </Command.Group>
            <Command.Group heading="Actions">
              {nextBigOne && <Item icon={HandCoins} value="Go to the next big one" onSelect={() => go(`/thread/${encodeURIComponent(nextBigOne.id)}`)}>Go to the next big one · <bdi>@{nextBigOne.handle}</bdi></Item>}
              {reviewCount > 0 && <Item icon={CircleHelp} value="Check review sort" onSelect={() => go("/review")}>Check, {reviewCount} to sort</Item>}
              {threadId && (
                <>
                  <Item icon={Handshake} value="Record a deal" kbd="c" onSelect={() => run(() => dispatchCommand("record-sale", threadId))}>Record a deal…</Item>
                  {current?.state === "waiting"
                    ? <Item icon={Hourglass} value="Back to open" kbd="w" onSelect={() => run(() => dispatchCommand("toggle-waiting", threadId))}>Back to open</Item>
                    : current?.state !== "closed" && <Item icon={Hourglass} value="Move to waiting" kbd="w" onSelect={() => run(() => dispatchCommand("toggle-waiting", threadId))}>Move to waiting</Item>}
                  <Item icon={RefreshCw} value="Regenerate draft" kbd="r" onSelect={() => run(() => dispatchCommand("regenerate-draft", threadId))}>Regenerate draft</Item>
                </>
              )}
              <Item icon={Download} value="Export all revenue CSV" onSelect={() => run(() => void toastAction(() => appStore.download("/ledger/export.csv", "dealdock-revenue.csv"), { fallback: "Couldn't export your revenue." }))}>Export all revenue (CSV)</Item>
              {/* Away from a conversation: Today and Revenue open their own Record a deal sheet; elsewhere Revenue opens with it. */}
              {!threadId && !noCreator && <Item icon={Handshake} value="Record a deal" keywords={["sale", "deal", "add"]} onSelect={() => (pathname === "/" || pathname.startsWith("/ledger") ? run(() => dispatchCommand("record-sale")) : go("/ledger?record=1"))}>Record a deal…</Item>}
              <Item icon={Target} value="Set monthly goal" onSelect={() => go("/settings#goal")}>Set monthly goal…</Item>
              <Item icon={Link2} value="Share your rate card" keywords={["share rate card", "rates", "link"]} onSelect={() => go("/offers#rate-card")}>Share your rate card…</Item>
              <Item icon={Tag} value="Add an offer" onSelect={() => go("/offers#new")}>Add an offer…</Item>
              {roster && <Item icon={UserPlus} value="Add a creator" keywords={["account", "connect", "instagram", "roster"]} onSelect={() => go("/settings#instagram")}>Add a creator…</Item>}
              {/* Learning is per creator, so it is paused or resumed where the creator is explicit. */}
              <Item icon={Pause} value="Pause or resume learning" keywords={["voice", "learning", "pause", "resume"]} onSelect={() => go("/voice#learning")}>Pause or resume learning…</Item>
              <Item icon={Keyboard} value="Keyboard shortcuts" kbd="?" onSelect={() => run(() => dispatchCommand("open-shortcuts"))}>Keyboard shortcuts</Item>
            </Command.Group>
          </>
        ) : (
          <>
            <Command.Group heading="Actions">
              {nextBigOne && <Item icon={HandCoins} value="Go to the next big one" onSelect={() => go(`/thread/${encodeURIComponent(nextBigOne.id)}`)}>Go to the next big one · <bdi>@{nextBigOne.handle}</bdi></Item>}
              {reviewCount > 0 && <Item icon={CircleHelp} value="Check review sort" onSelect={() => go("/review")}>Check, {reviewCount} to sort</Item>}
              {threadId && (
                <>
                  <Item icon={Handshake} value="Record a deal" kbd="c" onSelect={() => run(() => dispatchCommand("record-sale", threadId))}>Record a deal…</Item>
                  {current?.state === "waiting"
                    ? <Item icon={Hourglass} value="Back to open" kbd="w" onSelect={() => run(() => dispatchCommand("toggle-waiting", threadId))}>Back to open</Item>
                    : current?.state !== "closed" && <Item icon={Hourglass} value="Move to waiting" kbd="w" onSelect={() => run(() => dispatchCommand("toggle-waiting", threadId))}>Move to waiting</Item>}
                  <Item icon={RefreshCw} value="Regenerate draft" kbd="r" onSelect={() => run(() => dispatchCommand("regenerate-draft", threadId))}>Regenerate draft</Item>
                </>
              )}
              <Item icon={Download} value="Export all revenue CSV" onSelect={() => run(() => void toastAction(() => appStore.download("/ledger/export.csv", "dealdock-revenue.csv"), { fallback: "Couldn't export your revenue." }))}>Export all revenue (CSV)</Item>
              {/* Away from a conversation: Today and Revenue open their own Record a deal sheet; elsewhere Revenue opens with it. */}
              {!threadId && !noCreator && <Item icon={Handshake} value="Record a deal" keywords={["sale", "deal", "add"]} onSelect={() => (pathname === "/" || pathname.startsWith("/ledger") ? run(() => dispatchCommand("record-sale")) : go("/ledger?record=1"))}>Record a deal…</Item>}
              <Item icon={Target} value="Set monthly goal" onSelect={() => go("/settings#goal")}>Set monthly goal…</Item>
              <Item icon={Link2} value="Share your rate card" keywords={["share rate card", "rates", "link"]} onSelect={() => go("/offers#rate-card")}>Share your rate card…</Item>
              <Item icon={Tag} value="Add an offer" onSelect={() => go("/offers#new")}>Add an offer…</Item>
              {roster && <Item icon={UserPlus} value="Add a creator" keywords={["account", "connect", "instagram", "roster"]} onSelect={() => go("/settings#instagram")}>Add a creator…</Item>}
              {/* Learning is per creator, so it is paused or resumed where the creator is explicit. */}
              <Item icon={Pause} value="Pause or resume learning" keywords={["voice", "learning", "pause", "resume"]} onSelect={() => go("/voice#learning")}>Pause or resume learning…</Item>
              <Item icon={Keyboard} value="Keyboard shortcuts" kbd="?" onSelect={() => run(() => dispatchCommand("open-shortcuts"))}>Keyboard shortcuts</Item>
            </Command.Group>
            <Command.Group heading="Go to">
              <Item icon={Sun} value="Today" kbd="g t" onSelect={() => go("/")}>Today</Item>
              <Item icon={Inbox} value="Inbox" kbd="g i" onSelect={() => go("/inbox")}>Inbox</Item>
              {features.dealsWorkspace && <Item icon={Handshake} value="Deals deliverables brief" onSelect={() => go("/deals")}>Deals</Item>}
              <Item icon={Banknote} value="Revenue ledger" kbd="g r" onSelect={() => go("/ledger")}>Revenue</Item>
              <Item icon={AudioLines} value="Your voice" kbd="g v" onSelect={() => go("/voice")}>Your voice</Item>
              <Item icon={Tag} value="Offers" kbd="g o" onSelect={() => go("/offers")}>Offers</Item>
              {features.creatorKnowledge && <Item icon={BookUser} value="About you audience terms FAQs" onSelect={() => go("/about-you")}>About you</Item>}
              {features.dockyPage && <Item icon={Sparkles} value="Docky finds" keywords={["finds", "teach", "drafted", "watching"]} kbd="g d" onSelect={() => go(DOCKY_HREF)}>Docky</Item>}
              <Item icon={Settings} value="Settings" kbd="g s" onSelect={() => go("/settings")}>Settings</Item>
              <Item icon={CommandIcon} value="Activity audit" onSelect={() => go("/activity")}>Activity</Item>
              <CreatorsItems place={creatorsAs} roster={roster} pages={features.creatorPages} shortlist={features.brandShortlist} accounts={settings.data?.accounts ?? []} go={go} />
              {visibleSettingsSections(features, sectionAvailability, IS_DEMO_MODE).map((section) => (
                <Item key={section.id} icon={Settings} value={`Settings ${section.label}`} keywords={SECTION_KEYWORDS[section.id]} onSelect={() => go(`/settings#${section.id}`)}>Settings › {section.label}</Item>
              ))}
            </Command.Group>
          </>
        )}

        <Command.Group heading="Theme">
          <Item icon={Sun} value="Light theme" onSelect={() => run(() => setUiPref("theme", "light"))}>Light theme{prefs.theme === "light" ? " · on" : ""}</Item>
          <Item icon={Moon} value="Dark theme" onSelect={() => run(() => setUiPref("theme", "dark"))}>Dark theme{prefs.theme === "dark" ? " · on" : ""}</Item>
          <Item icon={Monitor} value="Match system theme" onSelect={() => run(() => setUiPref("theme", "system"))}>Match system theme{prefs.theme === "system" ? " · on" : ""}</Item>
        </Command.Group>
      </Command.List>
    </Command>
  );
}
