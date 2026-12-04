# API contract — Phase 4

هذا المستند يصف سطح الـ API كما هو مُنفَّذ فعلاً في `apps/api/src/app.ts`. كل ما هنا مغطى باختبار في `apps/api/test/`. لا يوجد نشر: المضيف العام يُفتح لاحقاً وفق `docs/HOSTING.md`.

## المبادئ

- الخدمة request-driven فقط: لا polling ولا WebSocket ولا مهمة في الخلفية.
- كل مسار إمّا عام معلن صراحةً (`/healthz`, `/readyz`, `/api/v1/policy/*`) أو محمي برمز مُتحقَّق.
- كل استجابة `application/json; charset=utf-8` مع `Cache-Control: no-store`.
- الحد الأقصى لجسم الطلب 64 KiB (`MAX_BODY_BYTES`)، ويُرفض بتنسيق غير JSON قبل القراءة.

## المصادقة

الترويسة: `Authorization: Bearer <JWT>`.

| العنصر | القاعدة |
|---|---|
| الخوارزميات المقبولة | `HS256` (سرّ) أو `RS256`/`ES256` (مفتاح `kid` من `AUTH_JWKS`) |
| `iss` | يجب أن يساوي `AUTH_ISSUER` حرفياً |
| `aud` | نص أو مصفوفة تحتوي `AUTH_AUDIENCE` |
| `exp` | إلزامي؛ يُقبل حتى `exp + 60s` (تفاوت ساعة) |
| `nbf` | إن وُجد يُحترم مع التفاوت نفسه |
| `sub` | إلزامي وغير فارغ؛ يصبح `actor.subject` |
| `jti` | إن وُجد يُسجَّل ويُرفض تكراره (`TOKEN_REPLAYED`) |
| `tenant_id` أو `app_metadata.tenant_id` | اختياري؛ بدونه أدوات الـ store ترفض بـ `TENANT_REQUIRED` |
| `scope` (نص مفصول بمسافات) أو `scopes` (مصفوفة) | صلاحيات الرمز |

قواعد النطاق في `@raidan/auth`: `*` يمنح كل شيء، و`prefix:*` يمنح البادئة، وما عدا ذلك مطابقة تامة.

## مصفوفة الصلاحيات

| المسار | الطريقة | الصلاحية المطلوبة |
|---|---|---|
| `/healthz` | GET | عام |
| `/readyz` | GET | عام (يبقى مجيباً حتى عندما تحجب البوابة الباقي) |
| `/api/v1/policy/budget` | GET | عام، محدود المعدل |
| `/api/v1/policy/evaluate` | POST | عام، محدود المعدل |
| `/api/v1/agents` | GET | `agents:read` |
| `/api/v1/agents/route` | POST | `agents:route` |
| `/mcp` | POST | `mcp:read` (وأداة الكتابة تتطلب `mcp:write` إضافياً) |
| `/a2a/tasks` | POST | `a2a:invoke` |

أي مسار معروف بطريقة أخرى يعيد `405 METHOD_NOT_ALLOWED`، وأي مسار غير معروف يعيد `404 NOT_FOUND`.

## رموز الأخطاء

| الرمز | الحالة | المعنى |
|---|---|---|
| `BLOCKED_BY_ZERO_COST_POLICY` | 503 | `BILLING_POLICY` ليس `free_only` أو أحد `ALLOW_*` مفعّل |
| `QUOTA_STOP` | 503 | `QUOTA_USAGE_PERCENT` ≥ 85 على مسار محمي معدِّل |
| `AUTH_NOT_CONFIGURED` | 503 | لا `AUTH_SECRET` ولا `AUTH_JWKS` صالح؛ لا يمكن التحقق من أي رمز |
| `UNAUTHENTICATED` | 401 | `reason`: `MISSING_TOKEN`, `MALFORMED_TOKEN`, `BAD_SIGNATURE`, `UNSUPPORTED_ALGORITHM`, `TOKEN_EXPIRED`, `TOKEN_NOT_YET_VALID`, `TOKEN_TOO_OLD`, `MISSING_EXPIRY`, `WRONG_ISSUER`, `WRONG_AUDIENCE`, `MISSING_SUBJECT`, `UNKNOWN_KEY`, `TOKEN_REPLAYED` |
| `SCOPE_REQUIRED` | 403 | `scopes`: الصلاحيات الناقصة |
| `RATE_LIMITED` | 429 | تجاوز الحد لكل نافذة دقيقة |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | الجسم ليس `application/json` |
| `PAYLOAD_TOO_LARGE` | 413 | الجسم أكبر من 64 KiB |
| `INVALID_REQUEST` | 400 | JSON غير صالح أو حقل مفقود |
| `NO_CAPABLE_AGENT` | 409 | `reason`: `NO_AGENT_FOR_CAPABILITY` أو `ALL_AGENTS_UNAVAILABLE` أو `PAID_PROVIDER_BLOCKED` |
| `A2A_TASK_REJECTED` | 422 (أو 413) | `reason`: `INVALID_ENVELOPE`, `UNKNOWN_AGENT`, `CAPABILITY_NOT_DECLARED`, `ALL_AGENTS_UNAVAILABLE`, `PAID_PROVIDER_BLOCKED`, `PAYLOAD_TOO_LARGE` |
| `METHOD_NOT_ALLOWED` | 405 | المسار موجود والطريقة لا |
| `NOT_FOUND` | 404 | لا مسار بهذا الشكل |

## حدود المعدل

- النافذة ثابتة 60 ثانية، الافتراضي 60 طلباً، ويُضبط بـ `RATE_LIMIT_PER_MINUTE`.
- المفتاح: `actor.subject` بعد التحقق، وإلا `CF-Connecting-IP` ثم أول `X-Forwarded-For` ثم `anonymous`.
- الترويسات: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (ثوانٍ epoch) على كل استجابة محدودة، و`Retry-After` عند `429`.
- **قيد معلن:** هذا limiter داخل الـ isolate الواحد (`FixedWindowLimiter` في `@raidan/resilience`)، وليس حداً عالمياً. الحد العالمي يحتاج binding مستقلاً من Cloudflare يُراجع ويُعتمد قبل إضافته؛ لا يُضاف ضمن هذه المرحلة.

## بوابة الحصة

- `QUOTA_USAGE_PERCENT` قيمة معلنة 0–100.
- ≥ 70: تُضاف `X-Quota-Level: warn` على المسارات المحمية.
- ≥ 85: تُرفض الطلبات المعدِّلة (غير GET/HEAD) على المسارات المحمية بـ `QUOTA_STOP`؛ القراءات تبقى تعمل.
- القيمة غير المقروءة تُعامل 0، لا "بلا حد".

## الجاهزية

`GET /readyz` يعيد 200 فقط عندما تنجح الفحوص الثلاثة الإلزامية:

```json
{
  "status": "ready",
  "checks": { "policy": "ok", "auth": "ok", "registry": "ok", "store": "not_configured" }
}
```

- `store: not_configured` لا يمنع الجاهزية: قراءة الأدوات تعمل، وأدوات الكتابة تعيد `STORE_NOT_CONFIGURED` صراحةً بدل الادعاء.
- `policy` أو `auth` أو `registry` فاشل ⇒ 503 `not_ready`. المسار لا يمر عبر بوابة التكلفة عمداً، ليستطيع أن يشرح *سبب* عدم الجاهزية.

## إعادة المحاولة

- الخدمة لا تعيد المحاولة تلقائياً على الطلبات الواردة؛ العميل هو من يعيد.
- عند `429` استخدم `Retry-After`. عند `503` (`QUOTA_STOP` أو `AUTH_NOT_CONFIGURED`) أعد المحاولة فقط بعد إصلاح الحالة، لا في حلقة.
- للاتصالات الصادرة، `retry()` في `@raidan/resilience` يعيد المحاولة فقط للأخطاء العابرة (`429`, `5xx`, وأكواد الشبكة المعلنة) ويحترم `Retry-After`، ولا يعيد أبداً عملية غير idempotent.

## التدقيق

كل طلب محمي يُسجَّل مرة واحدة في `AuditSink` (نجاحاً أو رفضاً) بحقول: `actorId`, `tenantId`, `action`, `outcome`, `correlationId`, `status`, `authFailure`. الترويسة `authorization` لا تُسجَّل أبداً — مغطى باختبار.

## ما ليس هنا

- لا تنفيذ مهام وكلاء: `/a2a/tasks` يعيد قرار القبول و`correlationId` فقط.
- لا اتصال بقاعدة بيانات في هذه المرحلة: `ProjectStore` واجهة، والتنفيذ الحقيقي خطوة المالك في `docs/DATA-MODEL.md`.
- لا WebSocket ولا SSE ولا polling.
