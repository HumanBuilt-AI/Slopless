-- Only run against an empty, disposable Postgres database.
-- Stand-ins for the parts of Supabase Auth and Storage used in the migration.
create role anon;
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
insert into auth.users values ('10000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002');
set role authenticated;
set test.uid='10000000-0000-0000-0000-000000000001';
set test.claims='{}';
insert into public.slo_directions(revision,settings) values(1,'{}');
update public.slo_directions set revision=2;
insert into public.slo_projects(name) values('Garden');
insert into public.slo_refs(id,project,meta) values(gen_random_uuid(),'Garden','{}');
insert into storage.objects values('slopless','10000000-0000-0000-0000-000000000001/test.jpg');
set test.claims='{"client_id":"tool"}';
insert into public.slo_tickets(digest,expires,project,note,source) values(repeat('a',64),189,'Garden','','');
do $$begin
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
 delete from public.slo_tickets where digest=repeat('a',64);
 assert found;
 delete from public.slo_refs;
 assert found;
 delete from storage.objects;
 assert found;
end$$;
