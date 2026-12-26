-- Unidulo v2, fourth migration: invite-only accounts for buyers and manufacturers.
-- Run after 0003_orders.sql. It only adds things.
--
-- How it works:
--   the owner clicks Invite on a person in the console; the server creates a
--     Supabase Auth user for that email and links it to the person here;
--   the person signs in at /account/login with an emailed one-time link or code
--     (Supabase checks the link or code; there is no password and no sign-up);
--   a successful sign-in starts a session of our own, kept in account_sessions,
--     so turning access off ends it at once.

-- 1. A person can have an account. ------------------------------------------------------

alter table public.people
  -- The Supabase Auth user made for this person when they were first invited.
  -- Kept when access is turned off, so a later invite reuses the same account.
  add column user_id uuid unique references auth.users (id) on delete set null,
  -- none: never invited. on: may sign in. off: the owner turned access off.
  add column access text not null default 'none' check (access in ('none', 'on', 'off')),
  add column invited_at timestamptz,
  add column last_sign_in_at timestamptz;

-- 2. Signed-in sessions. -------------------------------------------------------------------
-- The browser holds a long random token in a cookie; only its SHA-256 fingerprint
-- is stored here, so a copy of this table can't be used to sign in.

create table public.account_sessions (
  id              uuid primary key default gen_random_uuid(),
  token_hash      text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  person_id       uuid not null references public.people (id) on delete cascade,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null
);

create index account_sessions_person_idx on public.account_sessions (person_id);

-- 3. Requests for a sign-in email, kept for a day to limit how many can be sent. ----------
-- Holds fingerprints only: never the email address or the IP address itself.

create table public.sign_in_requests (
  id              bigint generated always as identity primary key,
  email_hash      text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  ip_hash         text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  created_at      timestamptz not null default now()
);

create index sign_in_requests_email_idx on public.sign_in_requests (email_hash, created_at);
create index sign_in_requests_ip_idx on public.sign_in_requests (ip_hash, created_at);

-- 4. The same lock as every other table: Row Level Security on, no policies, so
-- only the server (with the secret service-role key) can read or write.

alter table public.account_sessions enable row level security;
alter table public.sign_in_requests enable row level security;

revoke all on public.account_sessions, public.sign_in_requests from anon, authenticated;
revoke all on sequence public.sign_in_requests_id_seq from anon, authenticated;
