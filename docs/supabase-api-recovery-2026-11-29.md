# Supabase Data API recovery — 2026-11-29

Deployment of chapter-card counter cleanup was blocked by Supabase timeouts in `konsey_preview_revision`. Catalog requests also timed out; the project dashboard reported Database, PostgREST, Auth and Storage unhealthy. A database-only reboot and a full project restart were attempted. PostgreSQL subsequently answered `SELECT 1`; connection inspection showed no blocked queries or connection exhaustion.

PostgREST logs identified repeated SQLSTATE 57014 while querying role settings/schema cache, followed by PGRST002. The exposed schemas public, graphql_public and extensions all existed. A schema reload alone did not restore API access. The authenticator role had `statement_timeout=8s`.

Applied `supabase/postgrest_schema_cache_timeout.sql` to allow 30 seconds for internal API work and reload PostgREST configuration/schema. The public revision check then succeeded with revision 772. This does not change grants, RLS, user roles, credentials, paid plans, or Worker deployment validation. Roles without their own timeout can inherit authenticator's new limit. The SQL includes rollback to the former 8-second value.

References:
- https://supabase.com/docs/guides/database/postgres/timeouts
- https://supabase.com/kb/troubleshooting/refresh-postgrest-schema
