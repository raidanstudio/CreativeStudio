-- 0002 — projects, assets and immutable asset versions.
--
-- Rules the database enforces so no application path can bypass them:
--   * no project reaches production/review/final while either creative approval is missing;
--   * an asset row is metadata plus an R2 key — bytes never enter Postgres;
--   * versions are append-only and unique per asset, so an overwrite is impossible rather than unlikely;
--   * every child row carries tenant_id and references (tenant_id, parent_id), so a row cannot
--     point at another tenant's parent even when a service role bypasses RLS.

create type public.project_stage as enum
  ('writing', 'visual_development', 'production', 'review', 'final');

create type public.asset_kind as enum
  ('script', 'reference', 'storyboard', 'render', 'audio', 'document', 'other');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  logline text check (logline is null or char_length(logline) <= 2000),
  stage public.project_stage not null default 'writing',
  writing_approved_at timestamptz,
  visuals_approved_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The pipeline gate, in the table itself: docs/EXECUTION-PLAN.md forbids Production until
  -- Writing and Visual Development have explicit approved states.
  constraint projects_stage_requires_approvals check (
    stage not in ('production', 'review', 'final')
    or (writing_approved_at is not null and visuals_approved_at is not null)
  ),
  -- Needed as the target of the composite foreign keys below.
  unique (tenant_id, id)
);

comment on table public.projects is
  'One production. stage is gated by both creative approvals; children reference (tenant_id, id).';

create index projects_tenant_stage_idx on public.projects (tenant_id, stage);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  project_id uuid not null,
  kind public.asset_kind not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  mime_type text not null check (mime_type ~ '^[a-z]+/[a-z0-9.+-]+$'),
  latest_version integer not null default 0 check (latest_version >= 0),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, project_id)
    references public.projects (tenant_id, id) on delete cascade
);

comment on table public.assets is
  'Asset metadata only. The bytes live in R2 and are addressed by asset_versions.r2_key.';

create index assets_tenant_project_idx on public.assets (tenant_id, project_id);

create table public.asset_versions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  asset_id uuid not null,
  version integer not null check (version >= 1),
  r2_key text not null check (char_length(r2_key) between 1 and 1024),
  size_bytes bigint not null check (size_bytes >= 0),
  checksum_sha256 text not null check (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  -- One object key, one version: an upload cannot silently replace another upload.
  unique (r2_key),
  unique (asset_id, version),
  foreign key (tenant_id, asset_id)
    references public.assets (tenant_id, id) on delete cascade
);

comment on table public.asset_versions is
  'Append-only. A new upload is a new row; history is never edited or deleted.';

create index asset_versions_tenant_asset_idx on public.asset_versions (tenant_id, asset_id);

-- ---------------------------------------------------------------------------------------------
-- Shared immutability guard. Used by asset_versions here and by audit_events in 0003.
-- TRUNCATE (used by the test fixtures) is a separate trigger event and is intentionally allowed.
-- ---------------------------------------------------------------------------------------------
create or replace function public.reject_row_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'table %.% is append-only (% rejected)', tg_table_schema, tg_table_name, tg_op
    using errcode = 'restrict_violation',
          hint = 'Insert a new row instead of changing history.';
end
$$;

comment on function public.reject_row_mutation() is
  'BEFORE UPDATE OR DELETE trigger: refuses to rewrite history.';

create trigger asset_versions_append_only
  before update or delete on public.asset_versions
  for each row execute function public.reject_row_mutation();

-- Keep assets.latest_version truthful without asking the client to remember it.
create or replace function public.bump_asset_version()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.assets
     set latest_version = greatest(latest_version, new.version)
   where tenant_id = new.tenant_id
     and id = new.asset_id;
  return null;
end
$$;

create trigger asset_versions_bump_asset
  after insert on public.asset_versions
  for each row execute function public.bump_asset_version();

-- updated_at and revision are maintained by the table, not trusted from the caller.
create or replace function public.touch_project()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.revision := old.revision + 1;
  return new;
end
$$;

create trigger projects_touch
  before update on public.projects
  for each row execute function public.touch_project();

create or replace function public.touch_asset()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

create trigger assets_touch
  before update on public.assets
  for each row execute function public.touch_asset();
