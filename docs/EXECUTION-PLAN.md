# خطة التنفيذ المرحلية وبوابات الجودة

لا تبدأ مرحلة لاحقة تلقائياً؛ لكل مرحلة مخرجات واختبارات واعتماد.

## Phase 0 — Baseline & preservation

- جرد Cloudflare/Vercel/Railway/Supabase/Linear/GitHub.
- سجل النطاقات والموارد والتكلفة.
- ملفات Codex وenvironment templates.
- خطة backup/restore قبل أي migration.

**قبول:** كل resource له owner/use/status/cost؛ لا أسرار في Git؛ لا حذف ولا تعديل DNS البريد.

## Phase 1 — Domain & security foundation

- نطاقات links/docs/assets.
- Cloudflare Access لروابط الإدارة.
- R2 custom domain للأصول العامة فقط.
- سياسة TLS/CORS/Access موثقة.

**قبول:** DNS/TLS active، Access يمنع غير المصرح، health checks ناجحة، لا public custom domain على buckets الخاصة.

## Phase 2 — Data plane

- Supabase schema + migrations + RLS.
- Zilliz collections وembedding contract.
- Neo4j graph schema and constraints.
- R2 key convention وbackup/restore drill.
- Outbox/idempotency لفهرسة graph/vector.

**قبول:** اختبارات RLS والعزل، vector recall evaluation، graph traversal/continuity، restore drill، وعدم تكرار مصدر الحقيقة.

## Phase 3 — Agent runtime & provider registry

- API runtime على Railway.
- قرار موثق LiteLLM مقابل OmniRoute.
- Provider adapters للنص والصورة والصوت والفيديو.
- MCP/A2A authentication/scopes/audit.
- Queue/cache فقط إذا أثبت القياس الحاجة.

**قبول:** health لكل adapter، timeout/retry/circuit breaker، usage/cost ledger، منع تجاوز الصلاحيات، موافقة بشرية للعمليات المكلفة.

## Phase 4 — Creative workflow

- State machine: Writing → Visual Development → Production → Review → Final.
- Character/location/style reference catalog.
- Shot-level provider routing.
- Asset versioning and provenance.
- Review/approval UI.

**قبول:** لا Production قبل موافقة Writing وVisual Development؛ لكل shot prompt/reference/provider/model/output/approval؛ فحص هوية الشخصية والأسلوب والملابس والموقع؛ لا batch تلقائي.

## Phase 5 — Local DCC bridge

- Windows agent bridge.
- Detection للتطبيقات والإصدارات.
- MCP adapters لـ Blender/DaVinci/Adobe/Moho/OpenToonz/FL Studio حسب التوفر.
- Safe file handoff تحت `D:\CreativeStudio`.

**قبول:** لكل أداة health/version check؛ لا تنفيذ أو تثبيت أو تعديل ملفات دون مهمة صريحة؛ لا نماذج محلية.

## Phase 6 — Quality, release & operations

- automated tests + creative QA scorecards.
- observability and alerting.
- release checklist and rollback.
- backup restore exercises.
- cost dashboard and provider health.

**قبول:** لا release دون موافقات بشرية؛ rollback موثق؛ cost per accepted output معروف؛ كل مهمة مرتبطة بـ Linear issue وGit commit وasset provenance.

## بوابة الجودة العامة

```mermaid
flowchart LR
  W["Writing"] --> WR{"Writing approved?"}
  WR -->|No| W
  WR -->|Yes| V["Visual Development"]
  V --> VR{"Visuals approved?"}
  VR -->|No| V
  VR -->|Yes| P["Production — manual trigger"]
  P --> Q["Review / QC"]
  Q -->|Rework| P
  Q -->|Accepted| F["Final"]
```

### فحوص كل مرحلة

- Writing: النص المعتمد، الحوار، اللهجة، pacing، intent، continuity.
- Visual Development: character/location/style sheets، color key، blocking، camera language، identity/wardrobe/scale consistency.
- Production: provider capability، prompt/reference/model version، cost، manual run confirmation.
- Review: acting/motion، continuity، camera، audio sync، color، codecs، frame rate، rights/licensing.
- Final: human acceptance، checksum، deliverables، source project، provenance.

## إدارة التنفيذ

Linear هو سجل المهام والاعتماديات؛ GitHub للكود؛ Notion لإجراءات التشغيل. Codex ينفذ task-by-task ولا يغيّر الأولويات أو يغلق milestones من تلقاء نفسه.
