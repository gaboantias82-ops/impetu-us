-- Allow the authenticated treasury Edge Function (service_role client)
-- to read audit events. Access remains server-side; do not grant anon/authenticated.
GRANT SELECT ON TABLE public.admin_audit_logs TO service_role;
