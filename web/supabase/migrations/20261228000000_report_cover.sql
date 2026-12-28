-- The standing cover of the monthly report (PRD v2 §12.16), in the private bucket "sampul" under one fixed name.
-- The Kadiv replaces it in place (upsert, so a failed upload keeps the old one); leaders read it. Staff do not see it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sampul', 'sampul', false, 10485760, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "sampul read" on storage.objects for select to authenticated
  using (bucket_id = 'sampul' and app.my_role() in ('kadiv', 'kadep'));
create policy "sampul upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'sampul' and name = 'laporan' and app.my_role() = 'kadiv');
create policy "sampul replace" on storage.objects for update to authenticated
  using (bucket_id = 'sampul' and app.my_role() = 'kadiv')
  with check (bucket_id = 'sampul' and name = 'laporan' and app.my_role() = 'kadiv');
