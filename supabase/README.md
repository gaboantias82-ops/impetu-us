# ÍMPETU US — Supabase foundation

## Migration included
- `supabase/migrations/20261209000100_initial_schema.sql`

## What this migration does
- Creates the first application schema for players, historical snapshots, wallets, append-only ledger entries, game state, missions, deposits, withdrawals, admins, audit logs, campaigns and campaign budgets.
- Enables row-level security on all application tables.
- Gives authenticated players read-only access to their own permitted records and active public mission/campaign data.
- Keeps writes behind trusted server-side operations.
- Adds an idempotent, transaction-safe wallet posting function, executable only by the Supabase service role.
- Prevents updates/deletes to ledger entries; corrections must be compensating entries.

## What it deliberately does NOT do
- Does not import browser localStorage or change the existing game.
- Does not turn legacy balances into withdrawable money.
- Does not issue the 500 US welcome credit.
- Does not authenticate Telegram users.
- Does not publish deposit addresses, verify blockchain transfers, or send payouts.
- Does not create an administrator account or grant anyone an admin role.
- Does not contain API keys, bot tokens, database passwords or wallet secrets.

## Before applying
1. Confirm this is the intended new Supabase project.
2. Take/confirm a database backup (the project currently has no application tables in `public`).
3. Review the SQL in Supabase SQL Editor; do not run it against a production database with existing application data.
4. Apply once, then inspect the created tables, policies and function privileges.
5. Test with separate player and administrator accounts before connecting the Vercel frontend.

## Important implementation notes
- `players.id` is the Supabase Auth user UUID. The future Telegram verification Edge Function must validate Telegram WebApp `initData` server-side, then create/find the Auth user and player record. Never trust `initDataUnsafe` for authentication.
- The first admin must be provisioned through a controlled server-side process after confirming the owner's identity. Do not expose admin role assignment to clients.
- Deposits and withdrawals remain disabled until separate server-side workflows perform verification, balance reservation, approval, audit logging and idempotent ledger postings.
- The wallet balances are cached totals; `ledger_entries` is the accounting history. Do not edit ledger rows.
- Legacy snapshots are evidence/history only. Any later conversion requires a separate explicit review and migration policy.
- The database password and Supabase service-role key must remain private and be stored only in the appropriate Supabase/Vercel secret settings.


## Telegram registration phase (2026-12-09)

The next additive migration is `20261209000300_telegram_registration.sql`. It is specifically written for the legacy-shaped tables currently in this project:
- `players(id, telegram_id bigint, username, display_name, ...)`
- `wallets(player_id, balance_us, ...)`
- `ledger_entries(player_id, amount_us bigint, entry_type, idempotency_key, metadata)`

It validates those columns and stops without modifying data if the actual schema differs. It adds a Supabase Auth link to each player and a service-role-only registration RPC. The RPC creates the wallet if missing and records a one-time 500 US welcome credit with a unique idempotency key. It does not enable withdrawals or deposits.

### Edge Function

Deploy `supabase/functions/telegram-register/index.ts` as the Supabase Edge Function named `telegram-register`. Configure these server-side secrets in the function:
- `TELEGRAM_BOT_TOKEN` — the bot token, never put it in the frontend.
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — server-only; never expose it in browser code.

The function verifies Telegram WebApp `initData` using Telegram's HMAC algorithm and rejects stale or invalid signatures. It creates/finds the linked Supabase Auth user, calls the registration RPC, and returns a one-time magic-link token hash for the browser to exchange for a Supabase session. Because the function authenticates the request by validating Telegram `initData` itself, deploy it with JWT verification disabled for the Edge Function (Dashboard setting **Verify JWT: OFF**); do not disable Telegram signature validation in the code.

### Browser configuration

After deploying the function, fill `supabase-config.js` with the project URL, public anon/publishable key, and function URL. The public key may be used in browser code; the service-role key and bot token must never be placed there.

### Important scope

This first phase verifies the Telegram identity and creates the durable player record plus the one-time 500 US welcome credit. The existing game actions are still labelled/demo-local in `app.js`; they are not yet connected to the server wallet. Do not treat localStorage rewards, purchases, missions, or displayed demo balances as withdrawable funds. The next phase must move each economy-changing action to trusted server-side operations before opening real deposits or withdrawals.
