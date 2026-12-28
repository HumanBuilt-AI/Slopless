-- The latest brief each connected agent pulled, and the project it was for.
alter table public.slo_agent_use
  add column last_brief timestamptz,
  add column brief_project text,
  -- A renamed project keeps its name here. A deleted one leaves only the time.
  add constraint slo_agent_use_project foreign key (owner, brief_project)
    references public.slo_projects(owner, name)
    on update cascade on delete set null (brief_project);

-- Like slo_agent_used, this stamps only the verified account and client in the token.
create function public.slo_agent_brief(for_project text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.slo_agent_use (owner, client_id, last_brief, brief_project)
  select auth.uid(), auth.jwt()->>'client_id', now(),
    (select name from public.slo_projects where owner = auth.uid() and name = for_project)
  where auth.uid() is not null and auth.jwt()->>'client_id' is not null
  on conflict (owner, client_id) do update set last_used = excluded.last_used,
    last_brief = excluded.last_brief, brief_project = excluded.brief_project;
$$;
revoke all on function public.slo_agent_brief(text) from public, anon;
grant execute on function public.slo_agent_brief(text) to authenticated;
