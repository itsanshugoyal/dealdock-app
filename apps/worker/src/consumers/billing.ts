import { Queue, Worker, type Job } from "bullmq";
import * as Sentry from "@sentry/node";
import { QUEUES } from "@dealdock/core";
import { providerForCurrency, providerForRail, type BillingProvider, type CreatedSubscription } from "@dealdock/billing";
import {
  applyBillingEvent,
  asOrgId,
  listStaleFirstInvoiceClaims,
  listSubscriptionsDueFirstInvoice,
  listSubscriptionsForReconciliation,
  saveRailSubscription,
  claimFirstInvoice,
  releaseFirstInvoiceClaim,
} from "@dealdock/db";
import { bullmqOptions } from "../connection";

type Notify = (data: { orgId: string; kind: "billing_checkout_ready"; checkoutUrl: string | null }) => Promise<unknown>;

/** A claim this old with no saved rail id had an ambiguous create (or a failed save): the sweep asks the rail. */
const STALE_CLAIM_MS = 60 * 60_000;
/** The rail's created_at can trail our claim timestamp by clock skew. */
const CLOCK_SKEW_MS = 15 * 60_000;

/** Store a created checkout and nudge the creator; shared by the create pass and the stale-claim sweep. */
async function saveCreated(provider: BillingProvider, orgId: string, claimedAt: Date, created: CreatedSubscription, notify: Notify) {
  const saved = await saveRailSubscription(asOrgId(orgId), created);
  if (!saved.saved) {
    // Cancelled while the checkout was being created: cancel it remotely and drop the claim so the sweep doesn't revisit it.
    await provider.cancelAtPeriodEnd(created.externalId);
    await releaseFirstInvoiceClaim(asOrgId(orgId), claimedAt);
    return;
  }
  // Creator gets nudged to authorize the mandate (banner + push). GET /billing still has the link if this fails.
  await notify({ orgId, kind: "billing_checkout_ready", checkoutUrl: created.checkoutUrl });
}

/** Hourly first-invoice pass. Exported for tests; returns how many orgs were due. */
export async function requestFirstInvoices(notify: Notify) {
  const due = await listSubscriptionsDueFirstInvoice();
  for (const d of due) {
    const provider = providerForCurrency(d.currencyCode);
    // Rail not set up yet (e.g. Paddle before approval): leave the org due, retry once it is.
    if (!provider.configured) continue;
    try {
      const claim = await claimFirstInvoice(asOrgId(d.orgId));
      if (!claim) continue;
      let created;
      try {
        created = await provider.createSubscription({
          orgId: d.orgId,
          tier: d.tier,
          currencyCode: d.currencyCode,
          customerEmail: d.creatorEmail,
          customerName: d.creatorName,
          requestKey: `subscription:${d.orgId}:${d.tier}`,
        });
      } catch (err) {
        if ((err as { definite?: boolean }).definite) {
          // The rail refused it, so nothing exists remotely: release so the next tick retries.
          await releaseFirstInvoiceClaim(asOrgId(d.orgId), claim.claimedAt);
          console.error(`billing: ${provider.rail} refused subscription for org ${d.orgId}: ${(err as Error).message}`);
        } else {
          // A timeout/5xx may have created it remotely, so the claim stays; sweepStaleFirstInvoiceClaims settles it.
          console.error(`billing: ${provider.rail} create was ambiguous for org ${d.orgId}, the claim sweep will check: ${(err as Error).message}`);
          Sentry.captureException(Object.assign(new Error("ambiguous subscription create"), { name: "BillingAmbiguousCreate" }), { level: "warning", tags: { rail: provider.rail, org: d.orgId } });
        }
        continue;
      }
      await saveCreated(provider, d.orgId, claim.claimedAt, created, notify);
    } catch (err) {
      // One org's failure must not hold up the rest of this tick.
      console.error(`billing: first invoice failed for org ${d.orgId}: ${(err as Error).message}`);
    }
  }
  return due.length;
}

/**
 * Settle first-invoice claims that never saved a rail id: save the checkout the rail has,
 * or release the claim so the create pass retries. Exported for tests; returns how many were stale.
 */
export async function sweepStaleFirstInvoiceClaims(notify: Notify, now = Date.now()) {
  const stale = await listStaleFirstInvoiceClaims(new Date(now - STALE_CLAIM_MS));
  for (const s of stale) {
    const provider = providerForRail(s.rail);
    try {
      let found;
      try {
        found = await provider.findCreated(s.orgId, new Date(s.claimedAt.getTime() - CLOCK_SKEW_MS));
      } catch (err) {
        // Can't tell whether a checkout exists, so the claim stays and a person checks the rail dashboard.
        console.error(`billing: NEEDS MANUAL CHECK, ${s.rail} claim sweep lookup failed for org ${s.orgId}: ${(err as Error).message}`);
        // Pages someone: Sentry titles scrubbed events by error type, so the type is the alert.
        Sentry.captureException(Object.assign(new Error("stale first-invoice claim unresolved"), { name: "BillingNeedsManualCheck" }), { level: "fatal", tags: { rail: s.rail, org: s.orgId } });
        continue;
      }
      if (found) await saveCreated(provider, s.orgId, s.claimedAt, found, notify);
      else await releaseFirstInvoiceClaim(asOrgId(s.orgId), s.claimedAt);
    } catch (err) {
      // The claim stays, so the next sweep retries; one org must not hold up the rest.
      console.error(`billing: claim sweep failed for org ${s.orgId}: ${(err as Error).message}`);
    }
  }
  return stale.length;
}

/**
 * Billing scheduler (ARCHITECTURE.md §9, PRD §6.12):
 *  - hourly: orgs past the 7-day active-use gate → create the rail
 *    subscription → store the mandate/checkout URL the creator authorizes.
 *    Invoiced-after-the-fact trust mechanics, not a free trial. Stale claims
 *    from ambiguous creates are swept first.
 *  - daily: reconciliation poller — webhooks get lost; remote status wins.
 */
export function startBillingScheduler() {
  const queue = new Queue(QUEUES.billing, { ...bullmqOptions() });
  const notifications = new Queue(QUEUES.notifications, { ...bullmqOptions() });

  void queue.upsertJobScheduler("first-invoice-tick", { every: 60 * 60_000 });
  void queue.upsertJobScheduler("reconcile-tick", { every: 24 * 60 * 60_000 });

  const worker = new Worker(
    QUEUES.billing,
    async (job: Job) => {
      if (job.name === "first-invoice-tick") {
        const notify: Notify = (data) => notifications.add("billing-checkout-ready", data);
        // Sweep first so a claim it releases is retried in this same tick.
        const staleClaims = await sweepStaleFirstInvoiceClaims(notify);
        return { staleClaims, firstInvoicesRequested: await requestFirstInvoices(notify) };
      }

      if (job.name === "reconcile-tick") {
        const subs = await listSubscriptionsForReconciliation();
        let reconciled = 0;
        for (const s of subs) {
          if (!s.externalId) continue;
          const snapshot = await providerForRail(s.rail).fetchStatus(s.externalId);
          if (snapshot.kind === "unknown") continue;
          const result = await applyBillingEvent({ externalId: s.externalId, rail:s.rail, ...snapshot });
          if (result.applied) reconciled += 1;
        }
        return { reconciled };
      }

      return { skipped: job.name };
    },
    { ...bullmqOptions(), concurrency: 1 }
  );

  worker.on("failed", (job, err) => {
    console.error(`billing job ${job?.name} failed: ${err.message}`);
  });

  return worker;
}
