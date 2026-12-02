begin;
alter table public.seriler add column if not exists silindi_at timestamptz,add column if not exists silinmeden_once_yayin_durumu text;
alter table public.bolumler add column if not exists silindi_at timestamptz,add column if not exists silinmeden_once_yayin_durumu text;
create index if not exists seriler_trash_idx on public.seriler(silindi_at) where silindi_at is not null;
create index if not exists bolumler_trash_idx on public.bolumler(silindi_at) where silindi_at is not null;

-- Keep the existing admin boundary; public readers cannot access trashed content or its children.
drop policy if exists "seriler published read" on public.seriler;
create policy "seriler published read" on public.seriler for select to anon,authenticated using(
 public.is_admin_user() or (silindi_at is null and (yayin_durumu='yayinda' or (yayin_durumu='planlandi' and yayin_tarihi<=now())))
);
drop policy if exists "bolumler published read" on public.bolumler;
create policy "bolumler published read" on public.bolumler for select to anon,authenticated using(
 public.is_admin_user() or (silindi_at is null and (yayin_durumu='yayinda' or (yayin_durumu='planlandi' and yayin_tarihi<=now()))
 and exists(select 1 from public.seriler s where s.id=bolumler.seri_id and s.silindi_at is null))
);

create or replace function public.admin_content_trash_v1(p_kind text,p_id uuid,p_action text)
returns void language plpgsql security invoker set search_path='' as $$
declare s public.seriler;b public.bolumler;linked jsonb;restore boolean;sid uuid;slug text;num integer;
begin
 if not public.is_admin_user() then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 if p_kind is null or p_action is null or p_kind not in ('series','chapter') or p_action not in ('trash','restore') or p_id is null then raise exception 'INVALID_TRASH_ACTION';end if;
 restore:=p_action='restore';
 if p_kind='series' then
  select * into s from public.seriler where id=p_id for update;
  if not found then raise exception 'SERIES_NOT_FOUND';end if;
  sid:=s.id;slug:=s.slug;
  if (restore and s.silindi_at is null) or (not restore and s.silindi_at is not null) then return;end if;
  update public.seriler set silindi_at=case when restore then null else now() end,
   yayin_durumu=case when restore then coalesce(s.silinmeden_once_yayin_durumu,'taslak') else 'taslak' end,
   silinmeden_once_yayin_durumu=case when restore then null else s.yayin_durumu end where id=p_id;
 else
  -- Parent first, matching chapter saves and preventing concurrent parent removal during restore.
  select seri_id into sid from public.bolumler where id=p_id;
  if not found then raise exception 'CHAPTER_NOT_FOUND';end if;
  select * into s from public.seriler where id=sid for update;
  select * into b from public.bolumler where id=p_id for update;
  if s.silindi_at is not null then raise exception 'RESTORE_SERIES_FIRST';end if;
  slug:=s.slug;num:=b.sayi;
  if (restore and b.silindi_at is null) or (not restore and b.silindi_at is not null) then return;end if;
  update public.bolumler set silindi_at=case when restore then null else now() end,
   yayin_durumu=case when restore then coalesce(b.silinmeden_once_yayin_durumu,'taslak') else 'taslak' end,
   silinmeden_once_yayin_durumu=case when restore then null else b.yayin_durumu end where id=p_id;
 end if;
 -- Keep slider records recoverable; do not remove artwork or other custom settings.
 select deger::jsonb into linked from public.site_ayarlari where anahtar='anasayfa_hero_slider' for update;
 if jsonb_typeof(linked)='array' then
  update public.site_ayarlari set deger=(
   select coalesce(jsonb_agg(case
    when restore and value->>'cop_kutusu_id'=p_id::text and value->>'cop_kutusu_kind'=p_kind then
      (value-array['cop_kutusu_id','cop_kutusu_kind','cop_kutusu_once_aktif'])||jsonb_build_object('aktif',coalesce((value->>'cop_kutusu_once_aktif')::boolean,true))
    when not restore and not (value ? 'cop_kutusu_id') and (
      (p_kind='series' and (value->>'seri_id'=sid::text or value->>'buton1_link'='/seri/'||slug or value->>'buton1_link' like '/oku/'||slug||'/%')) or
      (p_kind='chapter' and (value->>'bolum_id'=p_id::text or value->>'buton1_link'='/oku/'||slug||'/'||num::text))
    ) then value||jsonb_build_object('aktif',false,'cop_kutusu_id',p_id,'cop_kutusu_kind',p_kind,'cop_kutusu_once_aktif',coalesce((value->>'aktif')::boolean,true))
    else value end order by n),'[]'::jsonb) from jsonb_array_elements(linked) with ordinality t(value,n)
  ),guncellendi_at=now() where anahtar='anasayfa_hero_slider';
 end if;
end $$;
revoke all on function public.admin_content_trash_v1(text,uuid,text) from public,anon;
grant execute on function public.admin_content_trash_v1(text,uuid,text) to authenticated;

create or replace function public.admin_content_trash_list_v1()
returns table(kind text,id uuid,series_id uuid,title text,cover text,deleted_at timestamptz,chapter_count bigint)
language plpgsql stable security invoker set search_path='' as $$
begin
 if not public.is_admin_user() then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 return query select 'series'::text,s.id,s.id,s.baslik::text,s.kapak_url::text,s.silindi_at,(select count(*) from public.bolumler b where b.seri_id=s.id) from public.seriler s where s.silindi_at is not null
 union all select 'chapter'::text,b.id,b.seri_id,coalesce(b.baslik,s.baslik||' #'||b.sayi::text)::text,coalesce(b.kapak_url,s.kapak_url)::text,b.silindi_at,0::bigint from public.bolumler b join public.seriler s on s.id=b.seri_id where b.silindi_at is not null and s.silindi_at is null;
end $$;
revoke all on function public.admin_content_trash_list_v1() from public,anon;
grant execute on function public.admin_content_trash_list_v1() to authenticated;
do $patch$ declare f text;begin
 if to_regprocedure('public.public_series_chapters_v1(uuid)') is not null then
  f:=pg_get_functiondef('public.public_series_chapters_v1(uuid)'::regprocedure);
  if strpos(f,'b.silindi_at')=0 then
   f:=replace(f,'where b.seri_id=p_series_id','where b.seri_id=p_series_id and b.silindi_at is null and s.silindi_at is null');
   if strpos(f,'b.silindi_at')=0 then raise exception 'LISTING_PATCH_MISMATCH';end if;
   execute f;
  end if;
 end if;
end $patch$;
commit;
