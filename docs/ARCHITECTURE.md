# المعمارية السحابية — Raidan Studio

**الإصدار:** 4.0 · 2026-12-04  
**الحالة:** تصميم cloud-first للتنفيذ في Codex Cloud؛ ليس إعلاناً أن جميع الخدمات منشورة.

## المبادئ

1. التطوير والبناء والاختبارات تتم في Codex Cloud، ومستودع GitHub هو مصدر الكود الوحيد.
2. لا يُشترط وجود نسخة محلية من المستودع على Windows.
3. D:\CreativeStudio مساحة تبادل ومزامنة للمواد الداخلة والخارجة فقط.
4. الإنفاق الإضافي المسموح به حالياً صفر دولار.
5. كل خدمة تعمل على free tier حقيقي ومتكرر؛ لا trials مؤقتة ولا overages ولا upgrades.
6. كل خدمة خلف adapter، ومصدر حقيقة واحد لكل نوع بيانات.
7. لا نشر إنتاجي أو توليد إبداعي تلقائي؛ موافقة بشرية صريحة.

## فصل البيئات

| البيئة | الدور | أين تعمل |
|---|---|---|
| Engineering | كتابة الكود، تعديل الملفات، الاختبارات، PRs | Codex Cloud |
| Source control | كود، وثائق، IaC، اختبارات | GitHub private repository |
| Cloud runtime | API، الوكلاء، الخدمات | Cloudflare Free وRailway Free عند ملاءمة القيود |
| Data plane | البيانات الوصفية والعلاقات والمتجهات | Supabase Free، Zilliz Free، Neo4j AuraDB Free حسب التوفر |
| Object storage | الملفات الثنائية والمراجع والمخرجات | R2 ضمن الحصة المجانية الحالية |
| Local exchange | مدخلات/مخرجات ومراجع ونسخ عمل | Windows D:\CreativeStudio |
| Local execution | DCCs وMCP agents | جهاز Windows؛ لا AI inference محلي |

## توزيع الاستضافة المجانية

| الخدمة | الاستخدام الحالي المقترح | السياسة |
|---|---|---|
| Cloudflare Free | DNS، Access، static UI/Pages، Workers خفيفة، R2 | لا paid Workers أو Stream أو Images؛ لا تتجاوز الحصص |
| Railway Free | API/agent service صغيرة event-driven | ضمن الرصيد المجاني فقط؛ sleep عند الخمول؛ لا Hobby/Pro |
| Supabase Free | PostgreSQL وAuth/RLS وسجل التشغيل | لا ترقية؛ راقب حدود DB/storage/egress والتوقف بسبب الخمول |
| Zilliz Free | vector retrieval | فقط free cluster الحالي/المتاح وضمن quota |
| Neo4j AuraDB Free | graph continuity/relationships | فقط Free instance وضمن limits |
| Vercel Hobby | لا يستضيف منتج Raidan التجاري | الشروط تقصر Hobby على personal/non-commercial use |
| GitHub | المصدر وPRs وCI المتاح ضمن الحصة | لا Git LFS أو Actions مدفوعة أو تجاوز حصص |
| Codex Cloud | التطوير والاختبارات | ليس production host ولا مخزن ملفات دائم |

## بنية الخدمات

- Cloudflare Access يحمي لوحة التحكم وواجهات الإدارة.
- Cloudflare Pages تقدم الواجهة الثابتة عند إمكانها ضمن Free.
- Cloudflare Workers تنفذ edge/API خفيفة قصيرة التنفيذ.
- Railway Free يستضيف API/agent runtime عند الطلب إذا أثبتت القياسات أن الذاكرة والـ CPU والرصيد المجاني كافية. تجنب polling loops وWebSockets الدائمة والـ always-on workers.
- Supabase PostgreSQL يحفظ المشاريع والمستخدمين والصلاحيات وحالات workflow والأصول والإصدارات والموافقات وسجل التدقيق.
- Zilliz يحفظ embeddings ومراجع المصدر فقط.
- Neo4j يحفظ العلاقات الدرامية والسببية والزمن والاستمرارية.
- R2 يحفظ الملفات الثنائية؛ لا تخزن الفيديو/الصورة في Postgres أو Git.
- Redis غير مطلوب في baseline؛ لا تضفه.

## مخطط الاتصال

~~~mermaid
flowchart TB
  DEV["Codex Cloud"] <--> GH["Private GitHub Repository"]
  GH --> CF["Cloudflare Free: Pages / Workers / Access"]
  CF --> API["Cloudflare Worker API / Railway Free Runtime"]
  API --> PG["Supabase Free: PostgreSQL"]
  API --> VEC["Zilliz Free: Vectors (optional)"]
  API --> GRAPH["Neo4j AuraDB Free (optional)"]
  API --> R2["Cloudflare R2: assets"]
  LOCAL["Windows D:\CreativeStudio sync workspace"] <--> BRIDGE["Local MCP / Sync Bridge"]
  BRIDGE -->|"Outbound HTTPS + short-lived signed URLs"| API
  BRIDGE <--> DCC["Blender / DaVinci / Adobe / Moho / OpenToonz / FL Studio"]
~~~

## D:\CreativeStudio — حد المزامنة

هذا المسار ليس مشروعاً برمجياً ولا backend. بنية المجلدات:
- incoming/: ملفات سحابية مسندة للوكيل/المستخدم.
- references/: مراجع معتمدة.
- working/: نسخ العمل المحلية.
- outgoing/: نتائج محلية تنتظر الرفع.
- manifests/: manifest, version, checksum, provenance.
- conflicts/: نسخ متعارضة محفوظة دون overwrite.
- cache/: cache قابل لإعادة البناء.
- logs/: logs منقحة.

المزامنة تبدأ من الجهاز باتصالات HTTPS صادرة. لا تفتح inbound port ولا تتطلب Tunnel. استخدم device approval، short-lived signed URLs، resumable upload/download، checksums، version IDs. الحذف المحلي لا يحذف السحابة، والرفع لا يستبدل إصداراً أحدث.

## بوابة التكلفة

- جميع adapters المدفوعة معطلة افتراضياً.
- لا تستدعِ مزود توليد API إلا مع recurring free quota مثبتة ومن دون billing overage.
- عند بلوغ 70% من أي quota: أوقف الطلبات غير الضرورية ونبّه المشغل.
- عند بلوغ 85%: أوقف الخدمة/الميزة قبل تجاوز الحصة.
- إذا تعذر منع الفوترة أو لم تكن الحصة مؤكدة، لا تستخدم الخدمة.
- لا تعتبر trial credits أو اشتراك Codex/ChatGPT الشخصي رصيد API للخلفية.

## سير الإنتاج

Writing → Visual Development → Production → Review → Final. اعتماد الكتابة والتطوير البصري شرط قبل الإنتاج، والـ production trigger يدوي. كل shot مرتبط بالنص والمراجع وإصدار prompt والمزود والموديل والتكلفة والناتج والموافقة.

## المصادر الرسمية للخطط

- Railway: https://railway.com/pricing
- Cloudflare Workers: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare R2: https://developers.cloudflare.com/workers/platform/pricing/
- Supabase: https://supabase.com/pricing
- Zilliz: https://docs.zilliz.com/docs/limits
- Neo4j Aura: https://neo4j.com/docs/aura/quotas-and-limits/
- Vercel Terms: https://vercel.com/legal/terms
