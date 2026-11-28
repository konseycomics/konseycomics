begin;

create table if not exists public.admin_team_tasks (
  id uuid primary key default gen_random_uuid(),
  seri_id uuid not null references public.seriler(id) on delete cascade,
  bolum_no numeric not null check (bolum_no > 0 and bolum_no < 1000000),
  sorumlu_id uuid not null references public.ekip(id),
  baslik text not null check (char_length(btrim(baslik)) between 1 and 160),
  asama text not null check (asama in ('Çeviri', 'Balonlama', 'Kontrol', 'Yayına Hazır')),
  teslim_tarihi date,
  olusturuldu_at timestamptz not null default now()
);

create index if not exists admin_team_tasks_series_chapter_idx on public.admin_team_tasks (seri_id, bolum_no);

alter table public.admin_team_tasks enable row level security;
revoke all on public.admin_team_tasks from anon, authenticated;
grant select, insert, update on public.admin_team_tasks to authenticated;

drop policy if exists "admin team tasks select" on public.admin_team_tasks;
create policy "admin team tasks select" on public.admin_team_tasks for select to authenticated using (public.is_admin_user());
drop policy if exists "admin team tasks insert" on public.admin_team_tasks;
create policy "admin team tasks insert" on public.admin_team_tasks for insert to authenticated with check (public.is_admin_user());
drop policy if exists "admin team tasks update" on public.admin_team_tasks;
create policy "admin team tasks update" on public.admin_team_tasks for update to authenticated using (public.is_admin_user()) with check (public.is_admin_user());

commit;
