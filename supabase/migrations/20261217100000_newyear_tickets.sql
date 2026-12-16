-- Tickets of the 2026-2027 New Year's Eve party, sold on /NewYear27 through HelloAsso.
-- Only the server (service key) reads and writes this table: RLS is on, with no policy, on purpose.
create table if not exists public.newyear_tickets (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text not null,
  guests jsonb not null default '[]'::jsonb,
  places int not null check (places between 1 and 10),
  total_cents int not null check (total_cents > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  sandbox boolean not null default false,
  checkout_id bigint,
  ha_order_id bigint,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists newyear_tickets_status_idx on public.newyear_tickets (status, created_at);
alter table public.newyear_tickets enable row level security;
revoke all on public.newyear_tickets from anon, authenticated;
