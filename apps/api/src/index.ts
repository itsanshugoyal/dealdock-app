import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { inboxRoutes } from "./routes/inbox";
import { webhookRoutes } from "./routes/webhooks";
import { threadRoutes } from "./routes/threads";
import { reviewRoutes } from "./routes/review";
import { ledgerRoutes } from "./routes/ledger";
import { dealRoutes } from "./routes/deals";
import { dealHistoryRoutes } from "./routes/deal-history";
import { invoiceRoutes } from "./routes/invoices";
import { onboardingRoutes } from "./routes/onboarding";
import { settingsRoutes } from "./routes/settings";
import { igRoutes } from "./routes/ig";
import { emailRoutes } from "./routes/email";
import { billingRoutes } from "./routes/billing";
import { seatRoutes } from "./routes/seats";
import { rosterRoutes } from "./routes/roster";
import { notificationRoutes } from "./routes/notifications";
import { threadDetailRoutes } from "./routes/thread-detail";
import { offerRoutes } from "./routes/offers";
import { brandReviewRoutes } from "./routes/brand-review";
import { detectionRoutes } from "./routes/detection";
import { knowledgeRoutes } from "./routes/knowledge";
import { leaveToMeRoutes } from "./routes/leave-to-me";
import { creatorRoutes } from "./routes/creators";
import { shortlistRoutes } from "./routes/shortlists";
import { insightRoutes } from "./routes/insights";
import { auditRoutes } from "./routes/audit";
import { speakingRoutes } from "./routes/speaking";
import { mediaRoutes } from "./routes/media";
import { voiceRoutes } from "./routes/voice";
import { draftingRoutes } from "./routes/drafting";
import { pipelineRoutes } from "./routes/pipeline";
import { commentLeadRoutes } from "./routes/comment-leads";
import { startGraphMaintenance } from "./graph-maintenance";
import { startEmailSync } from "./email-sync";
import { isDomainError } from "@dealdock/core";
import { GroqRateLimitError } from "@dealdock/ai";
import { checkDatabaseReadiness } from "@dealdock/db";
import { getIngestionQueue } from "./queues";
import { bootstrapRoutes } from "./routes/bootstrap";
import { loggedPath } from "./log-path";

/**
 * apps/api — REST API, webhook receivers, and THE SEND GATE (M1).
 * Invariant (ARCHITECTURE.md §6.2): sending messages exists ONLY here, behind
 * an authenticated human actor. The worker never gets send capability.
 */
export function buildServer() {
  const app = Fastify({
    logger: {
      // DM content never enters logs (ARCHITECTURE.md §8).
      redact: { paths: ["req.body", "req.headers.authorization"], remove: true },
      // No query strings, and never a booking or payment tool's secret address token (log-path.ts).
      serializers: { req: (request: {method:string;url:string}) => ({method:request.method,url:loggedPath(request.url)}) },
    },
    bodyLimit: 512 * 1024, // webhooks and drafts are small; refuse anything bigger
    trustProxy: (_address, hop) => hop === 0, // trust one PaaS ingress hop only
  });

  // M5 hardening: CORS locked to the web app, standard security headers,
  // and a per-IP rate limit (per-account Graph budgets live in the adapter).
  app.register(cors, {
    origin: process.env.WEB_APP_URL ?? "http://localhost:3100",
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  });
  app.register(helmet, { global: true });
  app.register(rateLimit, {
    max: 300, // per IP per minute — generous for triage, hostile to scripts
    timeWindow: "1 minute",
    allowList: (req) => req.url.startsWith("/webhooks/"), // Meta/rails retry storms must not 429
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "dealdock-api",
    ts: new Date().toISOString(),
  }));

  app.get("/ready", async (_req, reply) => {
    try {
      await Promise.all([checkDatabaseReadiness(), getIngestionQueue().getJobCounts("waiting")]);
      return { status: "ready" };
    } catch {
      return reply.code(503).send({ status: "unavailable" });
    }
  });

  app.setErrorHandler((error, req, reply) => {
    // Repository errors carry their own status and code. A 404 never says
    // what was missing, and a server fault never shows its code.
    if (isDomainError(error)) {
      const code = error.status === 404 ? "not_found" : error.status >= 500 ? "request_failed" : error.code;
      return reply.code(error.status).send({ error: code });
    }
    // The AI provider is rate-limiting this key (drafting on demand): say so, and when to retry, instead of a bare 500.
    if (error instanceof GroqRateLimitError) {
      if (error.retryAfterMs !== null) reply.header("retry-after", String(Math.ceil(error.retryAfterMs / 1000)));
      return reply.code(429).send({ error: "ai_busy" });
    }
    // Legacy errors without a DomainError are still mapped by their message.
    const message = error instanceof Error ? error.message : "request_failed";
    if (/not in org|not_in_org|not_found/.test(message)) return reply.code(404).send({ error: "not_found" });
    if (/conflict|immutable|consent_required|already_claimed|send_in_flight/.test(message)) return reply.code(409).send({ error: message });
    const statusCode = (error as {statusCode?:number}).statusCode;
    const status = typeof statusCode === "number" ? statusCode : 500;
    // Operators need to see why a request failed; name and message only (bodies are redacted, no stack or data).
    if (status >= 500) req.log.error({ errName: error instanceof Error ? error.name : typeof error, errMessage: message }, "request failed");
    return reply.code(status).send({ error: status === 500 ? "request_failed" : message });
  });

  app.register(webhookRoutes);
  app.register(bootstrapRoutes);
  app.register(inboxRoutes);
  app.register(threadRoutes);
  app.register(reviewRoutes);
  app.register(ledgerRoutes);
  app.register(dealRoutes);
  app.register(dealHistoryRoutes);
  app.register(invoiceRoutes);
  app.register(onboardingRoutes);
  app.register(settingsRoutes);
  app.register(igRoutes);
  app.register(emailRoutes);
  app.register(billingRoutes);
  app.register(seatRoutes);
  app.register(rosterRoutes);
  app.register(notificationRoutes);
  app.register(threadDetailRoutes);
  app.register(offerRoutes);
  app.register(brandReviewRoutes);
  app.register(detectionRoutes);
  app.register(knowledgeRoutes);
  app.register(leaveToMeRoutes);
  app.register(creatorRoutes);
  app.register(shortlistRoutes);
  app.register(insightRoutes);
  app.register(auditRoutes);
  app.register(speakingRoutes);
  app.register(mediaRoutes);
  app.register(voiceRoutes);
  app.register(draftingRoutes);
  app.register(pipelineRoutes);
  app.register(commentLeadRoutes);

  return app;
}

async function main() {
  const app = buildServer();
  const graphMaintenance = startGraphMaintenance();
  app.addHook("onClose", async () => graphMaintenance.close());
  const emailSync = startEmailSync();
  app.addHook("onClose", async () => emailSync.close());
  const port = Number(process.env.PORT ?? 4000);
  await app.listen({ port, host: "0.0.0.0" });
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
