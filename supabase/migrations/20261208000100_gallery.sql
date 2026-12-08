create table public.gallery_photos (
  id         uuid primary key default gen_random_uuid(),
  image_path text not null,
  created_at timestamptz not null default now()
);

alter table public.gallery_photos enable row level security;
grant select on public.gallery_photos to anon, authenticated;
grant insert, delete on public.gallery_photos to authenticated;

create policy gallery_photos_read on public.gallery_photos
  for select to anon, authenticated using (true);
create policy gallery_photos_insert on public.gallery_photos
  for insert to authenticated with check (public.is_owner());
create policy gallery_photos_delete on public.gallery_photos
  for delete to authenticated using (public.is_owner());

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gallery_photos'
    ) then
    alter publication supabase_realtime add table public.gallery_photos;
  end if;
end $$;
