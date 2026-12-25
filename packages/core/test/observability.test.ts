import { describe, expect, it } from "vitest";
import { faultFields, redactSecretPaths, redactSecretsDeep, scrubBreadcrumb, scrubEvent, scrubSpan } from "../src/observability";

const DM = "hey can you do a reel for 40k";

describe("faultFields", () => {
  it("keeps a fault's type, codes and location but never its message", () => {
    const prisma = Object.assign(new Error(`Invalid \`prisma.message.create()\` invocation: { text: "${DM}" }`), {
      name: "PrismaClientKnownRequestError", code: "P2002", meta: { target: ["email"], modelName: "User" },
    });
    const fields = faultFields(prisma);
    expect(fields).toMatchObject({ name: "PrismaClientKnownRequestError", code: "P2002", target: ["email"], model: "User" });
    expect(fields.at?.[0]).toMatch(/^at /);
    expect(JSON.stringify(fields)).not.toContain(DM);
  });

  it("records Clerk's reason codes and survives non-errors", () => {
    expect(faultFields({ name: "ClerkAPIResponseError", status: 404, errors: [{ code: "resource_not_found" }] })).toMatchObject({ status: 404, reasons: ["resource_not_found"] });
    expect(faultFields(undefined).name).toBe("undefined");
  });
});

describe("scrubEvent", () => {
  it("removes DM text from every place an event can carry it", () => {
    const event = scrubEvent({
      message: DM,
      logentry: { message: DM },
      extra: { body: DM },
      request: { method: "POST", url: `https://api.dealdock.io/threads/t1/send?text=${encodeURIComponent(DM)}`, data: { finalText: DM }, cookies: { s: "x" }, query_string: DM,
        headers: { "user-agent": "Mozilla", authorization: "Bearer secret", "x-draft": DM } },
      exception: { values: [{ type: "PrismaClientValidationError", value: `Invalid invocation { text: "${DM}" }` }] },
      breadcrumbs: [
        { category: "console", message: DM },
        { category: "fetch", data: { method: "POST", url: "https://api.dealdock.io/threads/t1/send?x=1", status_code: 500, body: DM } },
        { category: "ui.click", message: "button.send", data: { text: DM } },
        { category: "custom", message: DM, data: { DM } },
      ],
    });
    expect(JSON.stringify(event)).not.toContain("reel");
    expect(JSON.stringify(event)).not.toContain("secret");
    expect(event.request).toEqual({ method: "POST", url: "https://api.dealdock.io/threads/t1/send", headers: { "user-agent": "Mozilla" } });
    expect(event.exception?.values?.[0]).toEqual({ type: "PrismaClientValidationError", value: "PrismaClientValidationError" });
    expect(event.breadcrumbs).toEqual([
      { category: "fetch", message: undefined, data: { method: "POST", url: "https://api.dealdock.io/threads/t1/send", status_code: 500 } },
      { category: "ui.click", message: "button.send", data: undefined },
      { category: "custom", message: undefined, data: undefined },
    ]);
  });

  it("never sends a rate-card or lead-webhook token, which is the access itself", () => {
    const token = "Kq3v_Z8-x".repeat(4);
    const event = scrubEvent({
      transaction: `GET /rates/${token}`,
      request: { url: `https://app.dealdock.io/rates/${token}?ref=ig` },
      breadcrumbs: [{ category: "fetch", data: { url: `https://api.dealdock.io/public/rate-cards/${token}` } }, { category: "navigation", data: { to: `/rates/${token}` } }],
    });
    expect(JSON.stringify(event)).not.toContain(token);
    expect(event.request?.url).toBe("https://app.dealdock.io/rates/:token");
    const span = scrubSpan({ name: `POST /webhooks/leads/${token}`, attributes: { "url.full": `https://api.dealdock.io/webhooks/leads/${token}`, "http.status_code": 200 } });
    expect(span).toEqual({ name: "POST /webhooks/leads/:token", attributes: { "url.full": "https://api.dealdock.io/webhooks/leads/:token", "http.status_code": 200 } });
  });

  it("keeps navigation paths without their query strings", () => {
    expect(scrubBreadcrumb({ category: "navigation", data: { from: "/inbox?q=reel", to: "/threads/t1" } })?.data).toEqual({ from: "/inbox", to: "/threads/t1" });
  });
});

describe("private links", () => {
  const token = "Kq3v_Z8-x".repeat(4);
  const LINKS = ["/rates/", "/approve/", "/s/", "/invoice/", "/public/rate-cards/", "/public/reviews/", "/public/shortlists/", "/public/invoices/", "/webhooks/leads/"];

  it.each(LINKS)("redacts the token in %s links", (path) => {
    expect(redactSecretPaths(`https://dealdock.io${path}${token}?ref=ig`)).toBe(`https://dealdock.io${path}:token?ref=ig`);
  });

  it("keeps the rest of the path, and leaves other pages alone", () => {
    expect(redactSecretPaths(`/public/reviews/${token}/decision`)).toBe("/public/reviews/:token/decision");
    expect(redactSecretPaths(`/public/invoices/${token}/pdf`)).toBe("/public/invoices/:token/pdf");
    for (const path of ["/invoices/inv_1", "/deals/d1", "/settings/billing", "/drafts/d1/approve", "/thread/t1"]) expect(redactSecretPaths(path)).toBe(path);
  });

  it("redacts inside nested values and keeps everything else as it was", () => {
    const at = new Date(0);
    expect(redactSecretsDeep({ a: [{ href: `/approve/${token}` }], n: 1, none: null, at })).toEqual({ a: [{ href: "/approve/:token" }], n: 1, none: null, at });
  });

  it("removes the token from an error's page context, tags and stack", () => {
    const event = scrubEvent({
      contexts: { nextjs: { request_path: `/approve/${token}`, router_kind: "App Router" } },
      tags: { page: `/s/${token}` },
      exception: { values: [{ type: "TypeError", value: "x", stacktrace: { frames: [{ filename: `https://app.dealdock.io/invoice/${token}`, lineno: 3 }] } } as { type: string; value: string }] },
    });
    expect(JSON.stringify(event)).not.toContain(token);
    expect(event.contexts).toEqual({ nextjs: { request_path: "/approve/:token", router_kind: "App Router" } });
    expect(JSON.stringify(event.exception)).toContain('"lineno":3');
  });

  it("removes the token from list attributes on a span", () => {
    expect(scrubSpan({ name: "GET", attributes: { urls: [`/public/shortlists/${token}`] } }).attributes).toEqual({ urls: ["/public/shortlists/:token"] });
  });
});
