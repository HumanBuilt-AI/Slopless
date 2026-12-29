-- Images an approved account asks for directly count against a daily number, not the USD 10 envelope.
-- One counter covers the whole installation, so a leaked key can't run up a large bill.
-- To change the limit: update slo_spend.image_allowance set daily = 100. Zero turns images off.
create table slo_spend.image_allowance (
  singleton boolean primary key default true check (singleton),
  daily integer not null default 50 check (daily between 0 and 1000),
  day date not null default (now() at time zone 'utc')::date,
  used integer not null default 0 check (used >= 0)
);
insert into slo_spend.image_allowance default values;
alter table slo_spend.image_allowance enable row level security;
revoke all on slo_spend.image_allowance from public, anon, authenticated, service_role;
grant select, update (day, used) on slo_spend.image_allowance to service_role;

-- Returns how many images are left today, or -1 when one was asked for and none was left.
create function public.slo_image_allowance(take boolean)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  today date := (clock_timestamp() at time zone 'utc')::date;
  remaining integer;
begin
  if take then
    update slo_spend.image_allowance a
      set used = case when a.day = today then a.used else 0 end + 1, day = today
      where a.singleton and a.daily > case when a.day = today then a.used else 0 end
      returning a.daily - a.used into remaining;
    return coalesce(remaining, -1);
  end if;
  select greatest(0, a.daily - case when a.day = today then a.used else 0 end)
    into strict remaining from slo_spend.image_allowance a where a.singleton;
  return remaining;
end $$;
revoke all on function public.slo_image_allowance(boolean) from public, anon, authenticated, service_role;
grant execute on function public.slo_image_allowance(boolean) to service_role;
