begin;
-- Only URL tombstones and a retryable media cleanup queue survive permanent removal.
create table if not exists public.removed_content_paths(path text primary key, prefix boolean not null default false);
alter table public.removed_content_paths enable row level security;
revoke all on public.removed_content_paths from anon,authenticated;
create table if not exists public.content_media_cleanup(id uuid primary key default gen_random_uuid(),urls jsonb not null,created_at timestamptz not null default now());
alter table public.content_media_cleanup enable row level security;
revoke all on public.content_media_cleanup from anon,authenticated;
grant all on public.content_media_cleanup,public.removed_content_paths to service_role;

create or replace function public.public_content_removed_v1(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.removed_content_paths r where p_path=r.path or (r.prefix and left(p_path,length(r.path))=r.path));
$$;
revoke all on function public.public_content_removed_v1(text) from public;
grant execute on function public.public_content_removed_v1(text) to anon,authenticated;

create or replace function public.admin_content_purge_v1(p_kind text,p_id uuid,p_confirmation text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.seriler;b public.bolumler;ids uuid[];urls jsonb;job uuid;v jsonb;entry record;title text;
begin
 if not public.is_admin_user() then raise exception 'ADMIN_REQUIRED' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('series','chapter') or p_id is null then raise exception 'INVALID_PURGE_ACTION';end if;
 if p_kind='series' then
  select * into s from public.seriler where id=p_id for update;
  if not found then raise exception 'CONTENT_NOT_FOUND';end if;
  if s.silindi_at is null then raise exception 'TRASH_REQUIRED';end if;
  title:=s.baslik;
  perform 1 from public.bolumler where seri_id=s.id for update;
  select coalesce(array_agg(id),'{}') into ids from public.bolumler where seri_id=s.id;
 else
  select * into b from public.bolumler where id=p_id;
  if not found then raise exception 'CONTENT_NOT_FOUND';end if;
  select * into s from public.seriler where id=b.seri_id for update;
  select * into b from public.bolumler where id=p_id for update;
  if b.silindi_at is null or s.silindi_at is not null then raise exception 'TRASH_REQUIRED';end if;
  title:=coalesce(b.baslik,s.baslik||' #'||b.sayi::text);ids:=array[b.id];
 end if;
 if p_confirmation is distinct from title then raise exception 'CONFIRMATION_MISMATCH';end if;
 select coalesce(jsonb_agg(distinct u),'[]') into urls from (
  select kapak_url u from public.bolumler where id=any(ids)
  union select gorsel_url from public.bolum_sayfalari where bolum_id=any(ids)
  union select s.kapak_url where p_kind='series'
  union select s.arkaplan_url where p_kind='series'
 ) q where u is not null and u<>'';
 -- Remove all linked slider records, retaining unrelated slides and their order.
 select deger::jsonb into v from public.site_ayarlari where anahtar='anasayfa_hero_slider' for update;
 if jsonb_typeof(v)='array' then
  for entry in select value from jsonb_array_elements(v) where
   value->>'bolum_id'=any(ids::text[]) or value->>'cop_kutusu_id'=p_id::text or
   (p_kind='series' and (value->>'seri_id'=s.id::text or value->>'buton1_link'='/seri/'||s.slug or starts_with(value->>'buton1_link','/oku/'||s.slug||'/'))) or
   (p_kind='chapter' and value->>'buton1_link'='/oku/'||s.slug||'/'||b.sayi::text)
  loop
   urls:=urls||jsonb_build_array(entry.value->>'kapak_url',entry.value->>'arka_plan_url',entry.value->>'arkaplan_url');
  end loop;
  update public.site_ayarlari set deger=(select coalesce(jsonb_agg(value order by n),'[]') from jsonb_array_elements(v) with ordinality t(value,n) where not coalesce(
   value->>'bolum_id'=any(ids::text[]) or value->>'cop_kutusu_id'=p_id::text or
   (p_kind='series' and (value->>'seri_id'=s.id::text or value->>'buton1_link'='/seri/'||s.slug or starts_with(value->>'buton1_link','/oku/'||s.slug||'/'))) or
   (p_kind='chapter' and value->>'buton1_link'='/oku/'||s.slug||'/'||b.sayi::text),false)),guncellendi_at=now() where anahtar='anasayfa_hero_slider';
 end if;
 if p_kind='series' then
  select deger::jsonb into v from public.site_ayarlari where anahtar='seri_detay_vitrin' for update;
  urls:=urls||jsonb_build_array(v->s.id::text->>'arka_plan_url');
  update public.site_ayarlari set deger=deger::jsonb-s.id::text,guncellendi_at=now() where anahtar='seri_detay_vitrin';
  insert into public.removed_content_paths values('/seri/'||s.slug,false),('/oku/'||s.slug||'/',true) on conflict do nothing;
  delete from public.unvan_tanimlari where seri_id=s.id;
  delete from public.unvan_olay_loglari where seri_id=s.id;
 else
  insert into public.removed_content_paths values('/oku/'||s.slug||'/'||b.sayi::text,false) on conflict do nothing;
 end if;
 delete from public.unvan_olay_loglari where bolum_id=any(ids);
 delete from public.instagram_gonderileri where bolum_id=any(ids);
 delete from public.bolumler where id=any(ids);
 if p_kind='series' then delete from public.seriler where id=s.id;end if;
 -- Keep visit/XP totals, but remove content-specific addresses and source IDs.
 update public.ziyaretler set sayfa='/kaldirilan-icerik' where (p_kind='series' and (split_part(sayfa,'?',1)='/seri/'||s.slug or starts_with(sayfa,'/oku/'||s.slug||'/'))) or (p_kind='chapter' and split_part(sayfa,'?',1)='/oku/'||s.slug||'/'||b.sayi::text);
 update public.xp_kazanimlari set kaynak='removed:'||id::text where kaynak=s.id::text and p_kind='series' or exists(select 1 from unnest(ids) i where strpos(kaynak,i::text)>0);
 update public.admin_activity set record_id=null,label='Kalıcı olarak silinen içerik' where (entity='seriler' and p_kind='series' and record_id=s.id::text) or (entity='bolumler' and record_id=any(ids::text[]));
 -- Do not erase files still referenced by other content or custom site settings.
 select coalesce(jsonb_agg(distinct u),'[]') into urls from jsonb_array_elements_text(urls) t(u) where u is not null and u<>''
 and not exists(select 1 from public.seriler where kapak_url=u or arkaplan_url=u)
 and not exists(select 1 from public.bolumler where kapak_url=u)
 and not exists(select 1 from public.bolum_sayfalari where gorsel_url=u)
 and not exists(select 1 from public.site_ayarlari where strpos(deger::text,u)>0);
 insert into public.content_media_cleanup(urls) values(urls) returning id into job;
 return jsonb_build_object('job_id',job);
end $$;
revoke all on function public.admin_content_purge_v1(text,uuid,text) from public,anon;
grant execute on function public.admin_content_purge_v1(text,uuid,text) to authenticated;
-- Historical paths survive a manual rename. Keep their content gone without a public title.
insert into public.removed_content_paths values('/seri/resurrection-of-magneto',false),('/oku/resurrection-of-magneto/',true) on conflict do nothing;
commit;
