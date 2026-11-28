-- Recovery applied 2026-11-29: PostgREST repeatedly failed schema-cache loading
-- with SQLSTATE 57014 and PGRST002 under authenticator's 8s timeout.
-- Anon/authenticated role request limits and all grants/RLS stay intact.
ALTER ROLE authenticator SET statement_timeout = '30s';
NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
-- Rollback if needed:
-- ALTER ROLE authenticator SET statement_timeout = '8s';
-- NOTIFY pgrst, 'reload config';
