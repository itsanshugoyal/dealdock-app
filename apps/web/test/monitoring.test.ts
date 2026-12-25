import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redactSecretPaths } from "@dealdock/core";

const init = vi.hoisted(() => vi.fn());
vi.mock("posthog-js", () => ({ default: { init, __loaded: false } }));
vi.mock("@sentry/nextjs", () => ({ init: vi.fn(), setUser: vi.fn(), setTag: vi.fn() }));

import { startBrowserMonitoring } from "../src/lib/monitoring";

const token = "Kq3v_Z8-x".repeat(4);
const start = (pathname: string) => {
  vi.stubGlobal("window", { location: { pathname } });
  startBrowserMonitoring();
  return init.mock.calls[0]?.[1];
};

/** Every page and API route whose address ends in a private token. */
const tokenPages = readdirSync(new URL("../src/app", import.meta.url), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name === "[token]")
  .map((entry) => `/${entry.parentPath.replace(/\\/g, "/").split("/src/app/")[1]}/`);
const routesDir = new URL("../../api/src/routes/", import.meta.url);
const tokenRoutes = readdirSync(routesDir)
  .filter((name) => name.endsWith(".ts"))
  .flatMap((name) => [...readFileSync(new URL(name, routesDir), "utf8").matchAll(/["'`](\/[^"'`\s]*\/):token/g)].map((match) => match[1]!));

beforeEach(() => {
  init.mockClear();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("private links and analytics", () => {
  it("finds the token pages and routes it checks", () => {
    expect(tokenPages).toEqual(expect.arrayContaining(["/rates/", "/approve/", "/s/", "/invoice/"]));
    expect(tokenRoutes).toEqual(expect.arrayContaining(["/public/reviews/", "/public/shortlists/", "/public/invoices/", "/public/rate-cards/", "/webhooks/leads/"]));
  });

  it.each([...new Set([...tokenPages, ...tokenRoutes])])("redacts the token in %s", (path) => {
    expect(redactSecretPaths(`${path}${token}`)).toBe(`${path}:token`);
  });

  it.each([...tokenPages.map((path) => `${path}${token}`), "/pay"])("never starts analytics on %s", (pathname) => {
    start(pathname);
    expect(init).not.toHaveBeenCalled();
  });

  it.each(["/", "/inbox", "/settings", "/deals/d1"])("starts analytics on %s", (pathname) => {
    start(pathname);
    expect(init).toHaveBeenCalledOnce();
  });

  it("removes tokens from nested event properties and first-visit values", () => {
    const sent = start("/inbox").before_send({
      uuid: "u", event: "$autocapture",
      properties: { $current_url: `https://app.dealdock.io/rates/${token}`, $elements: [{ tag_name: "a", attr__href: `/approve/${token}` }] },
      $set: { last: `/s/${token}` }, $set_once: { $initial_current_url: `/invoice/${token}` },
    });
    expect(JSON.stringify(sent)).not.toContain(token);
    expect(sent.properties.$elements).toEqual([{ tag_name: "a", attr__href: "/approve/:token" }]);
    expect(start("/inbox").before_send(null)).toBeNull();
  });

  it("masks link addresses before replay compresses them, and never edits compressed data", () => {
    const config = start("/inbox");
    expect(config.session_recording.maskAttributeFn("href", `https://app.dealdock.io/rates/${token}`)).toBe("https://app.dealdock.io/rates/:token");
    const packed = { type: 2, cv: "2024-10", data: "\u001f\u008b/s/\u0001\u0002binary" };
    const sent = config.before_send({ uuid: "u", event: "$snapshot", properties: { $snapshot_data: [packed, { type: 4, data: { href: `https://app.dealdock.io/s/${token}` } }] } });
    expect(sent.properties.$snapshot_data).toEqual([packed, { type: 4, data: { href: "https://app.dealdock.io/s/:token" } }]);
  });
});
