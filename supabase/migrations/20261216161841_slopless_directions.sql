create table public.slo_directions (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  settings jsonb not null check (jsonb_typeof(settings)='object' and octet_length(settings::text) <= 512000)
);
alter table public.slo_directions enable row level security;
revoke all on public.slo_directions from anon, authenticated;
grant select, insert, update on public.slo_directions to authenticated;

create policy direction_read on public.slo_directions for select to authenticated
  using (owner = (select auth.uid()));
create policy direction_create on public.slo_directions for insert to authenticated
  with check (owner = (select auth.uid()) and (select auth.jwt() ->> 'client_id') is null);
create policy direction_update on public.slo_directions for update to authenticated
  using (owner = (select auth.uid()) and (select auth.jwt() ->> 'client_id') is null)
  with check (owner = (select auth.uid()) and (select auth.jwt() ->> 'client_id') is null);
