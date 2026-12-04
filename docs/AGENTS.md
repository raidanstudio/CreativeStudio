# Agents, MCP and A2A — Phase 4

هذا المستند يشرح ما يستطيع هذا الإصدار أن يقوله عن الوكلاء بصدق، وما لا يستطيعه. المصدر: `packages/agents` و`apps/api/src/mcp.ts`، وكل سلوك هنا مغطى باختبار.

## سجل الوكلاء (registry)

`createRegistry()` يتحقق من السجل ويُعيد أخطاء صريحة بدل تصحيح صامت. الحقول:

| الحقل | القيم | المعنى |
|---|---|---|
| `id` | نص غير فارغ، فريد | معرّف ثابت؛ يُستخدم للترتيب |
| `name` | نص | اسم للعرض |
| `kind` | `cloud` \| `local` \| `human` | `human` هدف حقيقي: الاعتماد خطوة في المسار |
| `status` | `active` \| `disabled` \| `unhealthy` | `disabled` مقصود، `unhealthy` عطل |
| `costModel` | `free_only` \| `paid` | الوكيل المدفوع قد يُسجَّل ليُرى، لكن التوجيه يرفضه |
| `capabilities` | نصوص دقيقة مثل `writing.draft` | لا تخمين ولا بادئات في التوجيه |

السجل المُشحون (`DEFAULT_AGENTS`) لا يعلن إلا هدفين صادقين:

- `human-operator` — `active`, `free_only`: `workflow.approve`, `writing.review`, `visuals.review`.
- `local-dcc-bridge` — `disabled`, `free_only`: `image.render`, `video.render`, `audio.render` (لا شيء متصل به حتى Phase 6).

لا وكيل مدفوع في السجل الحقيقي: إعلانه ثم رفضه في كل مرة ادعاء بلا فائدة. الرفض `PAID_PROVIDER_BLOCKED` مُثبت باختبار يستخدم سجلاً تجريبياً.

## أسبقية التوجيه

`routeTask()` بالترتيب التالي:

1. لا وكيل يعلن القدرة ⇒ `NO_AGENT_FOR_CAPABILITY`.
2. يوجد من يعلنها لكن كلهم `paid` ⇒ `PAID_PROVIDER_BLOCKED` (السبب مختلف لأن الإصلاح مختلف).
3. كل من يعلنها مجاني لكن لا أحد `active` ⇒ `ALL_AGENTS_UNAVAILABLE`.
4. الفائز هو أصغر `id` بين المؤهلين — لا أول عنصر في المصفوفة، حتى يتوجه السجل نفسه بالطريقة نفسها أياً كانت طريقة تجميعه.

## A2A

`POST /a2a/tasks` يتطلب `a2a:invoke`. المغلّف:

```json
{
  "taskId": "task-1",
  "from": "api",
  "to": "human-operator",
  "capability": "workflow.approve",
  "input": { "projectId": "p-1" }
}
```

- كل الحقول النصية إلزامية وغير فارغة.
- `input` يُقاس كـ UTF-8 ولا يتجاوز 32 KiB (`MAX_A2A_INPUT_BYTES`) وإلا `PAYLOAD_TOO_LARGE`.
- `to` يجب أن يطابق `id` في السجل، وأن يعلن `capability`، وأن يمر بأسبقية التوجيه.
- الاستجابة `202`:

```json
{ "accepted": true, "taskId": "task-1", "agentId": "human-operator", "correlationId": "<cf-ray or uuid>" }
```

القبول قرار توجيه فقط. لا تنفيذ، ولا طابور، ولا polling: التسليم الفعلي يتم خارج هذه الخدمة في مرحلة لها مزوّد حقيقي.

## MCP

`POST /mcp` يتطلب `mcp:read`، ويتكلم JSON-RPC 2.0 (بروتوكول `2025-06-18`). الطرق: `initialize`, `tools/list`, `tools/call`.

| الأداة | الوصول | الصلاحية |
|---|---|---|
| `studio.agents.list` | read | `mcp:read` |
| `studio.project.get` | read | `mcp:read` |
| `studio.workflow.advance` | write | `mcp:read` + `mcp:write` |

- `tools/list` يُظهر `access` و`annotations.readOnlyHint`، فيرى العميل الخطر قبل الاستدعاء.
- بوابة الصلاحية لكل استدعاء لا لكل جلسة.
- مصفوفة batch تُرفض بـ `-32600 { reason: "BATCH_NOT_SUPPORTED" }`: تنفيذ عدة أدوات تحت فحص تصريح واحد تضخيم غير مبرر.
- أخطاء JSON-RPC لا تُرمى كاستثناءات: `-32600` طلب غير صالح، `-32601` طريقة غير موجودة، `-32602` وسيطات/أداة غير معروفة، `-32000 STORE_NOT_CONFIGURED`، `-32001 SCOPE_REQUIRED`/`TENANT_REQUIRED`.
- رفض قاعدة العمل يعود كنتيجة أداة `isError: true` بالنص `TRANSITION_NOT_ALLOWED` أو `PROJECT_NOT_FOUND`، لا كخطأ بروتوكول.

## ما لا يوجد

- لا تنفيذ أو جدولة أو إعادة محاولة للمهام.
- لا اتصال بمزوّد AI، ولا نموذج مدفوع، ولا API مدفوع.
- لا تخزين: بدون `ProjectStore` مربوط، أدوات المشروع تجيب `STORE_NOT_CONFIGURED`.
- لا حدود معدل عالمية (انظر `docs/API.md`).
