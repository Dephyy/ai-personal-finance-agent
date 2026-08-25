# Deploying AI Personal Finance Agent

You deploy it yourself — this guide sets up the artifacts only.

## Option A — Docker (recommended for prod)

1. Create a `.env` (copy `.env.example`) and set real values:
   - `AUTH_SECRET` — `openssl rand -base64 32`
   - `PLAID_TOKEN_KEY` — `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
   - `DATABASE_URL`, `PLAID_CLIENT_ID`, `PLAID_SECRET` as needed
2. `docker compose up -d --build`
3. App on `http://localhost:3000`. Postgres runs inside the compose stack
   (port 5440→5432). Migrations run automatically on container start
   (`prisma migrate deploy`).

First user registers via the login screen — accounts are local.

## Option B — Node + your own Postgres

1. `npm ci`
2. `npx prisma migrate deploy`
3. `npm run build && npm run start`
4. Point `DATABASE_URL` + `AUTH_SECRET` at your Postgres.

## Environment (required in prod)
- `DATABASE_URL` — Postgres connection string
- `AUTH_SECRET` — session signing secret (>=16 chars)
- `PLAID_TOKEN_KEY` — 32-byte hex; encrypts stored Plaid tokens
- `PLAID_CLIENT_ID` / `PLAID_SECRET` — only if using real Plaid

## Notes
- Demo auth is gone: every user has a password (bcrypt). Sessions are JWT
  httpOnly cookies (7-day expiry).
- `start-finance.bat` / `stop-finance.bat` are **local-dev only** (they manage a
  user-space Postgres cluster on port 5440). Do not use them in production.
- Build as non-root where possible; set `NODE_ENV=production`.
