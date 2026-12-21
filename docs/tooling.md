# Tooling: services, CLIs and MCP servers

Every external service DealDock uses, how to reach it from a terminal or an agent, and where its keys live. Secrets live in Doppler (project `dealdock`, configs `dev_*` and `prd_*`), never in this repo. Local setup is in [local-sandbox.md](local-sandbox.md); this file is the index it and other setup docs point to.

## MCP servers (for Claude Code and other agents)

[`.mcp.json`](../.mcp.json) at the repo root lists the hosted MCP servers. All of them sign in with OAuth in the browser: no token is stored in the repo. Claude Code asks once per project to approve them; then run `/mcp`, pick a server and choose **Authenticate**.

| Server | URL | Use it for | Sign in as |
|---|---|---|---|
| sentry | `https://mcp.sentry.dev/mcp` | Errors, traces, cron monitors | Sentry org `delta-3o` |
| posthog | `https://mcp.posthog.com/mcp` | Product analytics, funnels, replays | PostHog project 776580 (US) |
| railway | `https://mcp.railway.com/mcp` | API/worker deploys, logs, Postgres, Redis | The Railway team that owns DealDock |
| vercel | `https://mcp.vercel.com` | Web deploys, build logs | The Vercel team that owns the web |
| clerk | `https://mcp.clerk.com/mcp` | Users, organizations, auth setup | The DealDock Clerk app |
| razorpay | `https://mcp.razorpay.com/mcp` | INR subscriptions, payments | **Test mode** account unless you mean live |
| paddle | `https://mcp.paddle.com/mcp` | Non-INR subscriptions | **Sandbox** unless you mean live |
| uptimerobot | `https://mcp.uptimerobot.com/mcp` | Uptime monitors and incidents | The UptimeRobot account with the DealDock monitors |

Razorpay and Paddle MCPs can change real payment state. Sign in with test/sandbox by default; never let an agent touch live billing without a person approving each action.

No MCP is configured for Doppler (its MCP needs a token that exposes every secret to the agent; use the CLI), Meta, Google, OpenAI, Groq or ElevenLabs (use their dashboards and our own code paths).

## CLIs

| CLI | Install (Windows) | Sign in | Typical use |
|---|---|---|---|
| Doppler | `winget install --id Doppler.doppler -e` | `doppler login` (Git Bash: `doppler login --scope C:/`) | `npm run env:pull`, `doppler secrets -p dealdock -c prd_api --only-names` |
| Railway | `npm i -g @railway/cli` | `railway login` | `railway logs`, `railway variables` |
| Vercel | `npm i -g vercel` | `vercel login` | `vercel logs`, `vercel env ls` |
| Sentry | `curl -fsSL https://cli.sentry.dev/install \| bash` | `sentry auth login` | `sentry issue list`, `sentry project list` |
| GitHub | `winget install --id GitHub.cli` | `gh auth login` | PRs, Actions |
| cloudflared | `winget install --id Cloudflare.cloudflared` | `cloudflared tunnel login` | The `api-dev.dealdock.io` webhook tunnel ([local-sandbox.md](local-sandbox.md)) |

A tool installed with winget lands on the user PATH; terminals opened before the install don't see it until they restart.

## Services and their keys

| Service | Runs / provides | Keys (Doppler) |
|---|---|---|
| Railway | API, worker, Postgres, Redis | `DATABASE_URL`, `REDIS_URL` are Railway reference variables, not in Doppler |
| Vercel | Web (`app.dealdock.io`) | `prd_web` synced to Vercel |
| Clerk | Sign-in, organizations, seats | `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` |
| Meta | Instagram Graph API, webhooks | `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `META_LOGIN_CONFIG_ID` (API only) |
| Google | Gmail channel | `GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI`, `GMAIL_PUBSUB_*` (API only) |
| OpenAI / Groq | Classification and drafting | `OPENAI_API_KEY`, `GROQ_API_KEY`, `AI_PROVIDER`, `AI_FALLBACK_PROVIDER` |
| Razorpay | INR billing | `RAZORPAY_*` |
| Paddle | Non-INR billing (merchant of record) | `PADDLE_*`, `NEXT_PUBLIC_PADDLE_*` |
| ElevenLabs | Voice-note transcription, cloned voice | `SPEECH_PROVIDER`, `ELEVENLABS_*` |
| Sentry | Errors and traces: web → API → outbox → worker | `SENTRY_DSN` + `SENTRY_ENVIRONMENT` (api, worker), `NEXT_PUBLIC_SENTRY_DSN` + `NEXT_PUBLIC_SENTRY_ENVIRONMENT` (web), `SENTRY_AUTH_TOKEN` (web build, source maps) |
| PostHog | Product analytics (web only) | `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` |
| UptimeRobot | Uptime of `app.dealdock.io` and `api.dealdock.io/ready` | none (dashboard only) |

## Monitoring rules

- **Nothing sends without its key.** No DSN or PostHog key means monitoring is off; tests and local runs without Doppler send nothing.
- **No DM text, no secret link tokens.** Sentry collects no bodies, headers (beyond user agent and content type), query strings, database values, AI prompts/replies or job arguments (`MONITORING_DATA_COLLECTION` in `packages/core/src/observability.ts`), and `scrubEvent` strips messages and redacts `/rates/<token>`, `/public/rate-cards/<token>` and `/webhooks/leads/<token>` before anything leaves. PostHog masks all text, inputs and attributes, redacts the same paths, and never starts on `/rates` or `/pay`. Sentry Session Replay is off.
- **One trace end to end.** The browser sends trace headers to the API only; outbox rows carry the trace to the worker (`packages/db/src/outbox-trace.ts`); BullMQ jobs carry it from there (`bullmqOptions()`). API log lines carry `trace_id`.
- **Alerts (Sentry workflows, org `delta-3o`):** `BillingNeedsManualCheck` emails the `delta` team on every occurrence, at most every 5 minutes (worker project). Create and edit alerts with `sentry alert issues …`; the old `/projects/…/rules/` API no longer exists.
- **Cron monitors:** `graph-backfill` (API, 15 min) and `nudge-tick` (worker, 30 min). Sentry's free plan includes one monitor; each extra costs about $0.78/month, so add more only where a missed run matters.
