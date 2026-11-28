begin;
create table if not exists public.admin_activity (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid references public.profiller(id) on delete set null,
 actor_name text not null,
 entity text not null, record_id text, label text not null,
 action text not null check(action in ('INSERT','UPDATE','DELETE')),
 created_at timestamptz not null default now()
);
create index if not exists admin_activity_recent on public.admin_activity(created_at desc);
alter table public.admin_activity enable row level security;
drop policy if exists admin_activity_read on public.admin_activity;
create policy admin_activity_read on public.admin_activity for select to authenticated using(public.is_admin_user());
revoke all on public.admin_activity from anon,authenticated;
grant select on public.admin_activity to authenticated;
create or replace function public.log_admin_activity_v1() returns trigger
language plpgsql security definer set search_path='' as $$
declare doc jsonb; previous jsonb; actor text;
begin
 if auth.uid() is null or not public.is_admin_user() then return null; end if;
 doc:=case when TG_OP='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 if TG_OP='UPDATE' then
   previous:=to_jsonb(old);
   -- Read counters and generated timestamps are not editorial actions.
   if (doc - array['goruntuleme_sayisi','updated_at','guncellendi_at']) = (previous - array['goruntuleme_sayisi','updated_at','guncellendi_at']) then return null; end if;
 end if;
 select kullanici_adi into actor from public.profiller where id=auth.uid();
 insert into public.admin_activity(actor_id,actor_name,entity,record_id,label,action)
 values(auth.uid(),coalesce(actor,'Admin'),TG_TABLE_NAME,coalesce(doc->>'id',doc->>'anahtar'),coalesce(doc->>'baslik',doc->>'isim',doc->>'kullanici_adi',doc->>'anahtar',TG_TABLE_NAME),TG_OP);
 return null;
end $$;
revoke all on function public.log_admin_activity_v1() from public,anon,authenticated;
do $$ declare tbl text; begin
 foreach tbl in array array['seriler','bolumler','site_ayarlari','admin_team_tasks','profiller','yorumlar','yazarlar','cizerler','kategoriler','turler','unvan_tanimlari','ekip'] loop
  if to_regclass('public.'||tbl) is not null then
   execute format('drop trigger if exists konsey_admin_activity on public.%I',tbl);
   execute format('create trigger konsey_admin_activity after insert or update or delete on public.%I for each row execute function public.log_admin_activity_v1()',tbl);
  end if;
 end loop;
end $$;
commit;
