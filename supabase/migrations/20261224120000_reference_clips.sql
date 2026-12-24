-- Short GIF and MP4 originals sit beside each reference's still image, in the same private folder.
-- The existing owner policies on storage.objects already cover them.
update storage.buckets
  set file_size_limit = 26214400,
    allowed_mime_types = array['image/jpeg','image/gif','video/mp4']
  where id = 'slopless';
