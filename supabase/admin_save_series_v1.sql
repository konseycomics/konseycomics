begin;

create or replace function public.admin_save_series_v1(
  p_id uuid, p_series jsonb, p_authors jsonb, p_artists jsonb, p_banner text
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v public.seriler;
  v_id uuid;
begin
  if not public.is_admin_user() then raise exception 'ADMIN_REQUIRED' using errcode = '42501'; end if;
  v := jsonb_populate_record(null::public.seriler, p_series);
  if nullif(btrim(v.baslik),'') is null or nullif(btrim(v.slug),'') is null then
    raise exception 'INVALID_SERIES';
  end if;
  if v.yayin_durumu is not null and v.yayin_durumu not in ('taslak','planlandi','yayinda') then raise exception 'INVALID_PUBLICATION_STATUS'; end if;
  if v.yayin_durumu='planlandi' and (v.yayin_tarihi is null or v.yayin_tarihi<=now()) then raise exception 'INVALID_SCHEDULE'; end if;
  if p_id is null then
    insert into public.seriler (baslik,slug,ozet,tur,kategori,kategori_id,durum,kapak_url,turler,yil,one_cikan,yayin_durumu,yayin_tarihi)
    values (v.baslik,v.slug,v.ozet,v.tur,v.kategori,v.kategori_id,v.durum,v.kapak_url,v.turler,v.yil,v.one_cikan,coalesce(v.yayin_durumu,'taslak'),case when v.yayin_durumu='yayinda' then now() when v.yayin_durumu='planlandi' then v.yayin_tarihi end)
    returning id into v_id;
  else
    update public.seriler
    set baslik=v.baslik,slug=v.slug,ozet=v.ozet,tur=v.tur,kategori=v.kategori,kategori_id=v.kategori_id,
        durum=v.durum,kapak_url=v.kapak_url,turler=v.turler,yil=v.yil,one_cikan=v.one_cikan,
        yayin_durumu=coalesce(v.yayin_durumu,yayin_durumu),
        yayin_tarihi=case
          when v.yayin_durumu='taslak' then null
          when v.yayin_durumu='planlandi' then v.yayin_tarihi
          when v.yayin_durumu='yayinda' and yayin_durumu is distinct from 'yayinda' then now()
          else yayin_tarihi
        end
    where id=p_id returning id into v_id;
  end if;
  if v_id is null then raise exception 'SERIES_NOT_FOUND'; end if;
  delete from public.seri_yazarlar where seri_id=v_id;
  insert into public.seri_yazarlar (seri_id,yazar_id)
    select distinct v_id, yazar_id from jsonb_populate_recordset(null::public.seri_yazarlar,p_authors);
  delete from public.seri_cizerler where seri_id=v_id;
  insert into public.seri_cizerler (seri_id,cizer_id)
    select distinct v_id, cizer_id from jsonb_populate_recordset(null::public.seri_cizerler,p_artists);
  if p_banner is not null then
    insert into public.site_ayarlari as settings (anahtar,deger,guncellendi_at)
    values ('seri_detay_vitrin',jsonb_build_object(v_id::text,jsonb_build_object('arka_plan_url',p_banner)),now())
    on conflict (anahtar) do update
      set deger = coalesce(settings.deger::jsonb,'{}'::jsonb) ||
        jsonb_build_object(v_id::text,coalesce(settings.deger::jsonb -> v_id::text,'{}'::jsonb) || jsonb_build_object('arka_plan_url',p_banner)),
          guncellendi_at=now();
  end if;
  perform public.admin_sync_hero_v1(v_id,null,coalesce((p_series->>'hero_slider')::boolean,false));
  return v_id;
end;
$$;
revoke all on function public.admin_save_series_v1(uuid,jsonb,jsonb,jsonb,text) from public, anon;
grant execute on function public.admin_save_series_v1(uuid,jsonb,jsonb,jsonb,text) to authenticated;
commit;
