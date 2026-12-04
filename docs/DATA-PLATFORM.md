# منصة البيانات والذاكرة

## التوزيع المعتمد

| الخدمة | الاستخدام | مصدر الحقيقة؟ |
|---|---|---|
| Supabase PostgreSQL | بيانات التشغيل والهوية والحالات والصلاحيات والسجل | نعم |
| Zilliz Cloud | embeddings وsemantic retrieval | لا؛ يحتفظ بمراجع المصدر |
| Neo4j Aura | graph relationships، continuity، chronology، causality | بيانات مشتقة/مترابطة |
| Cloudflare R2 | ملفات المصدر والوسائط والنسخ الاحتياطية | نعم للباينري |
| Upstash Redis | cache/queues/rate limiting عند الحاجة | لا |

## Supabase

المشروع الحالي `RaidanStudio`، الحالة `ACTIVE_HEALTHY`، PostgreSQL 17.12، منطقة Singapore (`ap-southeast-1`)، وخطة المؤسسة الظاهرة Free. مخطط `public` كان خالياً عند الفحص الأولي، وامتداد `vector` متاح لكنه غير مثبت.

- استخدمه كقاعدة تشغيل رئيسية.
- فعّل RLS على الجداول ذات البيانات الخاصة.
- طبّق migrations versioned من Git.
- لا تخزّن الوسائط الكبيرة داخله.
- لا تثبّت pgvector تلقائياً؛ Zilliz هو محرك المتجهات المعتمد.

## Zilliz

- بحث دلالي في النصوص والمشاهد والأصول والمراجع.
- اربط كل vector بـ `tenant_id`, `project_id`, `asset_id`, `source_version`, `embedding_model`.
- سجّل model/version/dimensions لإعادة الفهرسة.
- الخطة المجانية المنشورة: 5 GB، حتى 5 collections، و2.5M vCUs شهرياً؛ راقب الحدود.

## Neo4j Aura

استخدمه للعلاقات التي تتجاوز الربط الجدولي: Character → Scene → Shot → Asset، العلاقات الدرامية، السببية، الزمن، الاستمرارية، ومصادر المراجع. AuraDB Free المنشور بحد 1 GB، و200,000 nodes، و400,000 relationships؛ تعامل معه كـ prototype حتى يثبت حجم الرسم واحتياج التوفر.

## Cloudflare R2

- `studio`: بيانات سلسلة/مشروع ومراجعات Markdown/JSON/CSV/PNG؛ خاص.
- `raidanstudio-production`: مراجع PNG عامة؛ custom domain `production.raidanstudio.com`.
- `animation-studio-backups`: chunks وsnapshot metadata؛ لا تحذف.
- `raidanstudio-dev-assets` و`raidanstudio`: فارغان عند الفحص.

لا تربط البكتات الخاصة بدومين عام. استخدم public bucket فقط للأصول المعتمدة. فعّل CORS بقائمة origins محددة عند الحاجة.

## Redis

لا تنشئ Redis قبل إثبات حاجة runtime. إذا احتاج LiteLLM أو queue إلى Redis، قارن Upstash Free مع Railway حسب المنطقة والـ latency والـ persistence. Upstash Free المنشور: 250 MB، 10 GB bandwidth، 500K commands شهرياً. لا تستخدم Redis كمصدر دائم للحالة.
