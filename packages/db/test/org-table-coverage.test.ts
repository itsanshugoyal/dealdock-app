import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every table that belongs to a workspace (has an orgId) must be in the workspace export, seeded by the
// deletion drill and counted after the delete, or be named below with the reason it isn't. A new table
// fails here until someone decides; the integration gate alone stays green when one is forgotten.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const schema = read("../prisma/schema.prisma");
const retention = read("../src/repos/retention.ts");
const settings = read("../src/repos/settings.ts");
const drill = read("../../../apps/worker/src/deletion-drill.ts");

function functionBody(source: string, name: string): string {
  const start = source.indexOf(`export async function ${name}(`);
  if (start < 0) throw new Error(`${name} not found`);
  return source.slice(start, source.indexOf("\n}\n", start));
}

const orgModels = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)]
  .filter(([, , body]) => /^\s+orgId\s+String\b/m.test(body!))
  .map(([, name]) => name!);
const client = (model: string) => model[0]!.toLowerCase() + model.slice(1);
const uses = (body: string, model: string, calls: string) => new RegExp(`\\b(?:prisma|tx)\\.${client(model)}\\.(?:${calls})\\(`).test(body);

const exported = functionBody(settings, "exportOrgArchive");
const seeded = functionBody(retention, "seedDrillCoverageRows");
const residue = functionBody(retention, "countOrgResidue");

/** Exported inside another table's rows: the include that carries it. */
const EXPORTED_INSIDE: Record<string, RegExp> = {
  Message: /messages: \{/,
  Classification: /include: \{ classification: true \}/,
  Draft: /drafts: \{/,
  DraftFeedback: /feedback: \{/,
};

/** Not in the export, and why. */
const NOT_EXPORTED: Record<string, string> = {
  Seat: "team membership: who is on the team; seat ids are on the exported rows",
  VendorVoiceDeletion: "bookkeeping for deleting a cloned voice at the speech vendor",
  Subscription: "DealDock's own billing with the payment rail, not the workspace's content",
  BillingEventReceipt: "payment rail webhook receipts for DealDock's own billing",
  IngestionCheckpoint: "where message syncing got to",
  PushSubscription: "device push endpoints and their keys",
  WebhookEventOrg: "which raw webhook reached which workspace",
  OutboxEvent: "pipeline jobs",
  SendIntent: "send bookkeeping: the text that went out is in the thread's messages",
};

/** Made by the drill's own setup (createOrganizationWithCreator, upsertInboundMessage), not seedDrillCoverageRows. */
const SEEDED_BY_SETUP = ["Seat", "IgAccount", "Thread", "Message"];

/** Older tables counted after the delete but not seeded by the drill. New tables don't go here: seed them. */
const NOT_SEEDED: Record<string, string> = {
  Classification: "older table, not seeded yet",
  VoiceProfile: "older table, not seeded yet",
  IgnoreListEntry: "older table, not seeded yet",
  AuditLog: "older table, not seeded yet",
  Subscription: "older table, not seeded yet",
  BillingEventReceipt: "older table, not seeded yet",
  IngestionCheckpoint: "older table, not seeded yet",
  PushSubscription: "older table, not seeded yet",
  WebhookEventOrg: "older table, not seeded yet",
  OutboxEvent: "older table, not seeded yet",
  SendIntent: "older table, not seeded yet",
  VendorVoiceDeletion: "outlives the workspace on purpose (see the residue list)",
};

/** Left after the delete on purpose. */
const OUTLIVES_WORKSPACE: Record<string, string> = {
  VendorVoiceDeletion: "kept until the speech vendor confirms the cloned voice is gone",
};

describe("every workspace table is exported, seeded by the deletion drill and counted after the delete", () => {
  it("finds the workspace tables in the schema", () => {
    expect(orgModels.length).toBeGreaterThan(30);
    expect(orgModels).toEqual(expect.arrayContaining(["Thread", "Deal", "CreatorNote", "DeliverableReview"]));
  });

  it.each(orgModels)("%s is in the workspace export, or says why not", (model) => {
    const inExport = uses(exported, model, "findMany|findUnique|findFirst") || (EXPORTED_INSIDE[model]?.test(exported) ?? false);
    expect(inExport || model in NOT_EXPORTED, `${model}: add it to exportOrgArchive (never a link token or secret), or to NOT_EXPORTED with the reason`).toBe(true);
  });

  it.each(orgModels)("%s gets a row from the deletion drill, or says why not", (model) => {
    const inDrill = uses(seeded, model, "create|createMany|upsert") || SEEDED_BY_SETUP.includes(model);
    expect(inDrill || model in NOT_SEEDED, `${model}: create one row in seedDrillCoverageRows and add it to the drill's REDESIGN_TABLES`).toBe(true);
  });

  it.each(orgModels)("%s is counted after the delete, or outlives the workspace on purpose", (model) => {
    expect(uses(residue, model, "count") || model in OUTLIVES_WORKSPACE, `${model}: count it in countOrgResidue`).toBe(true);
  });

  it("names only real workspace tables in its exceptions", () => {
    const named = [...Object.keys(EXPORTED_INSIDE), ...Object.keys(NOT_EXPORTED), ...SEEDED_BY_SETUP, ...Object.keys(NOT_SEEDED), ...Object.keys(OUTLIVES_WORKSPACE)];
    expect(named.filter((model) => !orgModels.includes(model))).toEqual([]);
  });

  it("checks the drill's seeded tables before the delete", () => {
    const keys = [...residue.matchAll(/^\s+(\w+): await prisma\.(\w+)\.count/gm)];
    const checked = drill.match(/const REDESIGN_TABLES = \[([^\]]*)\]/)?.[1] ?? "";
    for (const [, key, model] of keys) {
      if (key === "seats" || !uses(seeded, model![0]!.toUpperCase() + model!.slice(1), "create|createMany|upsert")) continue;
      expect(checked, `${key}: add it to REDESIGN_TABLES in apps/worker/src/deletion-drill.ts`).toContain(`"${key}"`);
    }
  });
});
