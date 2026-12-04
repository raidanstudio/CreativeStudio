# خطة التنفيذ المرحلية — Cloud-first / Free-only

لا تبدأ مرحلة لاحقة تلقائياً. جميع الأعمال الهندسية في Codex Cloud، وجميع تغييرات النشر تتطلب موافقة المستخدم.

## Phase 0 — Cloud discovery & preservation

- تدقيق GitHub وCodex Cloud environment.
- إعادة جرد Cloudflare/Railway/Vercel/Supabase/Zilliz/Neo4j/R2 والخطط والحصص.
- توثيق resources الحالية وbilling behavior.
- لا إنشاء ولا تعديل ولا حذف ولا نشر.

**قبول:** جدول موثق لكل مورد، free eligibility، payment method requirement، quota، overage behavior، وأثر أي تغيير. لا توجد خطوة تتطلب دفعاً.

## Phase 1 — Cloud engineering foundation

- تجهيز هيكل repository، CI checks المجانية ضمن الحصص، lint/typecheck/tests.
- تعريف environments منفصلة: development/test/production.
- إعداد أسرار Codex Cloud والمنصات بشكل منفصل وبأقل صلاحيات.
- إعداد free-only policy gate في التطبيق وscripts.

**قبول:** Codex Cloud يبني ويختبر المستودع؛ لا أسرار في Git؛ policy test يمنع paid plan/overage/paid API.

- **حالة (2026-12-04):** مفعّل — `npm run verify` (typecheck + lint + 57 اختباراً)، و`scripts/check-no-secrets.mjs` يفحص كل ملف متعقّب بما فيه `docs/` ويفشل عند أي محتوى يشبه الاعتماد، و`wrangler deploy --dry-run` يثبت أن Worker يُبنى ويحزم حزمة workspace، وحارس `apps/api` يرفض الخدمة إذا لم تكن البيئة `free_only` صراحةً. لا مورد سحابي منشأ ولا نشر. التفاصيل في `docs/DEVELOPMENT.md`.

## Phase 2 — Free hosting foundation

- Cloudflare Free: DNS/Access/static UI/Workers صغيرة ضمن الحدود.
- Railway Free: API runtime صغير عند الطلب فقط إذا كانت الخطة الفعلية Free والرصيد الشهري يكفي؛ الخدمة تنام عند الخمول.
- استبعاد Vercel Hobby من استضافة المنتج التجاري.
- لا Workers Paid أو Railway Hobby/Pro أو add-ons.

**قبول:** deployment health checks ناجحة، Access خاص، استهلاك دون 70% من الحصص، لا دفع ولا trial credits، وتوثيق cold start/availability.

- **حالة (2026-12-04):** خط النشر جاهز ومُثبت محلياً، **ولم يُنفَّذ أي نشر**. المُنجَز: بوابة preflight تنفّذية تطبع الحقول السبعة الإلزامية وترفض أي flag مدفوع (بأي حالة أحرف) أو حصة ≥ 85% أو مضيفاً خارج `ALLOWED_API_HOSTS`؛ بوابة ثانية `check:worker-vars` تقرأ `apps/api/wrangler.toml` نفسه (لا بيئة المُشغِّل) وترفض flag مدفوعاً أو `BILLING_POLICY` غير `free_only` أو `DEPLOYMENT_ENV` لا يطابق البيئة؛ فاحص صحة صارم يرفض صفحة Access بصيغة HTML، وأي `service` غير `raidanstudio-api`، وأي `environment` لا يطابق `--expect-environment`، ويرفض إرسال بيانات Access عبر `http`؛ اختبار runtime حقيقي عبر `wrangler dev` يثبت الخدمة مع `free_only` والرفض `503` مع `paid` ورفض البيئة الخاطئة؛ بيئتا `development`/`production` تُحزَمان بـ dry-run؛ وworkflow باسم `deploy` بمُشغِّل واحد فقط (`workflow_dispatch`) ومن `main` فقط خلف بيئة محمية، بترتيب preflight ثم البوابة ثم dry-run ثم النشر ثم health check مثبّت على البيئة المُرسَلة. التفاصيل والإجراء التشغيلي في `docs/HOSTING.md`. **المتبقّي:** رمز Cloudflare بأقل صلاحيات وأسرار ومتغيّرات البيئتين (`PUBLIC_API_URL`, `ALLOWED_API_HOSTS`) وموافقة النشر — غير موجودة محلياً.

## Phase 3 — Data plane (existing free resources first)

- إعادة استخدام Supabase Free الحالي بعد schema audit.
- تفعيل Zilliz Free وNeo4j AuraDB Free فقط إن كان المورد المجاني متاحاً ومناسباً.
- R2 الحالي للملفات وفق الحصص المجانية.
- لا Redis ولا قواعد إضافية إلا بعد إثبات ضرورة مجانية.

**قبول:** migrations versioned، RLS، tests، quotas monitor، backup/restore غير مدفوع، ولا حذف أو ترحيل بيانات موجودة.

- **حالة (2026-12-04):** المخطط والـ migrations مكتوبة ومُثبتة على PostgreSQL حقيقي محلياً (PGlite):
  4 ملفات مرتّبة بـ checksums، وقيود قاعدة البيانات تفرض بوابة الإنتاج والسجل الإلحاقي وتكلفة
  الصفر وعزل المستأجرين، و`db:audit` يفحص RLS والسياسات والامتيازات. **لم تُطبَّق على Supabase**؛
  التطبيق خطوة يملكها المالك وفيها سلسلة اتصال (`docs/DATA-MODEL.md`).

## Phase 4 — API, agents, MCP & A2A

- API صغير request-driven.
- agent registry وtask routing مع capabilities.
- MCP/A2A auth scopes/audit.
- استخدام Cloudflare Workers أو Railway Free حسب ملاءمة الحمل.
- لا always-on polling ولا WebSockets دائمة على Railway Free.
- لا نموذج أو API مدفوع.

**قبول:** health/readiness، auth tests، rate limits، retries، quotas، free-only policy tests.

- **حالة (2026-12-04):** السطح مُنفَّذ ومُثبت محلياً، **ولا نشر ولا اتصال بقاعدة بيانات**. المُنجَز:
  `@raidan/auth` يتحقق من JWT بنفسه (allowlist للخوارزميات، مطابقة `iss`/`aud`، `exp` إلزامي بتفاوت
  60 ثانية، حارس تكرار `jti`)، و`@raidan/agents` يطبّق أسبقية توجيه صريحة ترفض الوكيل المدفوع وقت
  التوجيه، و`@raidan/resilience` يوفّر `retry()` (idempotent فقط، أخطاء عابرة فقط، بسقف وميزانية) و
  `FixedWindowLimiter` محدود المفاتيح. المسارات: `/healthz`, `/readyz`, `/api/v1/policy/*`,
  `/api/v1/agents`, `/api/v1/agents/route`, `/mcp` (JSON-RPC مع `mcp:read`/`mcp:write`)،
  `/a2a/tasks`؛ كل مسار محمي برمز مُتحقَّق وكل طلب محمي يُدقَّق مرة واحدة دون تسجيل ترويسة التصريح.
  `npm run verify` أخضر (23 ملفاً / 287 اختباراً)، وبوابتا `check:worker-vars` ترفضان الآن `AUTH_ISSUER`
  غير HTTPS أو `AUTH_AUDIENCE` مفقوداً أو `AUTH_SECRET` داخل `[vars]` أو حد معدل/نسبة حصة غير صالحين.
  العقد الكامل في `docs/API.md` و`docs/AGENTS.md`. **المتبقّي (خطوة المالك):** إضافة `AUTH_SECRET` كسرّ
  Worker، وضبط `QUOTA_USAGE_PERCENT` من القياس الحقيقي، وربط `ProjectStore` بـ Supabase بعد تطبيق
  المرحلة 3، ومراجعة binding حد معدل عالمي إن أردنا حداً يتجاوز الـ isolate.

## Phase 5 — Creative workflow

- Writing → Visual Development → Production → Review → Final.
- كتالوج الشخصيات والمواقع والمراجع وإصدارات الأصول.
- shot-level prompts and provider routing.
- إنتاج يدوي فقط وبعد موافقات الكتابة والتطوير البصري.
- مزودات AI لا تعمل إلا على حصة مجانية مستمرة مثبتة.

**قبول:** لا Production دون الاعتمادين؛ كل shot له lineage/version/approval؛ لا batch تلقائي ولا paid API.

## Phase 6 — Windows sync bridge and DCC adapters

- بناء local sync bridge منفصل عن cloud backend.
- D:\CreativeStudio مساحة incoming/outgoing/references/working فقط.
- outbound HTTPS sync، device approval، signed URLs، checksums، resumable transfer.
- MCP adapters لبرامج Blender/DaVinci/Adobe/Moho/OpenToonz/FL Studio بعد اكتشاف النسخ والتأكد من توفرها.
- لا tunnel ولا inbound port افتراضياً.

**قبول:** لا مزامنة حذف، لا overwrite صامت، conflict copies، device revocation، no secrets in sync folder.

## Phase 7 — Quality & release

- automated tests وcreative QA scorecards.
- cost/quota dashboard وalerts.
- security checks وbackup restore.
- release checklist وrollback.

**قبول:** كل release $0، ضمن حدود Free، موافقة بشرية، ولا تشغيل إنتاج تلقائي.

## بوابة الإنتاج

~~~mermaid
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
~~~
