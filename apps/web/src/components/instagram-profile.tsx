"use client";

import { useState } from "react";
import { CalendarPlus, Camera, Check, RefreshCw } from "lucide-react";
import {
  CreatorKnowledgeSchema, type CreatorKnowledge, type KnowledgeResponse, type KnowledgeSuggestion, type PublicRateCardStats,
} from "@dealdock/core";
import { agoText, compactCount, formatDate, pluralize } from "../lib/format";
import { appStore, useMoneyContext } from "../lib/use-demo";
import { Group } from "./kit";
import { Button } from "./ui/button";
import { Avatar } from "./ui/sender";
import { toastAction } from "./ui/toast";

/**
 * Instagram profile sync (flag instagramProfileSync): About you's Instagram
 * card and its suggestions from past deals, and the media kit numbers on the
 * public rate card. The creator's own answers always win over these.
 */

const percent = (value: number) => `${value.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;

/** About you: what Instagram says, with a refresh; or the one tap that reads it the first time. */
export function InstagramProfileCard({ data, canEdit, now }: { data: KnowledgeResponse; canEdit: boolean; now: number }) {
  const { locale, timezone } = useMoneyContext();
  const [busy, setBusy] = useState(false);
  if (data.instagram === undefined) return null;
  const profile = data.instagram;
  const refresh = async () => {
    setBusy(true);
    await toastAction(() => appStore.refreshInstagramProfile(data.igAccountId), { success: profile ? "Updated from Instagram." : "Read from Instagram.", fallback: "Instagram didn't answer. Try again in a minute." });
    setBusy(false);
  };
  if (!profile) {
    return (
      <section id="instagram" aria-labelledby="instagram-title" className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 shadow-card sm:flex-row sm:items-center md:p-5">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#F58529,#DD2A7B_50%,#8134AF)] text-white"><Camera size={20} /></span>
        <div className="min-w-0 flex-1">
          <h2 id="instagram-title" className="text-heading text-ink">Fill this in from Instagram</h2>
          <p className="mt-0.5 text-caption text-ink-2">Followers, engagement, your bio and website come from your profile, so you don&apos;t type them. Nothing is posted.</p>
        </div>
        {canEdit && <Button size="sm" variant="primary" icon={RefreshCw} loading={busy} loadingLabel="Reading…" onClick={() => void refresh()}>Read my profile</Button>}
      </section>
    );
  }
  const stats: Array<[string, string | null]> = [
    ["Followers", profile.followers === null ? null : compactCount(profile.followers, locale)],
    ["Engagement", profile.engagementPercent === null ? null : percent(profile.engagementPercent)],
    ["Average likes", profile.avgLikes === null ? null : compactCount(profile.avgLikes, locale)],
    ["Posts a week", profile.postsPerWeek === null ? null : profile.postsPerWeek.toLocaleString("en-IN", { maximumFractionDigits: 1 })],
  ];
  return (
    <Group
      id="instagram"
      title="From Instagram"
      description={<>Updated {agoText(Date.parse(profile.fetchedAt), now, locale, timezone)}{profile.sampleSize > 0 ? ` · averaged over your last ${profile.sampleSize} ${pluralize(profile.sampleSize, "post")}` : ""}. What you type below always wins.</>}
      action={canEdit ? <Button size="sm" variant="ghost" icon={RefreshCw} loading={busy} loadingLabel="Updating…" onClick={() => void refresh()}>Refresh</Button> : null}
      padded
    >
      <div className="flex items-center gap-3">
        <Avatar handle={profile.username} name={profile.name ?? undefined} src={profile.pictureUrl ?? undefined} size={44} channel="instagram" />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-ink">@{profile.username}</p>
          {profile.mediaCount !== null && <p className="text-caption text-ink-3">{compactCount(profile.mediaCount, locale)} {pluralize(profile.mediaCount, "post")}</p>}
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-inset px-3 py-2.5">
            <dt className="text-caption text-ink-3">{label}</dt>
            <dd className="mt-0.5 text-[20px] font-semibold leading-6 tracking-[-0.02em] text-ink">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </Group>
  );
}

/** "Instagram" beside an About you answer the profile filled. */
export function FromInstagram() {
  return <span className="ml-1.5 inline-flex items-center rounded-full bg-inset px-1.5 py-0.5 align-middle text-[11px] font-semibold text-ink-3">Instagram</span>;
}

const SUGGESTION_TEXT: Record<Exclude<KnowledgeSuggestion["field"], "busy">, { label: string; value: (value: number) => string }> = {
  advancePercent: { label: "Advance", value: (value) => `${value}% upfront` },
  paymentDays: { label: "Paid within", value: (value) => `${value} days` },
  revisionsIncluded: { label: "Revisions included", value: (value) => String(value) },
};

/** The About you answers suggestions add, the creator's own answers untouched. */
export function withSuggestions(knowledge: CreatorKnowledge, picked: readonly KnowledgeSuggestion[]): CreatorKnowledge {
  let next = knowledge;
  for (const item of picked) {
    if (item.field === "busy") {
      if (next.busy.length >= 10 || next.busy.some((range) => range.from === item.value.from && range.to === item.value.to)) continue;
      next = { ...next, busy: [...next.busy, item.value].sort((a, b) => a.from.localeCompare(b.from)) };
    } else if (next.defaults[item.field] === null) {
      next = { ...next, defaults: { ...next.defaults, [item.field]: item.value } };
    }
  }
  return next;
}

/** About you: answers worked out from the creator's own deals, each one tap to keep. */
export function DealSuggestions({ data, canEdit }: { data: KnowledgeResponse; canEdit: boolean }) {
  const { locale, timezone } = useMoneyContext();
  const [busy, setBusy] = useState<string | null>(null);
  const suggestions = data.suggestions ?? [];
  if (!suggestions.length || !canEdit) return null;
  const keyOf = (item: KnowledgeSuggestion) => (item.field === "busy" ? `busy-${item.value.from}` : item.field);
  const keep = async (picked: KnowledgeSuggestion[], key: string) => {
    const parsed = CreatorKnowledgeSchema.safeParse(withSuggestions(data.knowledge, picked));
    if (!parsed.success) return;
    setBusy(key);
    await toastAction(() => appStore.saveKnowledge(data.igAccountId, parsed.data), { success: picked.length > 1 ? "Added from your deals." : "Added.", fallback: "That didn't save. Try again." });
    setBusy(null);
  };
  return (
    <Group
      id="suggestions"
      title="From your deals"
      description="What most of your deals agreed, and go-live days coming up. Keep what's right; drafts can say it then."
      action={suggestions.length > 1 ? <Button size="sm" variant="ghost" icon={Check} loading={busy === "all"} onClick={() => void keep(suggestions, "all")}>Add all</Button> : null}
    >
      <ul>
        {suggestions.map((item, index) => {
          const key = keyOf(item);
          const text = item.field === "busy"
            ? { label: formatDate(`${item.value.from}T12:00:00Z`, locale, timezone, { weekday: "short", day: "numeric", month: "short" }), value: item.value.note }
            : { label: SUGGESTION_TEXT[item.field].label, value: `${SUGGESTION_TEXT[item.field].value(item.value)} · in ${item.basis} ${pluralize(item.basis, "deal")}` };
          return (
            <li key={key} className={index > 0 ? "border-t border-hairline" : undefined}>
              <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <span className="min-w-0 flex-1 text-[15px]">
                  <span className="text-ink">{text.label}</span>
                  <span className="block text-caption text-ink-2">{text.value}</span>
                </span>
                <Button size="sm" variant="secondary" icon={item.field === "busy" ? CalendarPlus : Check} loading={busy === key} aria-label={`${item.field === "busy" ? "Block" : "Add"} ${text.label}`} onClick={() => void keep([item], key)}>
                  {item.field === "busy" ? "Block" : "Add"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Group>
  );
}

/** The public rate card's media kit numbers: the creator's own public figures, when they chose to show them. */
export function MediaKitStats({ stats, locale }: { stats: PublicRateCardStats; locale: string }) {
  const items: Array<[string, string]> = [];
  if (stats.followers !== null) items.push(["Followers", compactCount(stats.followers, locale)]);
  if (stats.engagementPercent !== null) items.push(["Engagement", percent(stats.engagementPercent)]);
  if (stats.avgLikes !== null) items.push(["Average likes", compactCount(stats.avgLikes, locale)]);
  if (stats.postsPerWeek !== null) items.push(["Posts a week", stats.postsPerWeek.toLocaleString("en-IN", { maximumFractionDigits: 1 })]);
  if (!items.length) return null;
  return (
    <section aria-label="Instagram numbers" className="mt-5 rounded-[20px] bg-surface p-4 shadow-card md:p-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-caption text-ink-3">{label}</dt>
            <dd className="mt-0.5 text-[20px] font-semibold leading-6 tracking-[-0.02em] text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-caption text-ink-3">From Instagram, updated {new Date(stats.fetchedAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}.</p>
    </section>
  );
}
