begin;

create or replace function public.admin_save_chapter_v1(
  p_id uuid, p_chapter jsonb, p_pages text[]
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v public.bolumler;
  v_id uuid;
  v_series public.seriler;
begin
  if not public.is_admin_user() then raise exception 'ADMIN_REQUIRED' using errcode = '42501'; end if;
  v := jsonb_populate_record(null::public.bolumler, p_chapter);
  if v.seri_id is null or v.sayi is null or v.sayi < 1 or nullif(btrim(v.baslik), '') is null then
    raise exception 'INVALID_CHAPTER';
  end if;
  if p_pages is null or cardinality(p_pages) > 300 or exists (
    select 1 from unnest(p_pages) as image(url) where url is null or url !~ '^https://'
  ) then
    raise exception 'INVALID_PAGES';
  end if;
  if v.yayin_durumu is null or v.yayin_durumu not in ('taslak', 'planlandi', 'yayinda') then
    raise exception 'INVALID_PUBLICATION_STATUS';
  end if;
  if v.yayin_durumu = 'planlandi' and (v.yayin_tarihi is null or v.yayin_tarihi <= now()) then
    raise exception 'INVALID_SCHEDULE';
  elsif v.yayin_durumu = 'taslak' then
    v.yayin_tarihi := null;
  elsif v.yayin_durumu = 'yayinda' then
    v.yayin_tarihi := least(coalesce(v.yayin_tarihi, now()), now());
  end if;
  -- Serialize saves for this series so two admin tabs cannot create the same chapter.
  select * into v_series from public.seriler where id=v.seri_id for update;
  if not found then raise exception 'SERIES_NOT_FOUND'; end if;
  if v.yayin_durumu <> 'taslak' and (
    v_series.yayin_durumu = 'taslak' or
    (v_series.yayin_durumu = 'planlandi' and (v_series.yayin_tarihi is null or v_series.yayin_tarihi > v.yayin_tarihi))
  ) then
    raise exception 'SERIES_NOT_PUBLISHED';
  end if;
  if exists (
    select 1 from public.bolumler b where b.seri_id=v.seri_id and b.sayi=v.sayi and b.id is distinct from p_id
  ) then raise exception 'DUPLICATE_CHAPTER'; end if;
  if p_id is null then
    insert into public.bolumler
      (seri_id,sayi,baslik,kapak_url,drive_link,indirme_link,pdf_indirme_link,cbr_indirme_link,cevirmen_id,balonlama_id,grafik_id,yayin_durumu,yayin_tarihi)
    values
      (v.seri_id,v.sayi,v.baslik,v.kapak_url,v.drive_link,v.indirme_link,v.pdf_indirme_link,v.cbr_indirme_link,v.cevirmen_id,v.balonlama_id,v.grafik_id,v.yayin_durumu,v.yayin_tarihi)
    returning id into v_id;
  else
    update public.bolumler as b
      set sayi=v.sayi,baslik=v.baslik,kapak_url=v.kapak_url,drive_link=v.drive_link,
          indirme_link=v.indirme_link,pdf_indirme_link=v.pdf_indirme_link,cbr_indirme_link=v.cbr_indirme_link,
          cevirmen_id=v.cevirmen_id,balonlama_id=v.balonlama_id,grafik_id=v.grafik_id,yayin_durumu=v.yayin_durumu,yayin_tarihi=v.yayin_tarihi
      where b.id=p_id and b.seri_id=v.seri_id returning b.id into v_id;
  end if;
  if v_id is null then raise exception 'CHAPTER_NOT_FOUND'; end if;
  insert into public.bolum_sayfalari (bolum_id,sira,gorsel_url)
    select v_id, position::integer, url from unnest(p_pages) with ordinality as image(url,position)
    on conflict (bolum_id,sira) do update set gorsel_url=excluded.gorsel_url;
  delete from public.bolum_sayfalari where bolum_id=v_id and sira > cardinality(p_pages);
  if (select count(*) from public.bolum_sayfalari where bolum_id=v_id) <> cardinality(p_pages) then
    raise exception 'PAGE_COUNT_MISMATCH';
  end if;
  perform public.admin_sync_hero_v1(v.seri_id,v_id,coalesce((p_chapter->>'hero_slider')::boolean,false));
  return v_id;
end;
$$;
revoke all on function public.admin_save_chapter_v1(uuid,jsonb,text[]) from public, anon;
grant execute on function public.admin_save_chapter_v1(uuid,jsonb,text[]) to authenticated;
create or replace function public.admin_publish_workspace_ready_v1()
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select public.is_admin_user()
    and to_regprocedure('public.admin_save_series_v1(uuid,jsonb,jsonb,jsonb,text)') is not null
    and to_regprocedure('public.admin_save_chapter_v1(uuid,jsonb,text[])') is not null;
$$;
revoke all on function public.admin_publish_workspace_ready_v1() from public, anon;
grant execute on function public.admin_publish_workspace_ready_v1() to authenticated;
commit;
