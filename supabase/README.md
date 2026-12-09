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
