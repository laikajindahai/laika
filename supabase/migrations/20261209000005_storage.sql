-- Private bucket for case photos. No storage policies: only the service role (server) reads or writes,
-- and the app hands out short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('case-photos', 'case-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false;
