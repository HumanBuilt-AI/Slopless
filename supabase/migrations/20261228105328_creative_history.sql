-- A saved session survives replacement of the one active budget. Generated WebPs
-- are separate from the compact timeline so listing sessions never reads images.
create table public.slo_creative_history (
  owner uuid references auth.users(id) on delete cascade,
  id uuid,
  project text not null,
  task text not null,
  created bigint not null,
  phase text not null,
  winner integer,
  brief jsonb not null check(octet_length(brief::text) <= 1500000),
  events jsonb not null default '[]' check(jsonb_array_length(events)<=30),
  choice jsonb,
  version integer not null default 0,
  primary key(owner,id)
);
create index slo_history_recent on public.slo_creative_history(owner,created desc,id desc);
create table public.slo_creative_art (
  owner uuid, id uuid, attempt integer check(attempt between 1 and 10),
  data text not null check(octet_length(data) between 1 and 4000000),
  primary key(owner,id,attempt),
  foreign key(owner,id) references public.slo_creative_history(owner,id) on delete cascade
);
alter table public.slo_creative_history enable row level security;
alter table public.slo_creative_art enable row level security;
revoke all on public.slo_creative_history, public.slo_creative_art from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.slo_creative_history to service_role;
grant select, insert on public.slo_creative_art to service_role;

-- Consume the payload inside the existing revision-checked write. A stale writer
-- affects zero rows, so it cannot append a duplicate image, request or review.
alter table public.slo_creative_loops add column history_write jsonb;
create function public.slo_append_history() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  h jsonb := new.history_write;
  sid uuid := (h->>'id')::uuid;
  b jsonb := h->'start';
begin
  if h is null then return new; end if;
  if sid is distinct from (new.state->>'loop_id')::uuid then raise exception 'Unexpected session'; end if;
  if b is not null then
    insert into public.slo_creative_history(owner,id,project,task,created,brief,phase)
    values(new.owner,sid,b->>'project',b->>'task',(b->>'created')::bigint,b,h->>'phase');
  else
    update public.slo_creative_history set phase=h->>'phase',winner=(h->>'winner')::integer,
      events=case when h ? 'event' then events || jsonb_build_array(h->'event') else events end,
      version=version+1 where owner=new.owner and id=sid;
    if not found then raise exception 'Missing session'; end if;
    if h ? 'image' then
      insert into public.slo_creative_art(owner,id,attempt,data)
      values(new.owner,sid,(h->'event'->>'attempt')::integer,h->>'image');
    end if;
  end if;
  new.history_write := null;
  return new;
end $$;
revoke all on function public.slo_append_history() from public,anon,authenticated;
create trigger slo_save_history before insert or update of history_write on public.slo_creative_loops
for each row execute function public.slo_append_history();
