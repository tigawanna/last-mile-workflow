insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-proof',
  'payment-proof',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy payment_proof_select_active_member
on storage.objects for select
to authenticated
using (
  bucket_id = 'payment-proof'
  and (select private.has_app_access())
);

create policy payment_proof_insert_active_member
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'payment-proof'
  and (select private.has_app_access())
);

create policy payment_proof_update_active_member
on storage.objects for update
to authenticated
using (
  bucket_id = 'payment-proof'
  and (select private.has_app_access())
)
with check (
  bucket_id = 'payment-proof'
  and (select private.has_app_access())
);

create policy payment_proof_delete_admin
on storage.objects for delete
to authenticated
using (
  bucket_id = 'payment-proof'
  and (select private.is_admin())
);
