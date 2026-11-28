begin;
-- Called inside the save RPC transaction. Stable IDs prevent duplicate slides on edits.
create or replace function public.admin_sync_hero_v1(p_series uuid,p_chapter uuid,p_add boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare
  s public.seriler; b public.bolumler; slides jsonb; entry jsonb; key text;
  publication text; available timestamptz; banner text;
begin
  if not public.is_admin_user() then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
  select * into s from public.seriler where id=p_series;
  if not found then raise exception 'SERIES_NOT_FOUND'; end if;
  if p_chapter is not null then
    select * into b from public.bolumler where id=p_chapter and seri_id=p_series;
    if not found then raise exception 'CHAPTER_NOT_FOUND'; end if;
  end if;
  key := case when p_chapter is null then 'series-'||p_series::text else 'chapter-'||p_chapter::text end;
  -- Lock settings even when no slide exists yet; independent saves cannot overwrite each other.
  insert into public.site_ayarlari(anahtar,deger,guncellendi_at) values('anasayfa_hero_slider','[]',now()) on conflict(anahtar) do nothing;
  select deger::jsonb into slides from public.site_ayarlari where anahtar='anasayfa_hero_slider' for update;
  if jsonb_typeof(slides) is distinct from 'array' then raise exception 'INVALID_SLIDER_SETTINGS'; end if;
  select value into entry from jsonb_array_elements(slides) where value->>'id'=key limit 1;
  if entry is null and not coalesce(p_add,false) then return; end if;
  publication := case when p_chapter is null then s.yayin_durumu else b.yayin_durumu end;
  available := case when p_chapter is null then s.yayin_tarihi else b.yayin_tarihi end;
  select deger::jsonb -> s.id::text ->> 'arka_plan_url' into banner from public.site_ayarlari where anahtar='seri_detay_vitrin';
  if entry is null then
    entry := jsonb_build_object('id',key,'seri_id',s.id,'bolum_id',p_chapter,'baslik',case when p_chapter is null then s.baslik else b.baslik end,
      'aciklama',s.ozet,'kapak_url',coalesce(b.kapak_url,s.kapak_url),'arka_plan_url',coalesce(banner,s.arkaplan_url,s.kapak_url),
      'kategori_etiket',(select isim from public.kategoriler where id=s.kategori_id),'durum',s.durum,
      'buton1_metin',case when p_chapter is null then 'İncele →' else 'Şimdi Oku →' end,
      'buton1_link',case when p_chapter is null then '/seri/'||s.slug else '/oku/'||s.slug||'/'||b.sayi::text end);
    slides := slides || jsonb_build_array(entry);
  end if;
  -- Keep custom artwork/text and chosen order; synchronize only publication eligibility.
  select coalesce(jsonb_agg(case when value->>'id'=key then value || jsonb_build_object('aktif',publication<>'taslak','baslangic_tarihi',available) else value end order by n),'[]')
    into slides from jsonb_array_elements(slides) with ordinality t(value,n);
  update public.site_ayarlari set deger=slides,guncellendi_at=now() where anahtar='anasayfa_hero_slider';
end $$;
revoke all on function public.admin_sync_hero_v1(uuid,uuid,boolean) from public,anon;
grant execute on function public.admin_sync_hero_v1(uuid,uuid,boolean) to authenticated;
commit;
