-- Studio stores layout data only. Artwork is resolved through the library on reopen.
create table public.slo_studio_revisions as
  select owner, id as brief_id from public.slo_briefs with no data;
alter table public.slo_studio_revisions
  add column revision integer not null check (revision > 0),
  add column body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 262144),
  add column created timestamptz not null default now(),
  add primary key (owner, brief_id, revision),
  add foreign key (owner, brief_id) references public.slo_briefs(owner,id) on delete cascade;
alter table public.slo_studio_revisions enable row level security;
revoke all on public.slo_studio_revisions from public, anon, authenticated;
grant select, insert on public.slo_studio_revisions to authenticated;
create policy studio_read on public.slo_studio_revisions for select to authenticated
  using (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null
  and exists (select 1 from public.slo_briefs b where b.owner = (select auth.uid()) and b.id = brief_id));
create policy studio_append on public.slo_studio_revisions for insert to authenticated
  with check (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null
  and exists (select 1 from public.slo_briefs b where b.owner = (select auth.uid()) and b.id = brief_id));
