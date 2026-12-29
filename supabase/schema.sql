-- AquaSense AI — Supabase Postgres Schema & Row Level Security (RLS)
-- Paste and run this once in: Supabase Dashboard -> SQL Editor -> New Query

-- 1. Operator Profiles Table (linked 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'Water Quality Operator',
  organization text not null default 'AquaSense Field Lab',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Water Quality Scan History Table
create table if not exists public.water_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null default 'Manual Sample',
  source text not null check (source in ('live', 'demo')),
  -- Input sensor request
  temp numeric(6, 2) not null,
  tds numeric(10, 2) not null,
  ec_input numeric(10, 2),
  ph numeric(4, 2) not null,
  -- Verdict & exact JSON payload
  best_suitable_use text not null,
  is_usable boolean not null,
  led_alert text not null check (led_alert in ('GREEN', 'YELLOW', 'RED')),
  wqi_primary numeric(5, 2) not null,
  reason text not null,
  request_payload jsonb not null,
  response_payload jsonb not null,
  created_at timestamptz not null default now()
);

-- Index for fast user-scoped descending history queries
create index if not exists idx_water_scans_user_created_at
  on public.water_scans (user_id, created_at desc);

-- Optional filter index by alert level per user
create index if not exists idx_water_scans_user_led_alert
  on public.water_scans (user_id, led_alert);

-- 3. Explicit Grants (required when Data API auto-expose is disabled)
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.water_scans to authenticated;

-- 4. Enable Row Level Security on every exposed table
alter table public.profiles enable row level security;
alter table public.water_scans enable row level security;

-- 5. Profiles RLS Policies (strictly scoped to owning authenticated user)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 6. Water Scans RLS Policies (strictly scoped to owning authenticated user)
drop policy if exists "water_scans_select_own" on public.water_scans;
create policy "water_scans_select_own"
  on public.water_scans for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "water_scans_insert_own" on public.water_scans;
create policy "water_scans_insert_own"
  on public.water_scans for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "water_scans_update_own" on public.water_scans;
create policy "water_scans_update_own"
  on public.water_scans for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "water_scans_delete_own" on public.water_scans;
create policy "water_scans_delete_own"
  on public.water_scans for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 7. Auto-update updated_at trigger (SECURITY INVOKER)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 8. Auto-create profile row on new Auth user signup
-- Kept non-callable by PUBLIC/anon/authenticated so it is NOT exposed as an RPC endpoint.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, organization)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'operator'), '@', 1)),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'organization'), ''), 'AquaSense Field Lab')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
