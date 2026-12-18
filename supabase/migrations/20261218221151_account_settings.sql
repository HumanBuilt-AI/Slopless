-- Small square JPEG thumbnails stay in the private profile row, outside the MCP image bucket.
create table public.slo_profiles (
  owner uuid primary key default auth.uid() references auth.users on delete cascade,
  display_name text not null default '' check (length(display_name) <= 64),
  bio text not null default '' check (length(bio) <= 280),
  specialty text not null default '' check (length(specialty) <= 160),
  avatar text check (octet_length(avatar) <= 98304 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')
);
alter table public.slo_profiles enable row level security;
revoke all on public.slo_profiles from public, anon, authenticated;
grant select, insert, update on public.slo_profiles to authenticated;
create policy profile_owner on public.slo_profiles for all to authenticated
  using (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null)
  with check (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null);

create table public.slo_feedback (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  created timestamptz not null default now(),
  category text not null check (category in ('General feedback','Bug report','Feature request')),
  message text not null check (length(message) between 1 and 2000 and message ~ '[^[:space:]]')
);
create index slo_feedback_owner on public.slo_feedback(owner,created desc);
alter table public.slo_feedback enable row level security;
revoke all on public.slo_feedback from public, anon, authenticated;
grant insert(category,message) on public.slo_feedback to authenticated;
create policy feedback_submit on public.slo_feedback for insert to authenticated
  with check (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null);

-- Independent account cascades preserve the guard against deleting a nonempty project.
alter table public.slo_refs add foreign key (owner) references auth.users on delete cascade;
alter table public.slo_tickets add foreign key (owner) references auth.users on delete cascade;
