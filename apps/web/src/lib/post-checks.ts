import { DISCLOSURE_ITEMS, type DealDeliverable, type DealDto } from "@dealdock/core";
import { briefRows } from "../components/deal-work";

/** One thing to tick before a piece is posted. `kind` says where the tick is saved. */
export interface PostCheck {
  kind: "brief" | "disclosure";
  id: string;
  label: string;
  detail: string | null;
  on: boolean;
}

/**
 * "Before you post" for one piece (08 · D): the brand's asks from the brief, then the disclosure items (ASCI).
 * A piece's own ticks (`checked`) replace the deal-wide brief ticks; disclosure ticks are the deal's.
 * The brief's "Accounts tagged" row stands in for ASCI's "Brand tagged": one row.
 */
export function postChecks(deal: Pick<DealDto, "terms">, item: Pick<DealDeliverable, "checked">): { checks: PostCheck[]; done: number; total: number } {
  const brief = deal.terms.brief ?? null;
  const ticked = item.checked ?? brief?.checked ?? [];
  const rows = brief ? briefRows(brief) : [];
  const tagsBrand = rows.some((row) => row.id === "mentions");
  const disclosure = deal.terms.disclosure;
  const checks: PostCheck[] = [
    ...rows.map((row): PostCheck => ({ kind: "brief", id: row.id, label: row.label, detail: row.detail, on: ticked.includes(row.id) })),
    ...DISCLOSURE_ITEMS.filter((entry) => !(tagsBrand && entry.id === "brand_tagged")).map((entry): PostCheck => ({ kind: "disclosure", id: entry.id, label: entry.label, detail: null, on: disclosure.includes(entry.id) })),
  ];
  return { checks, done: checks.filter((check) => check.on).length, total: checks.length };
}

/** The ticks after one is changed: brief ids for the piece, disclosure ids for the deal. */
export function tickedAfter(deal: Pick<DealDto, "terms">, item: Pick<DealDeliverable, "checked">, check: Pick<PostCheck, "kind" | "id">, on: boolean): { checked: string[]; disclosure: string[] } {
  const brief = deal.terms.brief ?? null;
  const toggle = (list: readonly string[], id: string) => (on ? [...new Set([...list, id])] : list.filter((entry) => entry !== id));
  const checked = check.kind === "brief" ? toggle(item.checked ?? brief?.checked ?? [], check.id) : (item.checked ?? brief?.checked ?? []);
  // Ticking "Accounts tagged" ticks ASCI's "Brand tagged" with it.
  const disclosure = check.kind === "disclosure" ? toggle(deal.terms.disclosure, check.id) : check.id === "mentions" ? toggle(deal.terms.disclosure, "brand_tagged") : deal.terms.disclosure;
  return { checked: [...checked], disclosure: [...disclosure] };
}
