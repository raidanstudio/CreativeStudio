-- RaidanStudio operational schema. Canonical project records live in Supabase.
-- Media binaries live in R2; the Windows workstation keeps the local production mirror.
CREATE SCHEMA IF NOT EXISTS studio;
REVOKE ALL ON SCHEMA studio FROM PUBLIC;
GRANT USAGE ON SCHEMA studio TO service_role;

CREATE TABLE IF NOT EXISTS studio.series (
  id text PRIMARY KEY,
  title text NOT NULL,
  logline text,
  status text NOT NULL DEFAULT 'development'
    CHECK (status IN ('development','active','on_hold','completed','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.episodes (
  id text PRIMARY KEY,
  series_id text NOT NULL REFERENCES studio.series(id),
  episode_number integer NOT NULL CHECK (episode_number > 0),
  title text NOT NULL,
  script_status text NOT NULL DEFAULT 'draft'
    CHECK (script_status IN ('draft','review','approved','locked')),
  production_status text NOT NULL DEFAULT 'blocked'
    CHECK (production_status IN ('blocked','planning','approved','in_production','review','delivered','archived')),
  source_script_name text,
  source_script_path text,
  target_fps integer NOT NULL DEFAULT 24 CHECK (target_fps BETWEEN 12 AND 60),
  target_resolution text NOT NULL DEFAULT '1920x1080',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(series_id, episode_number)
);

CREATE TABLE IF NOT EXISTS studio.locations (
  id text PRIMARY KEY,
  series_id text NOT NULL REFERENCES studio.series(id),
  name text NOT NULL,
  era text,
  description text,
  design_status text NOT NULL DEFAULT 'not_started'
    CHECK (design_status IN ('not_started','reference_gathering','designing','review','approved')),
  local_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.characters (
  id text PRIMARY KEY,
  series_id text NOT NULL REFERENCES studio.series(id),
  display_name text NOT NULL,
  role text,
  era text,
  description text,
  design_status text NOT NULL DEFAULT 'not_started'
    CHECK (design_status IN ('not_started','reference_gathering','designing','review','approved','retired')),
  character_bible_path text,
  turnaround_path text,
  expression_sheet_path text,
  mouth_chart_path text,
  rig_status text NOT NULL DEFAULT 'not_started'
    CHECK (rig_status IN ('not_started','blocked','in_progress','review','approved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.episodes_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id text NOT NULL REFERENCES studio.episodes(id),
  document_type text NOT NULL
    CHECK (document_type IN ('source_script','directing_script','scene_breakdown','shot_manifest','storyboard','animatic','review')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','review','approved','superseded','archived')),
  source_filename text,
  local_path text,
  r2_key text,
  sha256 text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  UNIQUE(episode_id, document_type, version)
);

CREATE TABLE IF NOT EXISTS studio.scenes (
  id text PRIMARY KEY,
  episode_id text NOT NULL REFERENCES studio.episodes(id),
  scene_number integer NOT NULL CHECK (scene_number > 0),
  scene_code text NOT NULL,
  heading text NOT NULL,
  location_id text REFERENCES studio.locations(id),
  time_of_day text,
  story_era text,
  sequence_order integer NOT NULL,
  dramatic_purpose text,
  transition_in text,
  transition_out text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','review','approved','in_production','complete','held')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(episode_id, scene_number),
  UNIQUE(episode_id, scene_code)
);

CREATE TABLE IF NOT EXISTS studio.scene_characters (
  scene_id text NOT NULL REFERENCES studio.scenes(id) ON DELETE CASCADE,
  character_id text NOT NULL REFERENCES studio.characters(id),
  PRIMARY KEY(scene_id, character_id)
);

CREATE TABLE IF NOT EXISTS studio.shots (
  id text PRIMARY KEY,
  scene_id text NOT NULL REFERENCES studio.scenes(id) ON DELETE CASCADE,
  shot_code text NOT NULL,
  sequence_order integer NOT NULL,
  shot_type text,
  framing text,
  camera_angle text,
  camera_movement text,
  lens_mm integer CHECK (lens_mm IN (14,24,35,50,85,135,200)),
  blocking jsonb NOT NULL DEFAULT '{}'::jsonb,
  action_summary text NOT NULL,
  performance_notes text,
  dialogue_excerpt text,
  emotional_beat text,
  transition_in text,
  transition_out text,
  duration_estimate_seconds numeric(7,2),
  duration_frames integer CHECK (duration_frames IS NULL OR duration_frames > 0),
  fps integer NOT NULL DEFAULT 24 CHECK (fps BETWEEN 12 AND 60),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','review','approved','ready','in_progress','reviewing','approved_shot','held')),
  approval_state text NOT NULL DEFAULT 'not_requested'
    CHECK (approval_state IN ('not_requested','pending','approved','rejected','revision_requested')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(scene_id, shot_code),
  UNIQUE(scene_id, sequence_order)
);

CREATE TABLE IF NOT EXISTS studio.assets (
  id text PRIMARY KEY,
  series_id text NOT NULL REFERENCES studio.series(id),
  asset_type text NOT NULL,
  name text NOT NULL,
  description text,
  source_type text NOT NULL DEFAULT 'provided'
    CHECK (source_type IN ('provided','generated','created_in_dcc','recorded','derived')),
  local_path text,
  r2_key text,
  mime_type text,
  size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
  sha256 text,
  status text NOT NULL DEFAULT 'reference'
    CHECK (status IN ('reference','draft','review','approved','superseded','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.shot_assets (
  shot_id text NOT NULL REFERENCES studio.shots(id) ON DELETE CASCADE,
  asset_id text NOT NULL REFERENCES studio.assets(id),
  usage_role text NOT NULL,
  PRIMARY KEY(shot_id, asset_id, usage_role)
);

CREATE TABLE IF NOT EXISTS studio.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id text REFERENCES studio.episodes(id),
  scene_id text REFERENCES studio.scenes(id),
  shot_id text REFERENCES studio.shots(id),
  job_type text NOT NULL,
  provider text,
  model text,
  provider_job_id text,
  idempotency_key text UNIQUE,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('draft','pending_approval','approved','queued','submitted','running','succeeded','failed','cancelled','unknown')),
  request_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  estimated_cost_usd numeric(12,4),
  actual_cost_usd numeric(12,4),
  submitted_at timestamptz,
  completed_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id text REFERENCES studio.episodes(id),
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  stage text NOT NULL,
  decision text NOT NULL
    CHECK (decision IN ('approved','rejected','revision_requested')),
  reviewer text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.local_nodes (
  id text PRIMARY KEY,
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'offline'
    CHECK (status IN ('offline','online','busy','degraded')),
  capabilities jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_seen_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.local_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id text REFERENCES studio.local_nodes(id),
  action text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval','approved','claimed','running','completed','failed','cancelled')),
  requires_approval boolean NOT NULL DEFAULT true,
  requested_by text,
  approved_by text,
  approved_at timestamptz,
  idempotency_key text UNIQUE,
  result_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.sync_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  direction text NOT NULL CHECK (direction IN ('local_to_r2','r2_to_local','local_to_cloud','cloud_to_local')),
  local_path text,
  r2_key text,
  sha256 text,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','running','succeeded','failed','conflict','skipped')),
  attempts integer NOT NULL DEFAULT 0,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS studio.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text,
  action text NOT NULL,
  entity_type text,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_episodes_series ON studio.episodes(series_id, episode_number);
CREATE INDEX IF NOT EXISTS idx_scenes_episode ON studio.scenes(episode_id, sequence_order);
CREATE INDEX IF NOT EXISTS idx_shots_scene ON studio.shots(scene_id, sequence_order);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON studio.jobs(status, created_at);
CREATE INDEX IF NOT EXISTS idx_local_commands_status ON studio.local_commands(status, created_at);
CREATE INDEX IF NOT EXISTS idx_sync_events_status ON studio.sync_events(status, created_at);
CREATE INDEX IF NOT EXISTS idx_assets_type ON studio.assets(series_id, asset_type);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['series','episodes','locations','characters','episodes_documents','scenes','scene_characters','shots','assets','shot_assets','jobs','approvals','local_nodes','local_commands','sync_events','audit_events']
  LOOP
    EXECUTE format('ALTER TABLE studio.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON studio.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON studio.%I TO service_role', t);
    EXECUTE format('CREATE POLICY service_role_all ON studio.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

REVOKE ALL ON ALL SEQUENCES IN SCHEMA studio FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA studio TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA studio GRANT SELECT, INSERT, UPDATE ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA studio GRANT USAGE, SELECT ON SEQUENCES TO service_role;
