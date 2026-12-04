-- 0003 — shots, approvals and the audit trail.
--
-- Approvals are records, not flags: inserting an `approved` row for writing/visuals sets the
-- corresponding project timestamp, which is what the stage CHECK reads. That ordering is why the
-- trigger is SECURITY DEFINER — a writer may record their own approval without holding an
-- unconditional UPDATE grant on projects.

create type public.shot_status as enum
  ('planned', 'prompted', 'rendering', 'review', 'accepted', 'rejected');

create type public.approval_target as enum
  ('writing', 'visuals', 'asset', 'shot', 'final');

create type public.approval_decision as enum
  ('approved', 'rejected');

create table public.shots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  project_id uuid not null,
  scene_no integer not null check (scene_no >= 1),
  shot_no integer not null check (shot_no >= 1),
  description text check (description is null or char_length(description) <= 4000),
  status public.shot_status not null default 'planned',
  provider text check (provider is null or char_length(provider) <= 80),
  model text check (model is null or char_length(model) <= 120),
  prompt_text text check (prompt_text is null or char_length(prompt_text) <= 20000),
  prompt_version text check (prompt_version is null or char_length(prompt_version) <= 80),
  -- Zero-cost policy in the schema: a paid shot cannot be stored without a deliberate migration.
  estimated_cost_usd numeric(12, 2) not null default 0 check (estimated_cost_usd = 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, scene_no, shot_no),
  foreign key (tenant_id, project_id)
    references public.projects (tenant_id, id) on delete cascade
);

comment on table public.shots is
  'One camera shot. estimated_cost_usd is constrained to 0 while the zero-cost policy holds.';

create index shots_tenant_project_idx on public.shots (tenant_id, project_id);

create trigger shots_touch
  before update on public.shots
  for each row execute function public.touch_asset();

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  project_id uuid not null,
  target_kind public.approval_target not null,
  target_id uuid,
  decision public.approval_decision not null,
  decided_by uuid not null,
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  -- An asset or shot approval must name its target; project-level approvals must not.
  constraint approvals_target_matches_kind check (
    (target_kind in ('asset', 'shot') and target_id is not null)
    or (target_kind in ('writing', 'visuals', 'final') and target_id is null)
  ),
  foreign key (tenant_id, project_id)
    references public.projects (tenant_id, id) on delete cascade
);

comment on table public.approvals is
  'Append-only decision record. Approving writing/visuals stamps the project via trigger.';

create index approvals_tenant_project_idx on public.approvals (tenant_id, project_id, created_at desc);

create trigger approvals_append_only
  before update or delete on public.approvals
  for each row execute function public.reject_row_mutation();

create or replace function public.apply_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.decision <> 'approved' then
    return new;
  end if;

  if new.target_kind = 'writing' then
    update public.projects
       set writing_approved_at = coalesce(writing_approved_at, new.created_at)
     where tenant_id = new.tenant_id
       and id = new.project_id;
  elsif new.target_kind = 'visuals' then
    update public.projects
       set visuals_approved_at = coalesce(visuals_approved_at, new.created_at)
     where tenant_id = new.tenant_id
       and id = new.project_id;
  end if;

  return new;
end
$$;

comment on function public.apply_approval() is
  'Stamps projects.writing_approved_at / visuals_approved_at when an approval row is inserted.';

create trigger approvals_apply
  after insert on public.approvals
  for each row execute function public.apply_approval();

create table public.audit_events (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  actor_id uuid,
  action text not null check (char_length(btrim(action)) between 1 and 120),
  target_kind text check (target_kind is null or char_length(target_kind) <= 60),
  target_id uuid,
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object'),
  created_at timestamptz not null default now()
);

comment on table public.audit_events is
  'Append-only log of who did what. Never updated, never deleted.';

create index audit_events_tenant_created_idx on public.audit_events (tenant_id, created_at desc);

create trigger audit_events_append_only
  before update or delete on public.audit_events
  for each row execute function public.reject_row_mutation();
