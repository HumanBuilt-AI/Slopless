-- Only trusted app_metadata, never user-editable metadata, grants invite management.
create table public.slo_invites (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  code text unique not null default upper(left(replace(gen_random_uuid()::text,'-',''),12) ||
    left(gen_random_uuid()::text,4)),
  expires timestamptz not null default now()+interval '7 days',
  capacity int not null default 10 check (capacity between 1 and 100),
  uses int not null default 0,
  revoked boolean not null default false
);
create table public.slo_visits (
  visitor uuid primary key references auth.users on delete cascade,
  invite uuid not null references public.slo_invites on delete cascade
);
alter table public.slo_invites enable row level security;
alter table public.slo_visits enable row level security;
revoke all on public.slo_invites,public.slo_visits from public,anon,authenticated;
grant select,insert(capacity),update(revoked) on public.slo_invites to authenticated;
create policy manage_invites on public.slo_invites to authenticated
 using (owner=auth.uid() and auth.jwt()->>'client_id' is null
   and auth.jwt()->'app_metadata'->>'guest_admin'='true'
   and auth.jwt()->>'is_anonymous'='false');

create function public.slo_guest_active() returns boolean
language sql stable security definer set search_path='' as $$
  select auth.jwt()->>'client_id' is null and exists (
    select from public.slo_visits v join public.slo_invites i on i.id=v.invite
    where visitor=auth.uid() and not revoked and expires>now()
  )
$$;
create function public.slo_redeem(invitation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare target public.slo_invites;
begin
  if auth.uid() is null or auth.jwt()->>'is_anonymous' is distinct from 'true'
    or auth.jwt()->>'client_id' is not null then return false; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select * into target from public.slo_invites where code=invitation
    and not revoked and expires>now() for update;
  if not found then return false; end if;
  if exists(select from public.slo_visits where visitor=auth.uid() and invite=target.id)
    then return true; end if;
  if target.uses>=target.capacity or public.slo_guest_active() then return false; end if;
  insert into public.slo_visits values(auth.uid(),target.id)
    on conflict(visitor) do update set invite=excluded.invite;
  update public.slo_invites set uses=uses+1 where id=target.id;
  return true;
end $$;
revoke all on function public.slo_guest_active(),public.slo_redeem(text) from public,anon;
grant execute on function public.slo_guest_active(),public.slo_redeem(text) to authenticated;

-- Anonymous Auth users also get the authenticated role. Narrow existing owner policies.
do $$
declare t text;
begin
  foreach t in array array['slo_projects','slo_refs','slo_directions','slo_pending_images'] loop
    execute format('create policy invited on public.%I as restrictive to authenticated
      using (coalesce(auth.jwt()->>''is_anonymous'',''false'')<>''true'' or (select public.slo_guest_active()))',t);
  end loop;
  foreach t in array array['slo_profiles','slo_feedback','slo_tickets'] loop
    execute format('create policy members on public.%I as restrictive to authenticated
      using (coalesce(auth.jwt()->>''is_anonymous'',''false'')<>''true'')',t);
  end loop;
end $$;
create policy slo_invited on storage.objects as restrictive to authenticated
 using (bucket_id<>'slopless' or coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
        or (select public.slo_guest_active()));
