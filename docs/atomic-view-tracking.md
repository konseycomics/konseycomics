# Atomic view tracking and counter reconciliation

1. Apply `supabase/atomic_view_tracking_v1.sql`. It saves existing counters and daily records in the private `konsey_gecis_yedek.view_tracking_v1` table before installing a service-role-only RPC. Existing API handlers keep working during this preparatory migration.
2. Deploy the series/chapter view API changes. Log insertion and counter increment now succeed or roll back together. Duplicate daily IP requests return `counted:false`. Increments use `counter=counter+1` under PostgreSQL row locks, preserving simultaneous visitors.
3. After deployment and in-flight old handlers have drained, apply `supabase/reconcile_view_counters_v1.sql`. It backs up pre-repair totals and raises undercounted counters to the available daily-record count. Existing higher totals are never reduced. Table locks prevent races with the new writer; a lock timeout aborts the repair safely.

Daily IP deduplication, Turkey date boundaries, and the existing chapter timer stay unchanged. This repairs only evidence present in stored records; it does not reconstruct missing pre-April statistics or relabel current totals.

The backup is private and inside the existing database. It protects against logical counter changes, not whole-project loss; it is not an independent off-site database backup. No credentials or record contents are committed to Git.

Do not roll back the API to the old read-then-write implementation after reconciliation; that would reintroduce lost increments. The new RPC is safe to keep if the UI needs rollback.
