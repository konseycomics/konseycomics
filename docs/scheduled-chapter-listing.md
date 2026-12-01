# Scheduled chapter listing and Hero Slider save isolation

Apply `supabase/public_series_chapters_v1.sql` before deploying. The RPC exposes only listing metadata for published and scheduled chapters of a public series. Draft chapters and private parent series are excluded. Page URLs, download links, and reader content retain their existing RLS protection; no table read policy was broadened.

The series detail page marks future chapters as Planlandı with their Turkey-local publication date/time and renders no reader link for them. First/latest/resume actions use published chapters only. Reader navigation excludes future chapters. Published chapter dates prefer yayin_tarihi over created_at.

Hero Slider now separates active/inactive from publication timing. Its right-side status and left-side badge share the same timing rules. Delete requires inline confirmation, removes only the slider record, and preserves the series/chapter and media files.

Saving order persists saved records in the chosen order without applying unsaved editor fields or unsaved new slides. Saving a selected slide changes only that record and preserves saved order and other slides. Each write retains the existing optimistic concurrency check and independent busy label.

Validated with PostgreSQL-compatible integration tests (public metadata boundary and draft exclusion), isolated admin UI tests (order/edit save separation, planned status, delete), real anonymous local series page (future rows, dates, no links), and direct reader 404 checks. Tests do not delete or edit production slides.
