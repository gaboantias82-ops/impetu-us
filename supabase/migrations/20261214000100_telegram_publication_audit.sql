-- IMPETU-019 · Registro seguro de publicaciones oficiales en Telegram
-- Esta migración se prepara en GitHub; no se aplica a ningún proyecto todavía.
create table if not exists public.telegram_publication_log (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('payments','community','news')),
  message_text text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft','publishing','published','failed','uncertain')),
  idempotency_key text not null unique,
  telegram_message_id bigint,
  telegram_chat_id text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  error_code text,
  error_message text,
  constraint telegram_publication_message_length check (char_length(message_text) between 1 and 4096)
);
create index if not exists telegram_publication_log_created_at_idx
  on public.telegram_publication_log (created_at desc);
create index if not exists telegram_publication_log_status_idx
  on public.telegram_publication_log (status, created_at desc);
alter table public.telegram_publication_log enable row level security;
revoke all on table public.telegram_publication_log from anon, authenticated;
grant all on table public.telegram_publication_log to service_role;
comment on table public.telegram_publication_log is
  'Auditoría y control de publicaciones manuales autorizadas en canales oficiales de ÍMPETU US.';
