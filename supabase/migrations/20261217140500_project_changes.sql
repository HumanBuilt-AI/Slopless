-- Keep reference IDs, image paths and pending uploads stable through renames.
alter table public.slo_refs drop constraint slo_refs_owner_project_fkey,
  add foreign key (owner,project) references public.slo_projects(owner,name) on update cascade;
alter table public.slo_tickets drop constraint slo_tickets_owner_project_fkey,
  add foreign key (owner,project) references public.slo_projects(owner,name) on update cascade;
grant update(name), delete on public.slo_projects to authenticated;
create policy project_rename on public.slo_projects for update to authenticated
  using (owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null)
  with check (owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null);
create policy project_remove on public.slo_projects for delete to authenticated
  using (owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null);

-- Only first-party users can queue or remove files in their own bucket folder.
create table public.slo_pending_images (
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  id uuid not null, primary key(owner,id)
);
alter table public.slo_pending_images enable row level security;
revoke all on public.slo_pending_images from public,anon,authenticated;
grant select,insert,delete on public.slo_pending_images to authenticated;
create policy pending_owner on public.slo_pending_images for all to authenticated
  using (owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null)
  with check (owner=(select auth.uid()) and (select auth.jwt()->>'client_id') is null);

create function public.slo_change_project(original text, new_name text, move_to text,
  keep_refs boolean default false, confirmed_ids uuid[] default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  who uuid := auth.uid();
  deleted_count integer;
begin
  if who is null or auth.jwt()->>'client_id' is not null then
    raise insufficient_privilege;
  end if;
  perform 1 from public.slo_projects where owner=who and name=original for update;
  if not found then raise exception 'Project no longer exists'; end if;
  if new_name is not null then
    update public.slo_projects set name=new_name where owner=who and name=original;
  else
    if confirmed_ids is not null then
      if move_to is not null or cardinality(confirmed_ids)=0 then raise exception 'Invalid confirmation'; end if;
      with removed as (
        delete from public.slo_refs where owner=who and project=original and id=any(confirmed_ids) returning id
      ) insert into public.slo_pending_images(id) select id from removed;
      get diagnostics deleted_count = row_count;
      if deleted_count<>cardinality(confirmed_ids) then raise exception 'References changed'; end if;
      -- Any new, unconfirmed references block the project delete via the foreign key.
    end if;
    if keep_refs and move_to is not null then
      insert into public.slo_projects(name) values(move_to) on conflict do nothing;
    end if;
    if move_to is not null then
      if move_to=original or not exists (select 1 from public.slo_projects where owner=who and name=move_to)
        then raise exception 'Choose another project'; end if;
      update public.slo_refs set project=move_to where owner=who and project=original;
    end if;
    delete from public.slo_tickets where owner=who and project=original;
    -- Without a destination the foreign key blocks deleting a nonempty project.
    delete from public.slo_projects where owner=who and name=original;
  end if;
  update public.slo_directions d set revision=d.revision+1,
    settings=jsonb_set(d.settings,'{assignments}', coalesce((
      select jsonb_agg(case when a->>'project'=original
        then jsonb_set(a,'{project}',to_jsonb(new_name)) else a end)
      from jsonb_array_elements(d.settings->'assignments') a
      where new_name is not null or a->>'project'<>original
    ),'[]'::jsonb))
    where d.owner=who;
end $$;
revoke all on function public.slo_change_project(text,text,text,boolean,uuid[]) from public,anon;
grant execute on function public.slo_change_project(text,text,text,boolean,uuid[]) to authenticated;
