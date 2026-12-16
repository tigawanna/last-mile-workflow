-- Bank statements uploaded for reconciliation. Private; admins only. The server
-- uploads with the service role and keeps the file so a run can be traced to it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'statements',
  'statements',
  false,
  10485760,
  array[
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy statements_select_admin
on storage.objects for select
to authenticated
using (bucket_id = 'statements' and (select private.is_admin()));
