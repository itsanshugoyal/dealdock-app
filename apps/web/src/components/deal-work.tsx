"use client";

import { useState } from "react";
import { BRIEF_ITEM_IDS, normalizeBrief, type BriefItemId, type DealBriefTerms, type DealDto } from "@dealdock/core";
import { appStore } from "../lib/use-demo";
import { Button } from "./ui/button";
import { TextArea, TextField } from "./ui/field";
import { Sheet } from "./ui/sheet";
import { toastAction } from "./ui/toast";

/** The Deals workspace (flag dealsWorkspace): the screens' shared pieces. */

export const dealHref = (dealId: string) => `/deals/${encodeURIComponent(dealId)}`;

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
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="dd-check" checked={form.productShipped} onChange={(event) => setForm({ ...form, productShipped: event.target.checked })} />They&apos;ve sent the product</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="dd-check" checked={form.productReceived} onChange={(event) => setForm({ ...form, productReceived: event.target.checked })} />It arrived</label>
        </div>
      </div>
    </Sheet>
  );
}

