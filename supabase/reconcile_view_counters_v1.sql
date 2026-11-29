-- Run only AFTER the atomic view API deployment has completed and old requests have drained.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
lock table public.seri_goruntuleme_kayitlari,public.seriler,public.bolum_goruntuleme_kayitlari,public.bolumler in share row exclusive mode;
insert into konsey_gecis_yedek.view_tracking_v1(snapshot_key,payload)
select 'before-view-reconciliation-2026-11-29',jsonb_build_object(
 'series',(select jsonb_agg(jsonb_build_object('id',id,'views',goruntuleme_sayisi)) from public.seriler),
 'chapters',(select jsonb_agg(jsonb_build_object('id',id,'views',goruntuleme_sayisi)) from public.bolumler)
) on conflict(snapshot_key) do nothing;
-- Never lower existing totals or replace historical baselines with a smaller log count.
with logged as (select seri_id,count(*)::integer as views from public.seri_goruntuleme_kayitlari group by seri_id)
update public.seriler s set goruntuleme_sayisi=l.views from logged l where s.id=l.seri_id and coalesce(s.goruntuleme_sayisi,0)<l.views;
with logged as (select bolum_id,count(*)::integer as views from public.bolum_goruntuleme_kayitlari group by bolum_id)
update public.bolumler b set goruntuleme_sayisi=l.views from logged l where b.id=l.bolum_id and coalesce(b.goruntuleme_sayisi,0)<l.views;
commit;
