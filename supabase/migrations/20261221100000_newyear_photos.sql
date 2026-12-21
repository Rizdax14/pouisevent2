-- Live photo wall of the New Year's Eve party. Server-only table (RLS on, no policy); files in a public bucket
-- under random names. Everything is erased on 31 January 2027 (daily Vercel cron → /api/newyear/photo-purge).
create table if not exists public.newyear_photos (
  id uuid primary key,
  path text not null,
  name text,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.newyear_photos enable row level security;
revoke all on public.newyear_photos from anon, authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('newyear-photos', 'newyear-photos', true, 3145728, array['image/jpeg'])
on conflict (id) do nothing;
