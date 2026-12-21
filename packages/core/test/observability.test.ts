import { describe, expect, it } from "vitest";
import { faultFields, scrubBreadcrumb, scrubEvent, scrubSpan } from "../src/observability";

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
