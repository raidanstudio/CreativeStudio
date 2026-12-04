-- CreativeStudio portal API extension.
-- Additive only: preserve the existing Safwan production schema and records.

CREATE TABLE IF NOT EXISTS studio.agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role text NOT NULL,
  task_types text[] NOT NULL DEFAULT '{}'::text[],
  provider text,
  model text,
  runtime text NOT NULL DEFAULT 'cloud'
    CHECK (runtime IN ('cloud','local','hybrid')),
  endpoint text,
  auth_ref text,
  status text NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned','configured','enabled','disabled')),
  capabilities jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studio.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_id text NOT NULL REFERENCES studio.series(id),
  episode_id text REFERENCES studio.episodes(id),
  scene_id text REFERENCES studio.scenes(id),
  shot_id text REFERENCES studio.shots(id),
  title text NOT NULL,
  description text,
  phase text NOT NULL DEFAULT 'operations'
    CHECK (phase IN ('writing','visual_development','production','review','final','operations')),
  status text NOT NULL DEFAULT 'backlog'
    CHECK (status IN ('backlog','ready','in_progress','blocked','review','done','cancelled')),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low','normal','high','urgent')),
  assigned_agent_id uuid REFERENCES studio.agents(id) ON DELETE SET NULL,
  due_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0,
  requires_approval boolean NOT NULL DEFAULT false,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tasks_series_status_priority_idx
  ON studio.tasks(series_id, status, priority, sort_order);
CREATE INDEX IF NOT EXISTS tasks_episode_idx
  ON studio.tasks(episode_id) WHERE episode_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS tasks_assigned_agent_idx
  ON studio.tasks(assigned_agent_id) WHERE assigned_agent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS agents_status_idx
  ON studio.agents(status, runtime);

ALTER TABLE studio.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE studio.tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS service_role_all ON studio.agents;
CREATE POLICY service_role_all ON studio.agents
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS service_role_all ON studio.tasks;
CREATE POLICY service_role_all ON studio.tasks
  FOR ALL TO service_role USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON studio.agents, studio.tasks TO service_role;

CREATE OR REPLACE FUNCTION public.creativestudio_api(
  p_action text,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_result jsonb;
  v_id text;
  v_episode_id text;
  v_series_id text;
  v_phase text;
  v_status text;
  v_script_status text;
  v_decision text;
  v_stage text;
  v_actor text := nullif(p_payload->>'actor','');
  v_row jsonb;
BEGIN
  CASE p_action
    WHEN 'health' THEN
      RETURN jsonb_build_object('ok', true, 'database_time', clock_timestamp());

    WHEN 'dashboard' THEN
      SELECT jsonb_build_object(
        'counts', jsonb_build_object(
          'series', (SELECT count(*) FROM studio.series),
          'episodes', (SELECT count(*) FROM studio.episodes),
          'characters', (SELECT count(*) FROM studio.characters),
          'locations', (SELECT count(*) FROM studio.locations),
          'scenes', (SELECT count(*) FROM studio.scenes),
          'shots', (SELECT count(*) FROM studio.shots),
          'assets', (SELECT count(*) FROM studio.assets),
          'open_tasks', (SELECT count(*) FROM studio.tasks WHERE status NOT IN ('done','cancelled')),
          'enabled_agents', (SELECT count(*) FROM studio.agents WHERE status='enabled'),
          'online_nodes', (SELECT count(*) FROM studio.local_nodes WHERE status='online'),
          'blocked_episodes', (SELECT count(*) FROM studio.episodes WHERE production_status='blocked')
        ),
        'series', (
          SELECT coalesce(jsonb_agg(
            jsonb_build_object(
              'id',s.id,'title',s.title,'logline',s.logline,'status',s.status,
              'episodes_count',(SELECT count(*) FROM studio.episodes e WHERE e.series_id=s.id),
              'characters_count',(SELECT count(*) FROM studio.characters c WHERE c.series_id=s.id),
              'locations_count',(SELECT count(*) FROM studio.locations l WHERE l.series_id=s.id),
              'assets_count',(SELECT count(*) FROM studio.assets a WHERE a.series_id=s.id)
            ) ORDER BY s.created_at DESC
          ),'[]'::jsonb) FROM studio.series s
        ),
        'recent_activity', (
          SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb)
          FROM (SELECT * FROM studio.audit_events ORDER BY created_at DESC LIMIT 12) x
        )
      ) INTO v_result;
      RETURN v_result;

    WHEN 'series' THEN
      SELECT coalesce(jsonb_agg(
        jsonb_build_object(
          'id',s.id,'title',s.title,'logline',s.logline,'status',s.status,
          'created_at',s.created_at,'updated_at',s.updated_at,
          'episodes_count',(SELECT count(*) FROM studio.episodes e WHERE e.series_id=s.id),
          'characters_count',(SELECT count(*) FROM studio.characters c WHERE c.series_id=s.id),
          'locations_count',(SELECT count(*) FROM studio.locations l WHERE l.series_id=s.id),
          'assets_count',(SELECT count(*) FROM studio.assets a WHERE a.series_id=s.id)
        ) ORDER BY s.created_at DESC
      ),'[]'::jsonb)
      INTO v_result FROM studio.series s;
      RETURN v_result;

    WHEN 'episodes' THEN
      SELECT coalesce(jsonb_agg(
        to_jsonb(e) || jsonb_build_object(
          'scene_count',(SELECT count(*) FROM studio.scenes sc WHERE sc.episode_id=e.id),
          'shot_count',(SELECT count(*) FROM studio.shots sh JOIN studio.scenes sc ON sc.id=sh.scene_id WHERE sc.episode_id=e.id),
          'writing_approved',(e.script_status='approved'),
          'visual_bible_approved',EXISTS(SELECT 1 FROM studio.approvals ap WHERE ap.episode_id=e.id AND ap.stage='visual_bible' AND ap.decision='approved'),
          'storyboard_approved',EXISTS(SELECT 1 FROM studio.approvals ap WHERE ap.episode_id=e.id AND ap.stage='storyboard' AND ap.decision='approved')
        ) ORDER BY e.episode_number
      ),'[]'::jsonb)
      INTO v_result
      FROM studio.episodes e
      WHERE (p_payload->>'series_id' IS NULL OR e.series_id=p_payload->>'series_id');
      RETURN v_result;

    WHEN 'episode_detail' THEN
      SELECT to_jsonb(e) || jsonb_build_object(
        'gate',jsonb_build_object(
          'writing_approved',(e.script_status='approved'),
          'visual_bible_approved',EXISTS(SELECT 1 FROM studio.approvals ap WHERE ap.episode_id=e.id AND ap.stage='visual_bible' AND ap.decision='approved'),
          'storyboard_approved',EXISTS(SELECT 1 FROM studio.approvals ap WHERE ap.episode_id=e.id AND ap.stage='storyboard' AND ap.decision='approved'),
          'production_allowed',
            (e.script_status='approved'
             AND EXISTS(SELECT 1 FROM studio.approvals ap WHERE ap.episode_id=e.id AND ap.stage='visual_bible' AND ap.decision='approved')
             AND EXISTS(SELECT 1 FROM studio.approvals ap WHERE ap.episode_id=e.id AND ap.stage='storyboard' AND ap.decision='approved'))
        ),
        'scenes',(
          SELECT coalesce(jsonb_agg(
            to_jsonb(sc) || jsonb_build_object(
              'location_name',l.name,
              'characters',(
                SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'display_name',c.display_name) ORDER BY c.display_name),'[]'::jsonb)
                FROM studio.scene_characters scx JOIN studio.characters c ON c.id=scx.character_id
                WHERE scx.scene_id=sc.id
              ),
              'shots_count',(SELECT count(*) FROM studio.shots sh WHERE sh.scene_id=sc.id)
            ) ORDER BY sc.sequence_order
          ),'[]'::jsonb)
          FROM studio.scenes sc LEFT JOIN studio.locations l ON l.id=sc.location_id
          WHERE sc.episode_id=e.id
        ),
        'documents',(
          SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.created_at DESC),'[]'::jsonb)
          FROM studio.episodes_documents d WHERE d.episode_id=e.id
        ),
        'approvals',(
          SELECT coalesce(jsonb_agg(to_jsonb(ap) ORDER BY ap.created_at DESC),'[]'::jsonb)
          FROM studio.approvals ap WHERE ap.episode_id=e.id
        ),
        'tasks',(
          SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC),'[]'::jsonb)
          FROM studio.tasks t WHERE t.episode_id=e.id
        )
      )
      INTO v_result FROM studio.episodes e WHERE e.id=p_payload->>'id';
      RETURN coalesce(v_result,'{}'::jsonb);

    WHEN 'characters' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.display_name),'[]'::jsonb)
      INTO v_result FROM studio.characters c
      WHERE (p_payload->>'series_id' IS NULL OR c.series_id=p_payload->>'series_id');
      RETURN v_result;

    WHEN 'locations' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY l.name),'[]'::jsonb)
      INTO v_result FROM studio.locations l
      WHERE (p_payload->>'series_id' IS NULL OR l.series_id=p_payload->>'series_id');
      RETURN v_result;

    WHEN 'shots' THEN
      SELECT coalesce(jsonb_agg(
        to_jsonb(sh) || jsonb_build_object('scene_code',sc.scene_code,'scene_heading',sc.heading,'episode_id',e.id,'episode_title',e.title)
        ORDER BY sc.sequence_order,sh.sequence_order
      ),'[]'::jsonb)
      INTO v_result
      FROM studio.shots sh
      JOIN studio.scenes sc ON sc.id=sh.scene_id
      JOIN studio.episodes e ON e.id=sc.episode_id
      WHERE (p_payload->>'episode_id' IS NULL OR e.id=p_payload->>'episode_id')
        AND (p_payload->>'scene_id' IS NULL OR sc.id=p_payload->>'scene_id');
      RETURN v_result;

    WHEN 'assets' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC),'[]'::jsonb)
      INTO v_result FROM studio.assets a
      WHERE (p_payload->>'series_id' IS NULL OR a.series_id=p_payload->>'series_id')
        AND (p_payload->>'status' IS NULL OR a.status=p_payload->>'status');
      RETURN v_result;

    WHEN 'tasks' THEN
      SELECT coalesce(jsonb_agg(
        to_jsonb(t) || jsonb_build_object('assigned_agent_name',ag.name,'episode_title',e.title)
        ORDER BY CASE t.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,t.sort_order,t.created_at DESC
      ),'[]'::jsonb)
      INTO v_result
      FROM studio.tasks t
      LEFT JOIN studio.agents ag ON ag.id=t.assigned_agent_id
      LEFT JOIN studio.episodes e ON e.id=t.episode_id
      WHERE (p_payload->>'series_id' IS NULL OR t.series_id=p_payload->>'series_id')
        AND (p_payload->>'episode_id' IS NULL OR t.episode_id=p_payload->>'episode_id')
        AND (p_payload->>'status' IS NULL OR t.status=p_payload->>'status');
      RETURN v_result;

    WHEN 'agents' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC),'[]'::jsonb)
      INTO v_result FROM studio.agents a;
      RETURN v_result;

    WHEN 'nodes' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.created_at DESC),'[]'::jsonb)
      INTO v_result FROM studio.local_nodes n;
      RETURN v_result;

    WHEN 'pending_commands' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.created_at),'[]'::jsonb)
      INTO v_result FROM studio.local_commands c
      WHERE c.status='pending_approval' AND c.requires_approval=true;
      RETURN v_result;

    WHEN 'jobs' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(j) ORDER BY j.created_at DESC),'[]'::jsonb)
      INTO v_result FROM (SELECT * FROM studio.jobs ORDER BY created_at DESC LIMIT 100) j;
      RETURN v_result;

    WHEN 'approvals' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC),'[]'::jsonb)
      INTO v_result FROM studio.approvals a
      WHERE (p_payload->>'episode_id' IS NULL OR a.episode_id=p_payload->>'episode_id');
      RETURN v_result;

    WHEN 'activity' THEN
      SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC),'[]'::jsonb)
      INTO v_result FROM (SELECT * FROM studio.audit_events ORDER BY created_at DESC LIMIT 100) a;
      RETURN v_result;

    WHEN 'get_asset' THEN
      SELECT to_jsonb(a) INTO v_result FROM studio.assets a WHERE a.id=p_payload->>'id';
      RETURN coalesce(v_result,'{}'::jsonb);

    WHEN 'create_asset' THEN
      INSERT INTO studio.assets(id,series_id,asset_type,name,description,source_type,r2_key,mime_type,size_bytes,sha256,status)
      VALUES(
        coalesce(nullif(p_payload->>'id',''),'ASSET-'||gen_random_uuid()::text),
        p_payload->>'series_id',
        coalesce(nullif(p_payload->>'asset_type',''),'other'),
        p_payload->>'name',
        nullif(p_payload->>'description',''),
        coalesce(nullif(p_payload->>'source_type',''),'provided'),
        p_payload->>'r2_key',
        p_payload->>'mime_type',
        nullif(p_payload->>'size_bytes','')::bigint,
        p_payload->>'sha256',
        coalesce(nullif(p_payload->>'status',''),'reference')
      ) RETURNING to_jsonb(studio.assets.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'asset.uploaded','asset',v_result->>'id',jsonb_build_object('name',v_result->>'name','r2_key',v_result->>'r2_key'));
      RETURN v_result;

    WHEN 'create_task' THEN
      v_phase := coalesce(nullif(p_payload->>'phase',''),'operations');
      v_status := coalesce(nullif(p_payload->>'status',''),'backlog');
      v_episode_id := nullif(p_payload->>'episode_id','');
      IF v_phase='production' AND v_status IN ('ready','in_progress') THEN
        IF v_episode_id IS NULL THEN
          RAISE EXCEPTION 'Production tasks must be linked to an episode with approved gates.' USING ERRCODE='P0001';
        END IF;
        SELECT script_status INTO v_script_status FROM studio.episodes WHERE id=v_episode_id;
        IF v_script_status IS DISTINCT FROM 'approved'
          OR NOT EXISTS(SELECT 1 FROM studio.approvals WHERE episode_id=v_episode_id AND stage='visual_bible' AND decision='approved')
          OR NOT EXISTS(SELECT 1 FROM studio.approvals WHERE episode_id=v_episode_id AND stage='storyboard' AND decision='approved') THEN
          RAISE EXCEPTION 'Production is locked: approve Writing, Visual Bible and Storyboard first.' USING ERRCODE='P0001';
        END IF;
      END IF;
      INSERT INTO studio.tasks(series_id,episode_id,scene_id,shot_id,title,description,phase,status,priority,assigned_agent_id,due_at,sort_order,requires_approval,created_by)
      VALUES(
        p_payload->>'series_id',v_episode_id,nullif(p_payload->>'scene_id',''),nullif(p_payload->>'shot_id',''),
        p_payload->>'title',nullif(p_payload->>'description',''),v_phase,v_status,
        coalesce(nullif(p_payload->>'priority',''),'normal'),
        nullif(p_payload->>'assigned_agent_id','')::uuid,
        nullif(p_payload->>'due_at','')::timestamptz,
        coalesce(nullif(p_payload->>'sort_order','')::integer,0),
        coalesce((p_payload->>'requires_approval')::boolean,false),v_actor
      ) RETURNING to_jsonb(studio.tasks.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'task.created','task',v_result->>'id',jsonb_build_object('title',v_result->>'title','phase',v_phase));
      RETURN v_result;

    WHEN 'update_task' THEN
      SELECT phase,episode_id,status INTO v_phase,v_episode_id,v_status
      FROM studio.tasks WHERE id=(p_payload->>'id')::uuid;
      IF NOT FOUND THEN RAISE EXCEPTION 'Task not found.' USING ERRCODE='P0002'; END IF;
      v_phase := coalesce(nullif(p_payload->>'phase',''),v_phase);
      v_episode_id := coalesce(nullif(p_payload->>'episode_id',''),v_episode_id);
      v_status := coalesce(nullif(p_payload->>'status',''),v_status);
      IF v_phase='production' AND v_status IN ('ready','in_progress') THEN
        IF v_episode_id IS NULL
          OR NOT EXISTS(SELECT 1 FROM studio.episodes e WHERE e.id=v_episode_id AND e.script_status='approved')
          OR NOT EXISTS(SELECT 1 FROM studio.approvals WHERE episode_id=v_episode_id AND stage='visual_bible' AND decision='approved')
          OR NOT EXISTS(SELECT 1 FROM studio.approvals WHERE episode_id=v_episode_id AND stage='storyboard' AND decision='approved') THEN
          RAISE EXCEPTION 'Production is locked: approve Writing, Visual Bible and Storyboard first.' USING ERRCODE='P0001';
        END IF;
      END IF;
      UPDATE studio.tasks SET
        title=coalesce(nullif(p_payload->>'title',''),title),
        description=CASE WHEN p_payload ? 'description' THEN nullif(p_payload->>'description','') ELSE description END,
        phase=v_phase,status=v_status,
        priority=coalesce(nullif(p_payload->>'priority',''),priority),
        assigned_agent_id=CASE WHEN p_payload ? 'assigned_agent_id' THEN nullif(p_payload->>'assigned_agent_id','')::uuid ELSE assigned_agent_id END,
        due_at=CASE WHEN p_payload ? 'due_at' THEN nullif(p_payload->>'due_at','')::timestamptz ELSE due_at END,
        sort_order=coalesce(nullif(p_payload->>'sort_order','')::integer,sort_order),
        updated_at=now()
      WHERE id=(p_payload->>'id')::uuid
      RETURNING to_jsonb(studio.tasks.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'task.updated','task',v_result->>'id',jsonb_build_object('status',v_result->>'status'));
      RETURN v_result;

    WHEN 'create_agent' THEN
      INSERT INTO studio.agents(name,role,task_types,provider,model,runtime,endpoint,auth_ref,status,capabilities)
      VALUES(
        p_payload->>'name',coalesce(nullif(p_payload->>'role',''),'general'),
        CASE WHEN jsonb_typeof(p_payload->'task_types')='array' THEN ARRAY(SELECT jsonb_array_elements_text(p_payload->'task_types')) ELSE '{}'::text[] END,
        nullif(p_payload->>'provider',''),nullif(p_payload->>'model',''),
        coalesce(nullif(p_payload->>'runtime',''),'cloud'),
        nullif(p_payload->>'endpoint',''),nullif(p_payload->>'auth_ref',''),
        coalesce(nullif(p_payload->>'status',''),'planned'),
        coalesce(p_payload->'capabilities','{}'::jsonb)
      ) RETURNING to_jsonb(studio.agents.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'agent.created','agent',v_result->>'id',jsonb_build_object('name',v_result->>'name','status',v_result->>'status'));
      RETURN v_result;

    WHEN 'update_agent' THEN
      UPDATE studio.agents SET
        name=coalesce(nullif(p_payload->>'name',''),name),
        role=coalesce(nullif(p_payload->>'role',''),role),
        provider=CASE WHEN p_payload ? 'provider' THEN nullif(p_payload->>'provider','') ELSE provider END,
        model=CASE WHEN p_payload ? 'model' THEN nullif(p_payload->>'model','') ELSE model END,
        runtime=coalesce(nullif(p_payload->>'runtime',''),runtime),
        endpoint=CASE WHEN p_payload ? 'endpoint' THEN nullif(p_payload->>'endpoint','') ELSE endpoint END,
        auth_ref=CASE WHEN p_payload ? 'auth_ref' THEN nullif(p_payload->>'auth_ref','') ELSE auth_ref END,
        status=coalesce(nullif(p_payload->>'status',''),status),
        task_types=CASE WHEN jsonb_typeof(p_payload->'task_types')='array' THEN ARRAY(SELECT jsonb_array_elements_text(p_payload->'task_types')) ELSE task_types END,
        capabilities=coalesce(p_payload->'capabilities',capabilities),
        updated_at=now()
      WHERE id=(p_payload->>'id')::uuid
      RETURNING to_jsonb(studio.agents.*) INTO v_result;
      IF v_result IS NULL THEN RAISE EXCEPTION 'Agent not found.' USING ERRCODE='P0002'; END IF;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'agent.updated','agent',v_result->>'id',jsonb_build_object('status',v_result->>'status'));
      RETURN v_result;

    WHEN 'create_approval' THEN
      v_stage := p_payload->>'stage';
      v_decision := p_payload->>'decision';
      v_episode_id := nullif(p_payload->>'episode_id','');
      IF v_stage NOT IN ('writing','visual_bible','storyboard','production','review','final') THEN
        RAISE EXCEPTION 'Unknown approval stage.' USING ERRCODE='22023';
      END IF;
      IF v_decision NOT IN ('approved','rejected','revision_requested') THEN
        RAISE EXCEPTION 'Unknown approval decision.' USING ERRCODE='22023';
      END IF;
      INSERT INTO studio.approvals(episode_id,entity_type,entity_id,stage,decision,reviewer,notes)
      VALUES(v_episode_id,p_payload->>'entity_type',p_payload->>'entity_id',v_stage,v_decision,coalesce(v_actor,p_payload->>'reviewer'),nullif(p_payload->>'notes',''))
      RETURNING to_jsonb(studio.approvals.*) INTO v_result;
      IF v_stage='writing' AND p_payload->>'entity_type'='episode' AND v_episode_id IS NOT NULL THEN
        UPDATE studio.episodes SET script_status=CASE WHEN v_decision='approved' THEN 'approved' ELSE 'review' END,updated_at=now()
        WHERE id=v_episode_id;
      END IF;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'approval.'||v_decision,'approval',v_result->>'id',jsonb_build_object('stage',v_stage,'episode_id',v_episode_id,'entity_id',p_payload->>'entity_id'));
      RETURN v_result;

    WHEN 'update_episode' THEN
      v_episode_id := p_payload->>'id';
      SELECT production_status,script_status INTO v_status,v_script_status
      FROM studio.episodes WHERE id=v_episode_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Episode not found.' USING ERRCODE='P0002'; END IF;
      v_status := coalesce(nullif(p_payload->>'production_status',''),v_status);
      IF v_status IN ('in_production','review','delivered') THEN
        IF v_script_status IS DISTINCT FROM 'approved'
          OR NOT EXISTS(SELECT 1 FROM studio.approvals WHERE episode_id=v_episode_id AND stage='visual_bible' AND decision='approved')
          OR NOT EXISTS(SELECT 1 FROM studio.approvals WHERE episode_id=v_episode_id AND stage='storyboard' AND decision='approved') THEN
          RAISE EXCEPTION 'Production is locked: approve Writing, Visual Bible and Storyboard first.' USING ERRCODE='P0001';
        END IF;
      END IF;
      UPDATE studio.episodes SET
        title=coalesce(nullif(p_payload->>'title',''),title),
        notes=CASE WHEN p_payload ? 'notes' THEN nullif(p_payload->>'notes','') ELSE notes END,
        production_status=v_status,
        updated_at=now()
      WHERE id=v_episode_id
      RETURNING to_jsonb(studio.episodes.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'episode.updated','episode',v_episode_id,jsonb_build_object('production_status',v_status));
      RETURN v_result;

    WHEN 'update_character' THEN
      UPDATE studio.characters SET
        role=CASE WHEN p_payload ? 'role' THEN nullif(p_payload->>'role','') ELSE role END,
        description=CASE WHEN p_payload ? 'description' THEN nullif(p_payload->>'description','') ELSE description END,
        design_status=coalesce(nullif(p_payload->>'design_status',''),design_status),
        rig_status=coalesce(nullif(p_payload->>'rig_status',''),rig_status),
        character_bible_path=CASE WHEN p_payload ? 'character_bible_path' THEN nullif(p_payload->>'character_bible_path','') ELSE character_bible_path END,
        turnaround_path=CASE WHEN p_payload ? 'turnaround_path' THEN nullif(p_payload->>'turnaround_path','') ELSE turnaround_path END,
        expression_sheet_path=CASE WHEN p_payload ? 'expression_sheet_path' THEN nullif(p_payload->>'expression_sheet_path','') ELSE expression_sheet_path END,
        mouth_chart_path=CASE WHEN p_payload ? 'mouth_chart_path' THEN nullif(p_payload->>'mouth_chart_path','') ELSE mouth_chart_path END,
        updated_at=now()
      WHERE id=p_payload->>'id'
      RETURNING to_jsonb(studio.characters.*) INTO v_result;
      IF v_result IS NULL THEN RAISE EXCEPTION 'Character not found.' USING ERRCODE='P0002'; END IF;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'character.updated','character',p_payload->>'id',jsonb_build_object('design_status',v_result->>'design_status'));
      RETURN v_result;

    WHEN 'update_location' THEN
      UPDATE studio.locations SET
        name=coalesce(nullif(p_payload->>'name',''),name),
        era=CASE WHEN p_payload ? 'era' THEN nullif(p_payload->>'era','') ELSE era END,
        description=CASE WHEN p_payload ? 'description' THEN nullif(p_payload->>'description','') ELSE description END,
        design_status=coalesce(nullif(p_payload->>'design_status',''),design_status),
        local_path=CASE WHEN p_payload ? 'local_path' THEN nullif(p_payload->>'local_path','') ELSE local_path END,
        updated_at=now()
      WHERE id=p_payload->>'id'
      RETURNING to_jsonb(studio.locations.*) INTO v_result;
      IF v_result IS NULL THEN RAISE EXCEPTION 'Location not found.' USING ERRCODE='P0002'; END IF;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'location.updated','location',p_payload->>'id',jsonb_build_object('design_status',v_result->>'design_status'));
      RETURN v_result;

    WHEN 'update_scene' THEN
      UPDATE studio.scenes SET
        heading=coalesce(nullif(p_payload->>'heading',''),heading),
        dramatic_purpose=CASE WHEN p_payload ? 'dramatic_purpose' THEN nullif(p_payload->>'dramatic_purpose','') ELSE dramatic_purpose END,
        notes=CASE WHEN p_payload ? 'notes' THEN nullif(p_payload->>'notes','') ELSE notes END,
        status=coalesce(nullif(p_payload->>'status',''),status),
        updated_at=now()
      WHERE id=p_payload->>'id'
      RETURNING to_jsonb(studio.scenes.*) INTO v_result;
      IF v_result IS NULL THEN RAISE EXCEPTION 'Scene not found.' USING ERRCODE='P0002'; END IF;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'scene.updated','scene',p_payload->>'id',jsonb_build_object('status',v_result->>'status'));
      RETURN v_result;

    WHEN 'update_shot' THEN
      IF coalesce(nullif(p_payload->>'status',''),'draft') IN ('ready','in_progress','reviewing','approved_shot') THEN
        SELECT e.id INTO v_episode_id
        FROM studio.shots sh JOIN studio.scenes sc ON sc.id=sh.scene_id
        JOIN studio.episodes e ON e.id=sc.episode_id
        WHERE sh.id=p_payload->>'id' AND e.production_status IN ('in_production','review','delivered');
        IF NOT FOUND THEN
          RAISE EXCEPTION 'Shot work is locked until the episode passes Writing, Visual Bible and Storyboard approvals.' USING ERRCODE='P0001';
        END IF;
      END IF;
      UPDATE studio.shots SET
        shot_type=CASE WHEN p_payload ? 'shot_type' THEN nullif(p_payload->>'shot_type','') ELSE shot_type END,
        framing=CASE WHEN p_payload ? 'framing' THEN nullif(p_payload->>'framing','') ELSE framing END,
        camera_angle=CASE WHEN p_payload ? 'camera_angle' THEN nullif(p_payload->>'camera_angle','') ELSE camera_angle END,
        camera_movement=CASE WHEN p_payload ? 'camera_movement' THEN nullif(p_payload->>'camera_movement','') ELSE camera_movement END,
        blocking=coalesce(p_payload->'blocking',blocking),
        action_summary=coalesce(nullif(p_payload->>'action_summary',''),action_summary),
        performance_notes=CASE WHEN p_payload ? 'performance_notes' THEN nullif(p_payload->>'performance_notes','') ELSE performance_notes END,
        status=coalesce(nullif(p_payload->>'status',''),status),
        approval_state=coalesce(nullif(p_payload->>'approval_state',''),approval_state),
        updated_at=now()
      WHERE id=p_payload->>'id'
      RETURNING to_jsonb(studio.shots.*) INTO v_result;
      IF v_result IS NULL THEN RAISE EXCEPTION 'Shot not found.' USING ERRCODE='P0002'; END IF;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'shot.updated','shot',p_payload->>'id',jsonb_build_object('status',v_result->>'status','approval_state',v_result->>'approval_state'));
      RETURN v_result;

    WHEN 'register_node' THEN
      INSERT INTO studio.local_nodes(id,display_name,status,capabilities,last_seen_at,last_error)
      VALUES(
        coalesce(nullif(p_payload->>'id',''),'node-'||gen_random_uuid()::text),
        p_payload->>'display_name','online',
        coalesce(p_payload->'capabilities','[]'::jsonb),now(),null
      )
      ON CONFLICT (id) DO UPDATE SET
        display_name=excluded.display_name,status='online',
        capabilities=excluded.capabilities,last_seen_at=now(),last_error=null,updated_at=now()
      RETURNING to_jsonb(studio.local_nodes.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'node.registered','local_node',v_result->>'id',jsonb_build_object('display_name',v_result->>'display_name'));
      RETURN v_result;

    WHEN 'create_local_command' THEN
      INSERT INTO studio.local_commands(node_id,action,payload,status,requires_approval,requested_by,idempotency_key)
      VALUES(
        nullif(p_payload->>'node_id',''),p_payload->>'action',
        coalesce(p_payload->'payload','{}'::jsonb),'pending_approval',true,v_actor,
        nullif(p_payload->>'idempotency_key','')
      ) RETURNING to_jsonb(studio.local_commands.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'local_command.requested','local_command',v_result->>'id',jsonb_build_object('action',v_result->>'action','requires_approval',true));
      RETURN v_result;

    WHEN 'record_sync_event' THEN
      INSERT INTO studio.sync_events(direction,local_path,r2_key,sha256,status,attempts,error,completed_at)
      VALUES(
        p_payload->>'direction',nullif(p_payload->>'local_path',''),nullif(p_payload->>'r2_key',''),
        nullif(p_payload->>'sha256',''),coalesce(nullif(p_payload->>'status',''),'completed'),
        coalesce(nullif(p_payload->>'attempts','')::integer,1),nullif(p_payload->>'error',''),
        CASE WHEN coalesce(p_payload->>'status','completed')='completed' THEN now() ELSE NULL END
      ) RETURNING to_jsonb(studio.sync_events.*) INTO v_result;
      INSERT INTO studio.audit_events(actor,action,entity_type,entity_id,details)
      VALUES(v_actor,'sync.recorded','sync_event',v_result->>'id',jsonb_build_object('direction',v_result->>'direction','status',v_result->>'status'));
      RETURN v_result;

    ELSE
      RAISE EXCEPTION 'Unknown CreativeStudio API action: %',p_action USING ERRCODE='22023';
  END CASE;
END;
$function$;

REVOKE ALL ON FUNCTION public.creativestudio_api(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creativestudio_api(text,jsonb) TO service_role;
