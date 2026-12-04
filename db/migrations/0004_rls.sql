-- 0004 — row-level security.
--
-- Default posture: nothing is readable by a request role until a policy says so. `anon` gets no
-- table privileges at all, so a missing policy fails closed even if a future grant appears.
-- Service roles (the Supabase service key, the migration owner) keep their bypass; the composite
-- foreign keys in 0002/0003 are what protect one tenant from another in that path.

alter table public.tenants enable row level security;
alter table public.members enable row level security;
alter table public.projects enable row level security;
alter table public.assets enable row level security;
alter table public.asset_versions enable row level security;
alter table public.shots enable row level security;
alter table public.approvals enable row level security;
alter table public.audit_events enable row level security;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all tables in schema public from public;
revoke all on all sequences in schema public from public;

grant usage on schema public to authenticated;

grant select, update on public.tenants to authenticated;
grant select, insert, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.assets to authenticated;
-- Versions are append-only by trigger; the missing UPDATE/DELETE grants make it true twice.
grant select, insert on public.asset_versions to authenticated;
grant select, insert, update, delete on public.shots to authenticated;
grant select, insert on public.approvals to authenticated;
grant select, insert on public.audit_events to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Tenants: read for members, rename for owners. Creation stays with the service role — a user
-- cannot grant themselves a workspace, and membership rows are what make a workspace exist.
-- ---------------------------------------------------------------------------------------------
create policy tenants_select on public.tenants
  for select to authenticated
  using (public.is_tenant_member(id));

create policy tenants_update on public.tenants
  for update to authenticated
  using (public.is_tenant_owner(id))
  with check (public.is_tenant_owner(id));

-- Members: everyone in the tenant can see the roster; only owners change it.
create policy members_select on public.members
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy members_insert on public.members
  for insert to authenticated
  with check (public.is_tenant_owner(tenant_id));

create policy members_update on public.members
  for update to authenticated
  using (public.is_tenant_owner(tenant_id))
  with check (public.is_tenant_owner(tenant_id));

create policy members_delete on public.members
  for delete to authenticated
  using (public.is_tenant_owner(tenant_id));

-- Projects: read for members, write for non-viewers, delete for owners.
create policy projects_select on public.projects
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy projects_insert on public.projects
  for insert to authenticated
  with check (public.can_write_tenant(tenant_id));

create policy projects_update on public.projects
  for update to authenticated
  using (public.can_write_tenant(tenant_id))
  with check (public.can_write_tenant(tenant_id));

create policy projects_delete on public.projects
  for delete to authenticated
  using (public.is_tenant_owner(tenant_id));

-- Assets: same shape as projects.
create policy assets_select on public.assets
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy assets_insert on public.assets
  for insert to authenticated
  with check (public.can_write_tenant(tenant_id));

create policy assets_update on public.assets
  for update to authenticated
  using (public.can_write_tenant(tenant_id))
  with check (public.can_write_tenant(tenant_id));

create policy assets_delete on public.assets
  for delete to authenticated
  using (public.is_tenant_owner(tenant_id));

-- Versions: insert and read only. No UPDATE/DELETE policy exists, and none is granted.
create policy asset_versions_select on public.asset_versions
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy asset_versions_insert on public.asset_versions
  for insert to authenticated
  with check (public.can_write_tenant(tenant_id));

-- Shots: full lifecycle for non-viewers.
create policy shots_select on public.shots
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy shots_insert on public.shots
  for insert to authenticated
  with check (public.can_write_tenant(tenant_id));

create policy shots_update on public.shots
  for update to authenticated
  using (public.can_write_tenant(tenant_id))
  with check (public.can_write_tenant(tenant_id));

create policy shots_delete on public.shots
  for delete to authenticated
  using (public.is_tenant_owner(tenant_id));

-- Approvals: a record is written once and read by the tenant. No update, no delete.
create policy approvals_select on public.approvals
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy approvals_insert on public.approvals
  for insert to authenticated
  with check (public.can_write_tenant(tenant_id));

-- Audit: append and read. Writing an event is a normal part of any action.
create policy audit_events_select on public.audit_events
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy audit_events_insert on public.audit_events
  for insert to authenticated
  with check (public.can_write_tenant(tenant_id));
