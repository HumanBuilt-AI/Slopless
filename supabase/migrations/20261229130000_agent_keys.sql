-- Connection keys for agents that lose their browser sign-in. Only a digest is stored, so a key
-- can't be shown again. It works until its owner revokes it or deletes the account.
create table public.slo_agent_keys (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 40),
  digest text not null unique check (digest ~ '^[0-9a-f]{64}$'),
  created timestamptz not null default now(),
  last_used timestamptz,
  last_brief timestamptz,
  brief_project text,
  constraint slo_agent_keys_project foreign key (owner, brief_project)
    references public.slo_projects(owner, name)
    on update cascade on delete set null (brief_project)
);
create index slo_agent_keys_owner on public.slo_agent_keys(owner, created desc);
alter table public.slo_agent_keys enable row level security;
revoke all on public.slo_agent_keys from public, anon, authenticated, service_role;
-- The digest can be written but never read back.
grant select (id, name, created, last_used, last_brief, brief_project),
  insert (name, digest), delete on public.slo_agent_keys to authenticated;
-- Agents and guests can't make, see or revoke keys.
create policy agent_keys_owner on public.slo_agent_keys for all to authenticated
  using (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true')
  with check (owner = (select auth.uid()) and (select auth.jwt()->>'client_id') is null
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true');

-- The server looks up a key, then limits every request to the key's owner.
grant select, update (last_used, last_brief, brief_project) on public.slo_agent_keys to service_role;
grant select on public.slo_projects, public.slo_refs, public.slo_directions to service_role;
grant select, insert, delete on public.slo_tickets to service_role;
