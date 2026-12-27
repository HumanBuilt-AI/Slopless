-- One bounded record per account. Only the server may reserve a generation.
create table public.slo_creative_loops (
  owner uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 16384)
);
alter table public.slo_creative_loops enable row level security;
revoke all on public.slo_creative_loops from public, anon, authenticated, service_role;
grant select, insert, update on public.slo_creative_loops to service_role;
