-- =====================================================================
-- Hevy WebApp (IronLog) - Supabase PostgreSQL Schema + Row Level Security
-- Run this once in Supabase SQL Editor (https://supabase.com/dashboard)
-- =====================================================================

-- 1. User State / Synced Workspace Document (fast, atomic cloud sync per Google user)
-- Plus normalized workout/routine tables for querying & analytics

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  weight_unit text not null default 'kg' check (weight_unit in ('kg', 'lbs')),
  default_rest_sec integer not null default 90,
  updated_at timestamptz not null default now()
);

create table if not exists public.routine_folders (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.routines (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  folder_id text references public.routine_folders(id) on delete set null,
  title text not null,
  notes text default '',
  exercises jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.workouts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id text,
  title text not null,
  notes text default '',
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_sec integer not null default 0,
  total_volume numeric not null default 0,
  total_sets integer not null default 0,
  exercises jsonb not null default '[]'::jsonb,
  prs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_exercises (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  muscle_group text not null,
  equipment text not null default 'Other',
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.body_measurements (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_date date not null,
  weight_kg numeric,
  body_fat_pct numeric,
  notes text default '',
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (each Google user can ONLY read/write their own rows)
alter table public.user_profiles enable row level security;
alter table public.routine_folders enable row level security;
alter table public.routines enable row level security;
alter table public.workouts enable row level security;
alter table public.custom_exercises enable row level security;
alter table public.body_measurements enable row level security;

-- Grant table permissions to authenticated role (required alongside RLS in newer Supabase)
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.user_profiles,
  public.routine_folders,
  public.routines,
  public.workouts,
  public.custom_exercises,
  public.body_measurements
to authenticated;

create policy "Users manage own profile" on public.user_profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users manage own routine_folders" on public.routine_folders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own routines" on public.routines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own workouts" on public.workouts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own custom_exercises" on public.custom_exercises
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own body_measurements" on public.body_measurements
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
