-- Apply before enabling SLOPLESS_ORIGINALS=1. MCP continues to receive JPEGs only.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('slopless-originals','slopless-originals',false,4194304,array['application/octet-stream']);

create policy slo_original_member on storage.objects as restrictive to authenticated
  using (bucket_id <> 'slopless-originals' or (
    (storage.foldername(name))[1]=(select auth.uid()::text)
    and coalesce(auth.jwt()->>'is_anonymous','false') <> 'true'
    and (select auth.jwt()->>'client_id') is null
  ));
create policy slo_original_read on storage.objects for select to authenticated
  using (bucket_id='slopless-originals');
create policy slo_original_add on storage.objects for insert to authenticated
  with check (bucket_id='slopless-originals');
create policy slo_original_delete on storage.objects for delete to authenticated
  using (bucket_id='slopless-originals');
