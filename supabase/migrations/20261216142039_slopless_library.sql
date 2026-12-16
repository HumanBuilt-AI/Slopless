-- Private, invite-only library. OAuth clients may read and request an upload,
-- while writing a reference requires the designer's first-party session.
create table public.slo_projects (
 owner uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check (name=btrim(name) and length(name) between 1 and 60),
 created timestamptz not null default now(), primary key(owner,name)
);
create unique index slo_projects_unique on public.slo_projects(owner, lower(name));
create table public.slo_refs (
 owner uuid not null default auth.uid(), id uuid not null, project text not null,
 meta jsonb not null check(jsonb_typeof(meta)='object' and octet_length(meta::text)<32768),
 created timestamptz not null default now(), primary key(owner,id),
 foreign key(owner,project) references public.slo_projects(owner,name)
);
create index slo_refs_project on public.slo_refs(owner,project,created desc);
create table public.slo_tickets (
 owner uuid not null default auth.uid(), digest text not null check(length(digest)=64),
 expires bigint not null check(expires <= extract(epoch from now())*1000+960000),
 project text not null, note text not null check(length(note)<=1200), source text not null check(length(source)<=1000),
 primary key(owner,digest), foreign key(owner,project) references public.slo_projects(owner,name)
);
create index slo_ticket_expiry on public.slo_tickets(owner,expires);
alter table public.slo_refs enable row level security;
alter table public.slo_projects enable row level security;
alter table public.slo_tickets enable row level security;
revoke all on public.slo_refs,public.slo_projects,public.slo_tickets from public,anon,authenticated;
grant select,insert on public.slo_projects to authenticated;
grant select,insert,delete,update on public.slo_refs to authenticated;
grant select,insert,delete on public.slo_tickets to authenticated;
create policy projects_read on public.slo_projects for select to authenticated using(owner=(select auth.uid()));
create policy project_create on public.slo_projects for insert to authenticated with check(owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null);
create policy refs_read on public.slo_refs for select to authenticated using(owner=(select auth.uid()));
create policy refs_write on public.slo_refs for all to authenticated
 using(owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null)
 with check(owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null);
create policy tickets_owner on public.slo_tickets for all to authenticated
 using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('slopless','slopless',false,6291456,array['image/jpeg']);
create policy slo_image_read on storage.objects for select to authenticated
 using(bucket_id='slopless' and (storage.foldername(name))[1]=(select auth.uid()::text));
create policy slo_image_add on storage.objects for insert to authenticated
 with check(bucket_id='slopless' and (storage.foldername(name))[1]=(select auth.uid()::text) and (select auth.jwt()->>'client_id') is null);
create policy slo_image_delete on storage.objects for delete to authenticated
 using(bucket_id='slopless' and (storage.foldername(name))[1]=(select auth.uid()::text) and (select auth.jwt()->>'client_id') is null);
