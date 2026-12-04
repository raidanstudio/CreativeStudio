# المعمارية المستهدفة

**الإصدار:** 3.0 · 2026-12-04  
**الحالة:** Baseline للتنفيذ المرحلي، وليس إعلاناً أن كل الخدمات منشورة.

## المبادئ

1. مصدر حقيقة واحد لكل نوع بيانات.
2. فصل واجهة المستخدم عن الخدمات الخلفية وعن طبقة المعرفة.
3. كل مزود خارجي خلف Adapter قابل للاستبدال.
4. لا أسرار في الكود أو ملفات التوثيق.
5. لا نشر أو إنتاج تلقائي.
6. لا تُنشأ موارد جديدة قبل جرد الموجودات والتحقق من الخطة والتكلفة.

## طبقات المنصة

| الطبقة | المسؤولية | الخدمة |
|---|---|---|
| Edge & Security | DNS، TLS، Access، التوجيه | Cloudflare |
| Control Plane UI | لوحة إدارة عربية خاصة | Cloudflare Pages/Workers؛ Vercel بديل عند ملاءمة الخطة |
| Application Runtime | API والوكلاء والمهام طويلة التشغيل | Railway |
| Model Gateway | توحيد نماذج النص والصورة والصوت والفيديو | LiteLLM مرشح حسب آخر طلب؛ benchmark مع OmniRoute قبل النشر |
| MCP & A2A | أدوات الوكلاء واتصالهم | Cloudflare Workers وخدمات مخصصة |
| Relational Data | الصلاحيات والمشاريع والحالات والسجلات | Supabase PostgreSQL |
| Vector Retrieval | Embeddings والبحث الدلالي | Zilliz Cloud |
| Graph Knowledge | العلاقات والسببية والزمن والاستمرارية | Neo4j Aura |
| Object Storage | صور وفيديو وصوت ونسخ احتياطية | Cloudflare R2 |
| Cache/Queue | عند الحاجة فقط | Upstash Redis اختياري |
| Delivery Management | الكود والمهام والمعرفة | GitHub + Linear + Notion |

## توزيع البيانات

- PostgreSQL يحفظ سجلات التشغيل والهوية والصلاحيات ومراجع الأصول وإصداراتها وحالات الموافقة.
- Zilliz يحفظ المتجهات ومعرّفات المصدر والبيانات الوصفية اللازمة للاسترجاع؛ لا يصبح مخزناً للملفات.
- Neo4j يحفظ الروابط بين الشخصيات والمشاهد واللقطات والأحداث والأصول.
- R2 يحفظ الباينري والنسخ؛ لا تخزن الفيديو والصور الكبيرة في Postgres أو Git.
- Linear يحفظ حالة التنفيذ الهندسي؛ لا يستخدم كقاعدة تشغيل.
- Notion يحفظ إجراءات العمل والسياسات وأدلة الوكلاء؛ لا يحفظ الأسرار أو ملفات المستودع.

## مخطط النشر

```mermaid
flowchart TB
  USER["Operators / Creative Team"] --> EDGE["Cloudflare DNS + Access"]
  EDGE --> UI["Private Studio UI"]
  EDGE --> MCP["MCP Gateway"]
  EDGE --> A2A["A2A Gateway"]
  UI --> API["Railway API + Agent Runtime"]
  MCP --> API
  A2A --> API
  API --> GW["Single Model Gateway"]
  GW --> PROVIDERS["Cloud AI Providers"]
  API --> PG["Supabase PostgreSQL"]
  API --> VEC["Zilliz Vector DB"]
  API --> GRAPH["Neo4j Aura"]
  API --> R2["Cloudflare R2"]
  OPS["GitHub + Linear + Notion"] --> API
  LOCAL["Windows DCC Bridge"] <--> MCP
```

## Model Gateway decision

- آخر طلب صريح ذكر LiteLLM على Railway مع نطاق API.
- OmniRoute كان مرشحاً سابقاً وله نطاق router.
- لا نشغّل بوابتين قبل اختبار موحد: provider coverage، OAuth/API-key، streaming، images/audio/video، retries/fallback، usage/cost logs، OpenAI-compatible API.
- النطاق canonical المقترح للبوابة هو `api.raidanstudio.com`; يبقى `router.raidanstudio.com` غير مفعّل حتى حسم القرار.

## التشغيل الإبداعي

Writing → Visual Development → Production → Review → Final. اعتماد الكتابة والتطوير البصري شرط قبل الإنتاج. الإنتاج لقطة بلقطة عبر مزودات سحابية، والتحرير والتجميع عبر DCC محلي متصل بـ MCP. كل تشغيل إنتاجي يدوي.

## بيئة التشغيل

- الجذر المحلي: `D:\CreativeStudio`.
- لا نماذج توليد محلية.
- افحص نسخ التطبيقات ومهاراتها قبل بناء bridge.
- الخدمات السحابية قابلة للاستبدال عبر adapters ومتغيرات البيئة.
