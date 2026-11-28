-- Private Supabase Storage buckets. Only the API (secret key / service role) reads or writes objects:
-- no storage.objects policies are granted to `anon` or `authenticated`, so RLS denies all client access.
-- Guarded so local/test databases without Supabase's storage schema skip it.
-- Bucket names use the default STORAGE_BUCKET_PREFIX "beevo"; a different prefix needs the same buckets created.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values
      ('beevo-exports', 'beevo-exports', false, 52428800, array['application/json']),
      ('beevo-evidence', 'beevo-evidence', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end
$$;
