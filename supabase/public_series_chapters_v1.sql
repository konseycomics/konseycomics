-- Public series listing metadata only. Future reader pages/files remain protected by existing RLS.
begin;
create or replace function public.public_series_chapters_v1(p_series_id uuid)
returns table(id uuid,seri_id uuid,sayi integer,baslik text,kapak_url text,created_at timestamptz,yayin_durumu text,yayin_tarihi timestamptz,cevirmen jsonb,balonlama jsonb,grafik jsonb)
language sql stable security definer set search_path='' as $$
 select b.id,b.seri_id,b.sayi,b.baslik,b.kapak_url,b.created_at::timestamptz,b.yayin_durumu,b.yayin_tarihi,
 case when c.isim is null then null else jsonb_build_object('isim',c.isim) end,
 case when l.isim is null then null else jsonb_build_object('isim',l.isim) end,
 case when g.isim is null then null else jsonb_build_object('isim',g.isim) end
 from public.bolumler b join public.seriler s on s.id=b.seri_id
 left join public.ekip c on c.id=b.cevirmen_id left join public.ekip l on l.id=b.balonlama_id left join public.ekip g on g.id=b.grafik_id
 where b.seri_id=p_series_id and b.silindi_at is null and s.silindi_at is null
 and (s.yayin_durumu='yayinda' or (s.yayin_durumu='planlandi' and s.yayin_tarihi<=now()))
 and (b.yayin_durumu='yayinda' or (b.yayin_durumu='planlandi' and b.yayin_tarihi is not null))
 order by b.sayi,b.id;
$$;
revoke all on function public.public_series_chapters_v1(uuid) from public;
grant execute on function public.public_series_chapters_v1(uuid) to anon,authenticated,service_role;
commit;
