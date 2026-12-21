-- Run on a disposable migrated database containing three test auth.users.
begin;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000001","is_anonymous":false,"app_metadata":{"guest_admin":true}}';
insert into public.slo_invites(capacity) values (1) returning code as invite_code \gset
select set_config('test.invite', :'invite_code',true);
insert into public.slo_projects(name) values ('Private');
set local request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000002","is_anonymous":true}';
do $$begin
 assert not public.slo_guest_active();
 assert not public.slo_redeem('invalid');
 assert not exists(select from public.slo_invites);
 begin
 insert into public.slo_projects(name) values('Too early');
 raise exception 'uninvited write';
 exception when insufficient_privilege then null; end;
 assert public.slo_redeem(current_setting('test.invite'));
 assert public.slo_redeem(current_setting('test.invite'));
 assert public.slo_guest_active();
 assert not exists(select from public.slo_projects);
 insert into public.slo_projects(name) values('Guest');
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000003","is_anonymous":true}';
do $$begin
 assert not public.slo_redeem(current_setting('test.invite'));
 assert not exists(select from public.slo_projects);
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000001","is_anonymous":false,"app_metadata":{"guest_admin":true}}';
update public.slo_invites set revoked=true where code=:'invite_code' returning id;
set local request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000002","is_anonymous":true}';
do $$begin
 assert not public.slo_guest_active();
 assert not exists(select from public.slo_projects);
end$$;
reset role;
update public.slo_invites set revoked=false,expires=now()-interval '1 day' where code=:'invite_code';
set local role authenticated;
do $$begin
 assert not public.slo_guest_active();
 assert not public.slo_redeem(current_setting('test.invite'));
end$$;
rollback;
