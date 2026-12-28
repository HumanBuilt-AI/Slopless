-- One non-renewing USD 10 envelope for this installation. No user, month,
-- session or history deletion can reset it. Integer millionths of a dollar.
create schema slo_spend;
revoke all on schema slo_spend from public, anon, authenticated, service_role;
grant usage on schema slo_spend to service_role;

create table slo_spend.budget (
  singleton boolean primary key default true check (singleton),
  installed_at timestamptz not null default now(),
  enabled boolean not null default false,
  prior_openai bigint check (prior_openai >= 0),
  prior_claude bigint check (prior_claude >= 0),
  prior_other bigint check (prior_other >= 0),
  reconciled_at timestamptz check (reconciled_at >= installed_at),
  evidence text check (length(btrim(evidence)) > 0),
  held bigint not null default 0 check (held between 0 and 10000000),
  -- Audit clue only. Provider statements must also cover unsaved/failed work.
  known_image_attempts bigint not null,
  check (not enabled or (prior_openai is not null and prior_claude is not null
    and prior_other is not null and reconciled_at is not null and evidence is not null))
);
insert into slo_spend.budget(known_image_attempts)
select count(*) from public.slo_creative_history h,
  lateral jsonb_array_elements(h.events) e where e->>'kind' = 'request';

-- Deliberately empty. Only an administrator can certify a worst case for
-- the entire versioned request profile. An average or estimate is unsafe.
create table slo_spend.ceilings (
  profile text primary key check (length(profile) between 1 and 180),
  maximum bigint not null check (maximum between 1 and 10000000),
  valid_until timestamptz not null check (isfinite(valid_until)),
  evidence text not null check (length(btrim(evidence)) > 0)
);
create table slo_spend.reservations (
  id uuid primary key,
  profile text not null,
  maximum bigint not null check (maximum between 1 and 10000000),
  created_at timestamptz not null default clock_timestamp()
);
alter table slo_spend.budget enable row level security;
alter table slo_spend.ceilings enable row level security;
alter table slo_spend.reservations enable row level security;
revoke all on all tables in schema slo_spend from public, anon, authenticated, service_role;
grant select on slo_spend.budget, slo_spend.ceilings to service_role;
grant update (held) on slo_spend.budget to service_role;
grant insert on slo_spend.reservations to service_role;

-- NULL ticket is a read-only preflight. Otherwise exactly one provider
-- operation is charged at its full maximum, even if the caller times out.
create function public.slo_ai_spending(profiles text[], ticket uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  b slo_spend.budget%rowtype;
  cost bigint;
  available bigint;
  matched integer;
begin
  if profiles is null or cardinality(profiles) not between 1 and 10 or
     array_ndims(profiles) <> 1 or array_lower(profiles,1) <> 1 or
     (ticket is not null and cardinality(profiles) <> 1) then
    raise exception 'Invalid spending request';
  end if;
  if ticket is null then
    select * into strict b from slo_spend.budget where singleton;
  else
    select * into strict b from slo_spend.budget where singleton for update;
  end if;
  if b.prior_openai is null or b.prior_claude is null or b.prior_other is null or
     b.reconciled_at is null or b.evidence is null then
    return jsonb_build_object('state','unreconciled');
  end if;
  if not b.enabled then return jsonb_build_object('state','paused'); end if;
  available := greatest(0::numeric, 10000000::numeric - b.prior_openai - b.prior_claude - b.prior_other - b.held);
  select count(*), sum(c.maximum) into matched, cost
    from unnest(profiles) p(name) join slo_spend.ceilings c on c.profile=p.name
    where c.valid_until > clock_timestamp() + interval '5 minutes';
  if matched <> cardinality(profiles) then return jsonb_build_object('state','unbounded'); end if;
  if cost > available then return jsonb_build_object('state','insufficient'); end if;
  if ticket is null then
    return jsonb_build_object('state','available','maximum',cost,'remaining',available);
  end if;
  insert into slo_spend.reservations(id, profile, maximum) values(ticket, profiles[1], cost)
    on conflict do nothing;
  if not found then return jsonb_build_object('state','duplicate'); end if;
  update slo_spend.budget set held=held+cost where singleton;
  return jsonb_build_object('state','reserved','ticket',ticket,'maximum',cost,'remaining',available-cost);
end $$;
revoke all on function public.slo_ai_spending(text[],uuid) from public, anon, authenticated, service_role;
grant execute on function public.slo_ai_spending(text[],uuid) to service_role;
