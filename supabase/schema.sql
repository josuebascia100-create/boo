-- ---------------------------------------------------------------------------
-- Boo! licence backend — Supabase schema
--
-- Run this once in Supabase → SQL Editor → New query → paste → Run.
-- All three tables are locked down with RLS and have no client policies, so
-- only the service-role key (used by /api/license on Vercel) can read/write.
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- licenses
-- ---------------------------------------------------------------------------
create table if not exists public.licenses (
  id            uuid primary key default gen_random_uuid(),
  license_key   text not null unique,
  plan          text not null check (plan in ('1D','3D','1W','1M','3M','LT')),
  status        text not null default 'active' check (status in ('active','blocked')),
  hwid          text,
  account       text,
  note          text,
  last_ip       text,
  created_at    timestamptz not null default now(),
  activated_at  timestamptz,
  expires_at    timestamptz,
  last_seen_at  timestamptz
);

-- Migration for databases created before account binding (idempotent).
alter table public.licenses add column if not exists account text;

create index if not exists licenses_status_idx on public.licenses (status);
create index if not exists licenses_created_idx on public.licenses (created_at desc);

-- ---------------------------------------------------------------------------
-- license_events — audit trail shown to admins
-- ---------------------------------------------------------------------------
create table if not exists public.license_events (
  id          bigint generated always as identity primary key,
  license_id  uuid references public.licenses (id) on delete cascade,
  event       text not null,
  detail      text,
  created_at  timestamptz not null default now()
);

create index if not exists license_events_license_idx on public.license_events (license_id, created_at desc);

-- ---------------------------------------------------------------------------
-- launcher_releases — newest published row drives the in-app update notice
-- ---------------------------------------------------------------------------
create table if not exists public.launcher_releases (
  id          uuid primary key default gen_random_uuid(),
  version     text not null,
  file_url    text not null,
  sha256      text,
  notes       text,
  mandatory   boolean not null default false,
  published   boolean not null default true,
  created_at  timestamptz not null default now()
);

create index if not exists launcher_releases_published_idx
  on public.launcher_releases (published, created_at desc);

-- ---------------------------------------------------------------------------
-- Lock everything behind the service role
-- ---------------------------------------------------------------------------
alter table public.licenses          enable row level security;
alter table public.license_events    enable row level security;
alter table public.launcher_releases enable row level security;

-- No policies on purpose: anon/authenticated keys get zero access.
-- /api/license authenticates with the service role, which bypasses RLS.

-- ---------------------------------------------------------------------------
-- Optional helper: seed the first launcher release once the file is uploaded.
-- Replace the URL with the public download location (Vercel Blob, GitHub
-- release asset, or a file in /downloads on the site).
-- ---------------------------------------------------------------------------
-- insert into public.launcher_releases (version, file_url, notes, mandatory)
-- values (
--   '1.0.1',
--   'https://boocheat.vercel.app/downloads/Boo.exe',
--   'Faster snapshot, online licences, Settings tab.',
--   false
-- );
