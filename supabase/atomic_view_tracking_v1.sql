begin;
create schema if not exists konsey_gecis_yedek;
revoke all on schema konsey_gecis_yedek from public,anon,authenticated;
create table if not exists konsey_gecis_yedek.view_tracking_v1 (
 snapshot_key text primary key, created_at timestamptz not null default now(), payload jsonb not null
);
alter table konsey_gecis_yedek.view_tracking_v1 enable row level security;
revoke all on konsey_gecis_yedek.view_tracking_v1 from public,anon,authenticated;
insert into konsey_gecis_yedek.view_tracking_v1(snapshot_key,payload)
select 'before-atomic-views-2026-11-29',jsonb_build_object(
 'series',(select jsonb_agg(jsonb_build_object('id',id,'title',baslik,'views',goruntuleme_sayisi)) from public.seriler),
 'chapters',(select jsonb_agg(jsonb_build_object('id',id,'series_id',seri_id,'number',sayi,'views',goruntuleme_sayisi)) from public.bolumler),
 'series_logs',(select coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) from public.seri_goruntuleme_kayitlari v),
 'chapter_logs',(select coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) from public.bolum_goruntuleme_kayitlari v)
) on conflict(snapshot_key) do nothing;

create or replace function public.record_content_view_v1(p_kind text,p_content_id uuid,p_ip_hash text,p_day date)
returns boolean language plpgsql security invoker set search_path='' as $$
declare inserted integer;
begin
 if p_content_id is null or p_day is null or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_VIEW'; end if;
 if p_kind='series' then
  insert into public.seri_goruntuleme_kayitlari(seri_id,ip_hash,goruntulenme_gunu)
  values(p_content_id,p_ip_hash,p_day) on conflict(seri_id,ip_hash,goruntulenme_gunu) do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then return false; end if;
  update public.seriler set goruntuleme_sayisi=coalesce(goruntuleme_sayisi,0)+1 where id=p_content_id;
 elsif p_kind='chapter' then
  insert into public.bolum_goruntuleme_kayitlari(bolum_id,ip_hash,goruntulenme_gunu)
  values(p_content_id,p_ip_hash,p_day) on conflict(bolum_id,ip_hash,goruntulenme_gunu) do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then return false; end if;
  update public.bolumler set goruntuleme_sayisi=coalesce(goruntuleme_sayisi,0)+1 where id=p_content_id;
 else raise exception 'INVALID_VIEW_KIND';
 end if;
 return true;
end $$;
revoke all on function public.record_content_view_v1(text,uuid,text,date) from public,anon,authenticated;
grant execute on function public.record_content_view_v1(text,uuid,text,date) to service_role;
commit;
