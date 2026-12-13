import { DELIVERABLE_FORMATS } from "@dealdock/core";

/** The `deal_read` object in classify_message, only when the caller asks for a read. */
export const DEAL_READ_PROPERTY = {
  type: "object",
  description:
    "Only for brand_deal, coaching_lead, course_inquiry and other_commerce: what THIS message says, never guessed. Leave a list empty when the message doesn't say.",
  properties: {
    summary: { type: "string", description: "Their ask in one line (at most 160 characters), in their words where possible." },
    asks: { type: "array", items: { type: "string" }, description: "What they asked for, as they said it, at most 8 items of 120 characters: the program, deliverables, a call, your rates." },
    missing: {
      type: "array",
      items: { type: "string" },
      description:
        "What a quote needs that the message doesn't say, at most 8. Brands: deliverables, timeline, usage rights and length, budget, payment terms, exclusivity. Coaching or courses: start date, their goal, which batch.",
    },
    flags: {
      type: "array",
      items: { type: "object", properties: { text: { type: "string" }, severe: { type: "boolean" } }, required: ["text", "severe"] },
      description:
        "At most 6. severe: perpetual or unlimited usage, product-only or unpaid work, commission only, payment after 60+ days. Not severe: worth asking about (how a bonus is measured, the exclusivity an ambassador deal implies, ads usage).",
    },
    deliverables: {
      type: "array",
      items: { type: "object", properties: { format: { type: "string", enum: [...DELIVERABLE_FORMATS] }, count: { type: "integer" } }, required: ["format", "count"] },
      description: "Deliverables the message names with their counts; empty when it names none.",
    },
    usage: { type: ["string", "null"], description: "Usage rights they asked for ('Organic only', 'Paid ads, 6 months'); null when not stated." },
    exclusivity: { type: ["string", "null"], description: "Exclusivity they asked for ('No other skincare brands, 30 days'); null when not stated." },
    budget_major: { type: ["number", "null"], description: "A budget the message states, in the creator's currency (major units); null when none is stated." },
    gifting_only: { type: "boolean", description: "True when they offer only product, a stay or exposure, with no fee." },
    dates: {
      type: "array",
      items: { type: "object", properties: { label: { type: "string" }, text: { type: "string" } }, required: ["label", "text"] },
      description: "At most 4 dates the message names: label what each is for (Call, Shoot, Go-live, Their launch, Start), text as they wrote it.",
    },
  },
  required: ["summary", "asks", "missing", "flags", "deliverables", "usage", "exclusivity", "budget_major", "gifting_only", "dates"],
} as const;

/** The classify system block's extra section when a read is asked for. */
export const DEAL_READ_RULES = `

DEAL READ
- For brand_deal, coaching_lead, course_inquiry and other_commerce, also fill deal_read from this message alone. For other labels, set deal_read to null.
- Extract only what the message says. Never estimate a price, never infer dates, never fill a field the message doesn't state: put it in missing instead.
- budget_major is only an amount the sender wrote as their budget or offer.`;
