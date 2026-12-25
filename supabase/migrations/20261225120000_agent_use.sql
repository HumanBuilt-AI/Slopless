-- When each connected agent last made a request, so unused sign-ins can be told apart.
create table public.slo_agent_use (
  owner uuid not null references auth.users on delete cascade,
  client_id text not null,
  last_used timestamptz not null default now(),
  primary key (owner, client_id)
);
alter table public.slo_agent_use enable row level security;
revoke all on public.slo_agent_use from public, anon, authenticated;
grant select on public.slo_agent_use to authenticated;
create policy agent_use_read on public.slo_agent_use for select to authenticated
  using (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null);

-- Agents cannot write the table. This stamps only the verified account and client in the token.
create function public.slo_agent_used() returns void
language sql security definer set search_path = '' as $$
  insert into public.slo_agent_use (owner, client_id)
  select auth.uid(), auth.jwt()->>'client_id'
  where auth.uid() is not null and auth.jwt()->>'client_id' is not null
  on conflict (owner, client_id) do update set last_used = excluded.last_used
  where slo_agent_use.last_used < excluded.last_used - interval '1 minute';
$$;
revoke all on function public.slo_agent_used() from public, anon;
grant execute on function public.slo_agent_used() to authenticated;
