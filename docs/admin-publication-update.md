# Admin publication update — 2026-11-29

Apply in order (all additive/replacement SQL; preserve existing content):

1. `supabase/admin_publication_tools_v1.sql`
2. `supabase/admin_save_series_v1.sql`
3. `supabase/admin_save_chapter_v1.sql`
4. `supabase/admin_activity_v1.sql` (requires existing team tasks migration).

The save RPCs atomically update the content and opt-in hero slide. Generated slides have stable series/chapter IDs, remain inactive for drafts, and use the content publication time for scheduled visibility. Editing a generated slide preserves its artwork, text, and position. An existing generated slide's publication eligibility is synchronized even when the opt-in checkbox is unchecked. The checkbox does not delete existing slides.

Series lifecycle and publication are separate. A chapter cannot precede its parent series. The first chapter can copy the scheduled series publication time. Scheduled series appear alongside chapters under Planlananlar.

Admin activity begins after migration; historical actors are not inferred. Only authenticated admin edits are recorded. The log stores identity, entity, label, operation, and timestamp, without full record snapshots. Read-counter-only updates are omitted. Admin-only RLS protects log reads; clients cannot insert/update/delete log rows directly.

Library counters use existing `goruntuleme_sayisi` and completed reader-event records. Account registration summaries use `profiller.created_at`, Europe/Istanbul calendar days, Monday-start weeks, and calendar months.
