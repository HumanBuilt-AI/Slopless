-- Only run against an empty, disposable Postgres database.
-- Stand-ins for the parts of Supabase Auth and Storage used in the migration.
create role anon;
create role service_role bypassrls;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('test.claims')::jsonb $$;
create schema storage;
create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;
grant select,insert,delete on storage.objects to authenticated;
\ir ../supabase/migrations/20261216142039_slopless_library.sql
\ir ../supabase/migrations/20261216161841_slopless_directions.sql
\ir ../supabase/migrations/20261217140500_project_changes.sql
\ir ../supabase/migrations/20261218221151_account_settings.sql
\ir ../supabase/migrations/20261221000000_guest_invites.sql
\ir ../supabase/migrations/20261224120000_reference_clips.sql
\ir ../supabase/migrations/20261225120000_agent_use.sql
\ir ../supabase/migrations/20261226120000_saved_briefs.sql
\ir ../supabase/migrations/20261227213904_slopless_creative_loops.sql
\ir ../supabase/migrations/20261228105328_creative_history.sql
\ir ../supabase/migrations/20261228150000_brief_originals.sql
\ir ../supabase/migrations/20261228160000_agent_briefs.sql
\ir ../supabase/migrations/20261229130000_agent_keys.sql
insert into auth.users values ('10000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002');
set role authenticated;
set test.uid='10000000-0000-0000-0000-000000000001';
set test.claims='{}';
insert into public.slo_directions(revision,settings) values(1,'{}');
update public.slo_directions set revision=2;
insert into public.slo_projects(name) values('Garden');
insert into public.slo_refs(id,project,meta) values(gen_random_uuid(),'Garden','{}');
insert into storage.objects values('slopless','10000000-0000-0000-0000-000000000001/test.jpg');
insert into storage.objects values('slopless-originals','10000000-0000-0000-0000-000000000001/test.bin');
do $$begin
 assert (select count(*) from storage.objects where bucket_id='slopless-originals')=1;
 begin
   insert into storage.objects values('slopless-originals','20000000-0000-0000-0000-000000000002/test.bin');
   raise exception 'Foreign original upload succeeded';
 exception when insufficient_privilege then null;
 end;
end$$;
set test.claims='{"is_anonymous":true}';
do $$begin
 assert not exists (select 1 from storage.objects where bucket_id='slopless-originals');
end$$;
set test.claims='{"client_id":"tool"}';
insert into public.slo_tickets(digest,expires,project,note,source) values(repeat('a',64),189,'Garden','','');
do $$begin
 begin
   perform public.slo_change_project('Garden','Hidden',null);
   raise exception 'OAuth rename succeeded';
 exception when insufficient_privilege then null;
 end;
 assert (select revision from public.slo_directions)=2;
 update public.slo_directions set revision=3;
 assert not found;
 assert (select count(*) from public.slo_refs)=1;
 assert (select count(*) from storage.objects)=1;
 delete from public.slo_refs;
 assert not found;
 delete from storage.objects;
 assert not found;
end$$;
set test.uid='20000000-0000-0000-0000-000000000002';
set test.claims='{}';
do $$begin
 assert (select count(*) from public.slo_directions)=0;
 assert (select count(*) from public.slo_refs)=0;
 assert (select count(*) from public.slo_projects)=0;
 assert (select count(*) from public.slo_tickets)=0;
 assert (select count(*) from storage.objects)=0;
 begin
 insert into public.slo_projects(owner,name) values('10000000-0000-0000-0000-000000000001','Test');
 raise exception 'owner change succeeded';
 exception when insufficient_privilege then null;
 end;
end$$;
set test.uid='10000000-0000-0000-0000-000000000001';
do $$begin
 update public.slo_directions set settings='{"assignments":[{"project":"Garden","directionId":"a"}]}';
 perform public.slo_change_project('Garden','Yard',null);
 assert (select project from public.slo_tickets)='Yard';
 assert (select project from public.slo_refs)='Yard';
 assert (select settings #>> '{assignments,0,project}' from public.slo_directions)='Yard';
 begin
   perform public.slo_change_project('Yard',null,null);
   raise exception 'Nonempty project deleted';
 exception when foreign_key_violation then null;
 end;
 insert into public.slo_projects(name) values ('Archive');
 perform public.slo_change_project('Yard',null,'Archive');
 assert (select project from public.slo_refs)='Archive';
 assert (select settings->'assignments' from public.slo_directions)='[]'::jsonb;
 assert not exists (select 1 from public.slo_tickets);
 insert into public.slo_tickets(digest,expires,project,note,source) values(repeat('a',64),189,'Archive','','');
 delete from public.slo_tickets where digest=repeat('a',64);
 assert found;
 delete from public.slo_refs;
 assert found;
 delete from storage.objects;
 assert found;
end$$;

do $$declare ref_id uuid := gen_random_uuid();
begin
 insert into public.slo_refs(id,project,meta) values(ref_id,'Archive','{}');
 perform public.slo_change_project('Archive',null,'Unfiled',true);
 assert (select project from public.slo_refs)='Unfiled';
 begin
   perform public.slo_change_project('Unfiled',null,null,false,array[gen_random_uuid()]);
   raise exception 'stale confirmation accepted' using errcode='22000';
 exception when raise_exception then null;
 end;
 assert exists (select 1 from public.slo_refs where id=ref_id);
 perform public.slo_change_project('Unfiled',null,null,false,array[ref_id]);
 assert not exists(select 1 from public.slo_refs);
 assert exists(select 1 from public.slo_pending_images where id=ref_id);
end$$;
set test.uid='20000000-0000-0000-0000-000000000002';
do $$begin
 assert not exists(select 1 from public.slo_pending_images);
end$$;

-- Saved briefs belong to one account, follow their project and stay out of reach of agents.
set test.uid='10000000-0000-0000-0000-000000000001';
insert into public.slo_projects(name) values('Pizza'),('Bakery');
insert into public.slo_briefs(id,project,title,body)
 values('30000000-0000-0000-0000-000000000003','Pizza','Menu','{"text":"First"}');
insert into public.slo_briefs(owner,id,project,title,body)
 values(auth.uid(),'30000000-0000-0000-0000-000000000003','Pizza','Menu','{"text":"Second"}')
 on conflict(owner,id) do update set owner=excluded.owner,id=excluded.id,project=excluded.project,
   title=excluded.title,body=excluded.body;
set test.claims='{"client_id":"tool"}';
do $$begin
 assert not exists(select 1 from public.slo_briefs);
 update public.slo_briefs set title='Changed';
 assert not found;
 begin
   insert into public.slo_briefs(id,project,title,body) values(gen_random_uuid(),'Pizza','Agent','{}');
   raise exception 'OAuth brief accepted';
 exception when insufficient_privilege then null;
 end;
end$$;
set test.claims='{"is_anonymous":true}';
do $$begin
 assert not exists(select 1 from public.slo_briefs);
end$$;
set test.claims='{}';
set test.uid='20000000-0000-0000-0000-000000000002';
do $$begin
 assert not exists(select 1 from public.slo_briefs);
end$$;
set test.uid='10000000-0000-0000-0000-000000000001';
do $$begin
 assert (select body->>'text' from public.slo_briefs)='Second';
 perform public.slo_change_project('Pizza','Pizzeria',null);
 assert (select project from public.slo_briefs)='Pizzeria';
 perform public.slo_change_project('Pizzeria',null,'Bakery');
 assert (select project from public.slo_briefs)='Bakery';
 perform public.slo_change_project('Bakery',null,null);
 assert not exists(select 1 from public.slo_briefs);
end$$;
set test.uid='20000000-0000-0000-0000-000000000002';

insert into public.slo_profiles(display_name) values ('Designer');
insert into public.slo_profiles(display_name) values ('Updated')
  on conflict (owner) do update set display_name=excluded.display_name;
insert into public.slo_feedback(category,message) values ('Bug report','An issue');
do $$begin
 assert (select display_name from public.slo_profiles)='Updated';
 begin
   perform * from public.slo_feedback;
   raise exception 'feedback visible';
 exception when insufficient_privilege then null;
 end;
 begin
   update public.slo_profiles set owner='10000000-0000-0000-0000-000000000001';
   raise exception 'profile reassigned';
 exception when insufficient_privilege then null;
 end;
end$$;
set test.claims='{"client_id":"tool"}';
do $$begin
 assert not exists(select 1 from public.slo_profiles);
 update public.slo_profiles set bio='modified';
 assert not found;
 begin
   insert into public.slo_feedback(category,message) values ('Bug report','OAuth');
   raise exception 'OAuth feedback accepted';
 exception when insufficient_privilege then null;
 end;
end$$;
set test.claims='{}';
set test.uid='10000000-0000-0000-0000-000000000001';
do $$begin
 assert not exists(select 1 from public.slo_profiles);
 update public.slo_profiles set bio='modified';
 assert not found;
end$$;
insert into public.slo_projects(name) values('Elsewhere');
set test.uid='20000000-0000-0000-0000-000000000002';
insert into public.slo_projects(name) values('Private');
insert into public.slo_refs(id,project,meta) values(gen_random_uuid(),'Private','{}');
insert into public.slo_tickets(digest,expires,project,note,source) values(repeat('b',64),189,'Private','','');
-- An agent can only stamp its own sign-in, and only the designer can read the times.
set test.claims='{"client_id":"tool"}';
select public.slo_agent_used();
select public.slo_agent_used();
do $$begin
 assert not exists(select 1 from public.slo_agent_use);
 begin
   insert into public.slo_agent_use(owner,client_id) values(auth.uid(),'other');
   raise exception 'direct write accepted';
 exception when insufficient_privilege then null;
 end;
end$$;
set test.claims='{}';
select public.slo_agent_used();
select public.slo_agent_brief('Private');
do $$begin
 assert (select array_agg(client_id) from public.slo_agent_use)=array['tool'];
 assert (select last_brief is null from public.slo_agent_use);
end$$;
-- The latest brief follows a renamed project, and someone else's project is never named.
insert into public.slo_projects(name) values('Poster');
set test.claims='{"client_id":"tool"}';
select public.slo_agent_brief('Poster');
set test.claims='{}';
select public.slo_change_project('Poster','Flyer',null);
do $$begin
 assert (select last_brief is not null and brief_project='Flyer' from public.slo_agent_use);
end$$;
select public.slo_change_project('Flyer',null,null);
do $$begin
 assert (select last_brief is not null and brief_project is null from public.slo_agent_use);
end$$;
set test.claims='{"client_id":"tool"}';
select public.slo_agent_brief('Elsewhere');
set test.claims='{}';
do $$begin
 assert (select last_brief is not null and brief_project is null from public.slo_agent_use);
end$$;
-- Left in place so that deleting the account below also covers a named project.
set test.claims='{"client_id":"tool"}';
select public.slo_agent_brief('Private');
set test.claims='{}';
-- Only the signed-in designer can make, list or revoke a connection key, and nobody reads a digest.
insert into public.slo_agent_keys(name,digest) values('Codex',repeat('c',64));
do $$begin
 assert (select count(id)=1 from public.slo_agent_keys);
 begin
   perform digest from public.slo_agent_keys;
   raise exception 'digest readable' using errcode='22000';
 exception when insufficient_privilege then null;
 end;
 begin
   insert into public.slo_agent_keys(name,digest,owner)
    values('Codex',repeat('d',64),'10000000-0000-0000-0000-000000000001');
   raise exception 'key for another account accepted' using errcode='22000';
 exception when insufficient_privilege then null;
 end;
 begin
   update public.slo_agent_keys set name='Changed';
   raise exception 'key edit accepted' using errcode='22000';
 exception when insufficient_privilege then null;
 end;
end$$;
create function pg_temp.keys_closed() returns void language plpgsql as $$begin
 assert not exists(select id from public.slo_agent_keys);
 delete from public.slo_agent_keys where name='Codex';
 assert not found;
 begin
   insert into public.slo_agent_keys(name,digest) values('Codex',repeat('d',64));
   raise exception 'key accepted' using errcode='22000';
 exception when insufficient_privilege then null;
 end;
end$$;
set test.claims='{"client_id":"tool"}';
select pg_temp.keys_closed();
set test.claims='{"is_anonymous":true}';
select pg_temp.keys_closed();
set test.claims='{}';
set test.uid='10000000-0000-0000-0000-000000000001';
do $$begin
 assert not exists(select id from public.slo_agent_keys);
 delete from public.slo_agent_keys where name='Codex';
 assert not found;
end$$;
set test.uid='20000000-0000-0000-0000-000000000002';
insert into public.slo_agent_keys(name,digest) values('Old',repeat('e',64));
delete from public.slo_agent_keys where name='Old';
do $$begin
 assert (select array_agg(name) from public.slo_agent_keys)=array['Codex'];
 assert not has_any_column_privilege('anon','public.slo_agent_keys','select,insert,update');
 assert not has_table_privilege('service_role','public.slo_agent_keys','insert');
 assert not has_table_privilege('service_role','public.slo_agent_keys','delete');
 assert not has_column_privilege('service_role','public.slo_agent_keys','owner','update');
end$$;
-- The server finds a key by its digest and reads the owner's library.
reset role;
set role service_role;
update public.slo_agent_keys set last_used=now(), last_brief=now(), brief_project='Private'
 where digest=repeat('c',64);
do $$begin
 assert (select owner='20000000-0000-0000-0000-000000000002' and brief_project='Private' from public.slo_agent_keys
  where digest=repeat('c',64));
 perform 1 from public.slo_directions;
 assert exists(select 1 from public.slo_projects where owner='20000000-0000-0000-0000-000000000002');
 assert exists(select 1 from public.slo_refs where owner='20000000-0000-0000-0000-000000000002');
 insert into public.slo_tickets(owner,digest,expires,project,note,source)
  values('20000000-0000-0000-0000-000000000002',repeat('f',64),189,'Private','','');
 delete from public.slo_tickets where owner='20000000-0000-0000-0000-000000000002' and digest=repeat('f',64);
 assert found;
end$$;
reset role;
set role authenticated;
set test.uid='10000000-0000-0000-0000-000000000001';
do $$begin
 assert not exists(select 1 from public.slo_agent_use);
end$$;
set test.uid='20000000-0000-0000-0000-000000000002';
do $$begin
  assert not has_table_privilege('anon','public.slo_creative_history','select,insert,update,delete');
  assert not has_table_privilege('authenticated','public.slo_creative_history','select,insert,update,delete');
  assert not has_table_privilege('anon','public.slo_creative_art','select,insert,update,delete');
  assert not has_table_privilege('authenticated','public.slo_creative_art','select,insert,update,delete');
  assert not has_table_privilege('anon','public.slo_creative_loops','select');
  assert not has_table_privilege('authenticated','public.slo_creative_loops','select,insert,update,delete');
end$$;
reset role;
set role service_role;
insert into public.slo_creative_loops values ('20000000-0000-0000-0000-000000000002',gen_random_uuid(),'{}');
do $$declare old_id uuid;
begin
  select revision into strict old_id from public.slo_creative_loops;
  update public.slo_creative_loops set revision=gen_random_uuid() where revision=old_id;
  assert found;
  update public.slo_creative_loops set state='{"spent":1}' where revision=old_id;
  assert not found;
  update public.slo_creative_loops set state='{"loop_id":"aaaaaaaa-1111-4444-8888-000000000001"}',
    history_write='{"id":"aaaaaaaa-1111-4444-8888-000000000001","phase":"ready","start":{"project":"Garden","task":"Poster","created":1}}';
  assert (select count(*)=1 from public.slo_creative_history);
  update public.slo_creative_loops set history_write='{"id":"aaaaaaaa-1111-4444-8888-000000000001","phase":"review","event":{"kind":"image","attempt":1},"image":"abcd"}';
  assert (select history_write is null from public.slo_creative_loops);
  assert (select count(*)=1 from public.slo_creative_art);
  assert (select jsonb_array_length(events)=1 from public.slo_creative_history);
  update public.slo_creative_loops set history_write='{}' where revision=old_id;
  assert not found;
end$$;
-- A finished piece is written without a loop, and losing it takes its image along.
insert into public.slo_creative_history(owner,id,project,task,created,phase,brief,events)
values('20000000-0000-0000-0000-000000000002','aaaaaaaa-1111-4444-8888-000000000002','','Post',2,'finished','{}','[{"kind":"image","attempt":1}]');
insert into public.slo_creative_art values('20000000-0000-0000-0000-000000000002','aaaaaaaa-1111-4444-8888-000000000002',1,'abcd');
delete from public.slo_creative_history where id='aaaaaaaa-1111-4444-8888-000000000002';
do $$begin
  assert (select count(*)=1 from public.slo_creative_art);
end$$;
reset role;
delete from auth.users where id=auth.uid();
do $$begin
 assert not exists(select 1 from public.slo_creative_loops);
 assert not exists(select 1 from public.slo_creative_history);
 assert not exists(select 1 from public.slo_creative_art);
 assert not exists(select 1 from public.slo_profiles);
 assert not exists(select 1 from public.slo_feedback);
 assert not exists(select 1 from public.slo_agent_use);
 assert not exists(select 1 from public.slo_agent_keys);
 assert not exists(select 1 from public.slo_refs where owner=auth.uid());
 assert not exists(select 1 from public.slo_tickets where owner=auth.uid());
 assert exists(select 1 from auth.users);
end$$;

-- Shared spending is independent of account and history lifecycle.
\ir ../supabase/migrations/20261228115341_shared_ai_spending.sql
do $$begin
  assert not has_function_privilege('anon','public.slo_ai_spending(text[],uuid)','execute');
  assert not has_function_privilege('authenticated','public.slo_ai_spending(text[],uuid)','execute');
  assert not has_table_privilege('service_role','slo_spend.ceilings','update');
  assert not has_column_privilege('service_role','slo_spend.budget','enabled','update');
end$$;
set role service_role;
do $$begin
  assert public.slo_ai_spending(array['image'],gen_random_uuid())->>'state' = 'unreconciled';
end$$;
reset role;
update slo_spend.budget set prior_openai=7900000, prior_claude=100000,prior_other=0,reconciled_at=clock_timestamp(),evidence='fixture';
do $$begin
  assert public.slo_ai_spending(array['image'],null)->>'state' = 'paused';
end$$;
update slo_spend.budget set enabled=true;
insert into slo_spend.ceilings values
  ('image',1500000,now()+interval '1 day','fixture'),
  ('review',500000,now()+interval '1 day','fixture'),
  ('expired',1,now()-interval '1 minute','fixture');
set role service_role;
do $$declare
  id uuid := gen_random_uuid();
begin
  assert public.slo_ai_spending(array['image','unknown'],null)->>'state'='unbounded';
  assert public.slo_ai_spending(array['expired'],id)->>'state'='unbounded';
  assert public.slo_ai_spending(array['image','review','review'],null)->>'state'='insufficient';
  assert public.slo_ai_spending(array['image','review'],null)->>'maximum'='2000000';
  assert (select held from slo_spend.budget)=0;
  assert public.slo_ai_spending(array['review'],id)->>'state'='reserved';
  assert public.slo_ai_spending(array['review'],id)->>'state'='duplicate';
  assert public.slo_ai_spending(array['image'],gen_random_uuid())->>'remaining'='0';
  assert public.slo_ai_spending(array['review'],gen_random_uuid())->>'state'='insufficient';
  assert (select held from slo_spend.budget)=2000000;
end$$;
reset role;
do $$begin
  assert (select count(*) from slo_spend.reservations)=2;
  assert (select sum(maximum) from slo_spend.reservations)=2000000;
end$$;

-- Test the Gemini pilot with a previously used ledger. The migration must
-- retain the two existing reservations and the new floor cannot enable calls.
\ir ../supabase/migrations/20261228133153_gemini_spending_floors.sql
do $$begin
  assert (select held from slo_spend.budget)=2000000;
  assert not has_column_privilege('service_role','slo_spend.budget','openai_floor','update');
  begin
    update slo_spend.budget set prior_other=1;
    raise exception 'Budget was enabled over the limit';
  exception when check_violation then null;
  end;
end$$;
begin;
-- This transaction simulates a fresh, locked installation.
update slo_spend.budget set enabled=false, prior_openai=null, prior_claude=null,
  prior_other=null, reconciled_at=null, evidence=null, held=0, openai_floor=540000;
do $$declare
  names text[] := array['v1:claude-plan:anthropic/claude-sonnet-4.6',
    'v1:gemini-image:gemini-nano-banana-3','v1:claude-review:anthropic/claude-sonnet-4.6'];
  floors bigint[] := array[3070000,2170000,3030000];
begin
  assert public.slo_ai_spending(names,null)->>'state'='unreconciled';
  begin
    update slo_spend.budget set prior_openai=490000;
    raise exception 'Stale provider statement accepted';
  exception when check_violation then null;
  end;
  update slo_spend.budget set prior_openai=540000,prior_claude=0,prior_other=0,
    reconciled_at=clock_timestamp(),evidence='fixture', enabled=true;
  assert public.slo_ai_spending(names,null)->>'state'='unbounded';
  for i in 1..3 loop
    begin
      insert into slo_spend.ceilings values (names[i],floors[i]-1,now()+interval '1 day','fixture');
      raise exception 'Underpriced certificate accepted';
    exception when check_violation then null;
    end;
    insert into slo_spend.ceilings values (names[i],floors[i],now()+interval '1 day','fixture');
  end loop;
  assert public.slo_ai_spending(names,null) =
    '{"state":"available","maximum":8270000,"remaining":9460000}'::jsonb;
  assert public.slo_ai_spending(array['v1:openai-image:gpt-image-2'],gen_random_uuid())->>'state'='unbounded';
  update slo_spend.budget set prior_other=1190001;
  assert public.slo_ai_spending(names,null)->>'state'='insufficient';
  update slo_spend.budget set prior_other=1190000;
  for i in 1..3 loop
    assert public.slo_ai_spending(array[names[i]],gen_random_uuid())->>'state'='reserved';
  end loop;
  assert public.slo_ai_spending(array[names[2]],gen_random_uuid())->>'state'='insufficient';
  assert (select held from slo_spend.budget)=8270000;
end$$;
rollback;

-- Direct images have a daily count of their own. Only the server can use it, and it can't raise the limit.
\ir ../supabase/migrations/20261229150000_image_allowance.sql
do $$begin
  assert not has_function_privilege('anon','public.slo_image_allowance(boolean)','execute');
  assert not has_function_privilege('authenticated','public.slo_image_allowance(boolean)','execute');
  assert not has_column_privilege('service_role','slo_spend.image_allowance','daily','update');
end$$;
update slo_spend.image_allowance set daily=2;
set role service_role;
do $$begin
  assert public.slo_image_allowance(false)=2;
  assert public.slo_image_allowance(true)=1;
  assert public.slo_image_allowance(true)=0;
  assert public.slo_image_allowance(true)=-1;
  assert public.slo_image_allowance(false)=0;
  update slo_spend.image_allowance set day=day-1;
  assert public.slo_image_allowance(false)=2;
  assert public.slo_image_allowance(true)=1;
end$$;
reset role;
