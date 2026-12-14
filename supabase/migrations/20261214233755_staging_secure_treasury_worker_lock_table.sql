-- Restrict the internal treasury worker lease table to trusted server-side access.
ALTER TABLE public.treasury_worker_locks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.treasury_worker_locks FROM PUBLIC, anon, authenticated;
