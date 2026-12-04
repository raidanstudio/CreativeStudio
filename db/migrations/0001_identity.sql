-- 0001 — identity and tenancy.
--
-- Every row in this schema belongs to exactly one tenant, and membership is the only thing that
-- grants visibility. Nothing here depends on a Supabase-only schema, so the same files run against
-- a plain PostgreSQL in tests.

-- The roles Supabase uses for a request. Supabase creates them; a bare PostgreSQL does not, and the
-- migrations must still be runnable to be testable. `anon` is created so the RLS migration can
-- revoke from it by name rather than assuming the role exists.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
end
$$;

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name text not null
    check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);

comment on table public.tenants is
  'A studio workspace. Every other table reaches it through tenant_id.';

create type public.member_role as enum
  ('owner', 'producer', 'writer', 'artist', 'reviewer', 'viewer');

create table public.members (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

comment on table public.members is
  'Who may see a tenant. Rows are created by the service role during onboarding; authenticated users may manage them only as owners.';

create index members_user_id_idx on public.members (user_id);

-- A user id comes from the verified JWT, never from a header the caller can set. Supabase exposes it
-- as a session setting; reading the GUC directly keeps the policies portable and testable.
create or replace function public.current_user_id()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;

comment on function public.current_user_id() is
  'The caller''s user id from the Supabase JWT claims, or null when unauthenticated.';

-- SECURITY DEFINER on purpose: a policy on public.members that queried public.members would
-- recurse. The function runs as the migration owner (who bypasses RLS) and answers one question.
create or replace function public.is_tenant_member(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.members
    where members.tenant_id = target_tenant
      and members.user_id = public.current_user_id()
  )
$$;

create or replace function public.is_tenant_owner(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.members
    where members.tenant_id = target_tenant
      and members.user_id = public.current_user_id()
      and members.role = 'owner'
  )
$$;

-- Viewers are members but not authors: reads are for every member, writes are for the rest.
create or replace function public.can_write_tenant(target_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.members
    where members.tenant_id = target_tenant
      and members.user_id = public.current_user_id()
      and members.role <> 'viewer'
  )
$$;
