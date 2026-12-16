-- Explicit applications only. An auth identity is sufficient to apply.
create table public.vj_applications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  portfolio text not null check (length(portfolio) between 9 and 500 and portfolio ~* '^https://[^[:space:]]+$'),
  goals text not null check (length(btrim(goals)) between 1 and 1000),
  status text not null default 'submitted' check (status in ('submitted','reviewing','invited','declined','withdrawn')),
  created_at timestamptz not null default now()
);
alter table public.vj_applications enable row level security;
revoke all on table public.vj_applications from public, anon, authenticated;
grant select on table public.vj_applications to authenticated;
grant insert (user_id,portfolio,goals) on table public.vj_applications to authenticated;
grant all on table public.vj_applications to service_role;
create policy own_applications on public.vj_applications for select to authenticated
using (user_id = (select auth.uid()));
create policy submit_own on public.vj_applications for insert to authenticated
with check (user_id = (select auth.uid()) and status='submitted');
