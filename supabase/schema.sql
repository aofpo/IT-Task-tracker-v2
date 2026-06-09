-- IT Task Tracker Supabase schema
-- Run this file once in Supabase SQL Editor before deploying the app.

create table if not exists public.app_users (
  id text primary key,
  username text not null unique,
  password text not null default '1234',
  role text not null default 'staff' check (role in ('admin', 'staff')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb
);

create table if not exists public.tickets (
  id text primary key,
  ticket_no text not null unique,
  requester text,
  department text,
  title text,
  status text not null default 'New',
  priority text not null default 'Normal',
  due_date date,
  movement_type text not null default 'Issue Asset',
  assign_to text,
  assignees jsonb not null default '[]'::jsonb,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  payload jsonb not null default '{}'::jsonb
);

create index if not exists tickets_ticket_no_idx on public.tickets(ticket_no);
create index if not exists tickets_status_idx on public.tickets(status);
create index if not exists tickets_due_date_idx on public.tickets(due_date);
create index if not exists tickets_movement_type_idx on public.tickets(movement_type);
create index if not exists tickets_updated_at_idx on public.tickets(updated_at desc);

alter table public.app_users enable row level security;
alter table public.tickets enable row level security;

-- MVP policy: allow the Vercel frontend anon key to read/write app data.
-- For production, replace this with Supabase Auth + per-user policies.
drop policy if exists "app_users_mvp_read" on public.app_users;
drop policy if exists "app_users_mvp_insert" on public.app_users;
drop policy if exists "app_users_mvp_update" on public.app_users;
drop policy if exists "app_users_mvp_delete" on public.app_users;
create policy "app_users_mvp_read" on public.app_users for select to anon using (true);
create policy "app_users_mvp_insert" on public.app_users for insert to anon with check (true);
create policy "app_users_mvp_update" on public.app_users for update to anon using (true) with check (true);
create policy "app_users_mvp_delete" on public.app_users for delete to anon using (true);

drop policy if exists "tickets_mvp_read" on public.tickets;
drop policy if exists "tickets_mvp_insert" on public.tickets;
drop policy if exists "tickets_mvp_update" on public.tickets;
drop policy if exists "tickets_mvp_delete" on public.tickets;
create policy "tickets_mvp_read" on public.tickets for select to anon using (true);
create policy "tickets_mvp_insert" on public.tickets for insert to anon with check (true);
create policy "tickets_mvp_update" on public.tickets for update to anon using (true) with check (true);
create policy "tickets_mvp_delete" on public.tickets for delete to anon using (true);
