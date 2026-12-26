import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/lib/use-demo", () => ({ useMoneyContext: () => ({ money: { currency: "INR" }, locale: "en-IN", timezone: "Asia/Kolkata" }) }));

import { MoneyValue } from "../src/components/ui/money-value";

const html = (props: Partial<Parameters<typeof MoneyValue>[0]>) =>
  renderToStaticMarkup(createElement(MoneyValue, { minor: 50_000_00, maxMinor: 80_000_00, kind: "estimate", estimatePrefix: false, ...props }));

describe("where an estimate came from", () => {
  it("says it on hover and to a screen reader", () => {
    expect(html({ source: "budget" })).toContain('title="Their budget"');
    expect(html({ source: "budget" })).toMatch(/sr-only">estimated from their budget/i);
    expect(html({ source: "offers" })).toContain('title="From your prices"');
  });

  it("marks only the market guide as rough", () => {
    expect(html({ source: "market" })).toContain(">~<");
    expect(html({ source: "market" })).toContain('title="Rough market guide"');
    expect(html({ source: "past_deals" })).not.toContain("~");
  });

  it("claims nothing when the source isn't known", () => {
    expect(html({ source: null })).not.toContain("title=");
    expect(html({})).not.toContain("~");
  });
});
