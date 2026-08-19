# AI Personal Finance Agent

Categorize bank transactions, detect recurring bills, forecast cash flow — and **cite the source transactions behind every number**.

Built with **Next.js 16 (App Router, TypeScript) + PostgreSQL + Plaid Sandbox + Ollama (optional, local LLM)**.

## Why this exists

Most finance dashboards show you a total and ask you to trust it. This one makes every derived
number explainable: each category total, detected bill, and forecast point links to the exact
underlying transactions through a collapsible **Sources ▾** panel. That's the core differentiator,
baked into the data model — not bolted on.

## Features

- **Transaction categorization** — deterministic rule engine (default, zero API keys) with optional local-LLM (Ollama) enrichment.
- **Recurring bill detection** — clusters expenses by merchant + stable amount + interval, and shows the transactions that prove the recurrence.
- **Cash-flow forecast** — projects daily balance from latest balances, upcoming bills, and recurring income, with a per-point rationale.
- **Cited sources** — every aggregate links to its source rows. No black boxes.
- **Calm, crafted UI** — dark ledger-style dashboard; anime.js drives restrained count-up stats and staggered section reveals (disabled under `prefers-reduced-motion`).

## Architecture

```
prisma/schema.prisma   data model; every derived row stores method + rationale + sourceTxnIds (jsonb)
prisma/seed.ts         synthetic, Plaid-shaped demo data (no Plaid key required)
src/lib/categorize.ts  rule engine + optional Ollama enrichment
src/lib/bills.ts       recurring-bill detection
src/lib/forecast.ts    cash-flow projection
src/lib/sync.ts        idempotent upsert (Plaid if configured, else seed)
src/app/api/*          route handlers (all force-dynamic)
src/app/page.tsx       dashboard
src/components/Sources.tsx  citation UI
src/lib/useCountUp.ts, useStaggerReveal.ts  anime.js UI motion
```

## Prerequisites

- **Node 22+**
- **PostgreSQL 14+** (or use the bundled `start-finance.bat` launcher — see below)
- **Ollama** (optional) — only needed for LLM-based categorization; the app runs fully on the rule engine without it.

## Quick start (Windows, one click)

The repo ships a launcher that boots everything locally:

```bat
start-finance.bat    :: starts PostgreSQL (5440) + Ollama (if present) + Next.js dev server
stop-finance.bat     :: stops PostgreSQL
```

`start-finance.bat` auto-detects node from the Hermes-installed location and starts its own
PostgreSQL cluster on port 5440 (trust auth) so nothing needs admin rights or Docker.

## Manual setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (copy the example — defaults already point at local PG 5440)
cp .env.example .env

# 3. Start PostgreSQL and create the database + schema
#    If you have a global Postgres, point DATABASE_URL at it and run:
npx prisma migrate dev --name init
#    Or use the bundled launcher (start-finance.bat) which manages its own cluster.

# 4. Load demo data (synthetic, Plaid-shaped — no Plaid key needed)
npm run seed

# 5. (Optional) Start Ollama for LLM categorization
ollama serve
ollama pull llama3.2:3b

# 6. Run
npm run dev          # http://localhost:3000
```

> **Where do the numbers come from?** Out of the box, `npm run seed` generates ~90 days of realistic
> transactions into your local Postgres. They flow through the *exact same* categorization → bills →
> forecast pipeline real Plaid data would. To use real data instead, add Plaid keys (below) — no code
> changes needed.

## Using Plaid (real or sandbox banks)

1. Get free **Sandbox** keys at https://dashboard.plaid.com/ (Sandbox tier — no real bank required).
2. Put `PLAID_CLIENT_ID` + `PLAID_SECRET` in `.env`.
3. Generate `PLAID_TOKEN_KEY` (32 bytes hex):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Click **Run pipeline** in the UI to ingest via Plaid. The `/api/plaid/*` routes and
   `src/lib/sync.ts` already handle the exchange; the seed path remains the default demo when keys are absent.

## Scripts

```bash
npm run dev        # dev server (http://localhost:3000)
npm run build      # production build
npm start          # serve production build
npm test           # vitest unit tests (categorize / bills / forecast heuristics)
npm run seed       # load synthetic demo data
npm run lint       # eslint
```

## Notes

- Demo auth is a single hard-coded user (`DEMO_USER_EMAIL`). **Add real auth before any deployment.**
- Plaid access tokens are encrypted at rest (AES-256-GCM) via `PLAID_TOKEN_KEY`.
- The forecast uses a trailing-average baseline; swap in a learned model later if desired.
- The UI motion is intentionally restrained (no bounce/glow). Reduced-motion users get instant rendering.

## License

MIT — see `LICENSE` (add one before publishing if you want explicit terms).
