# Environment Variables & Secrets — Cloud Runtime

## القاعدة الأساسية

هذا الملف يصف متغيرات **الخدمات السحابية**. لا تنسخ .env.example إلى D:\CreativeStudio ولا تضع أسرار الخلفية على جهاز Windows. Codex Cloud يستخدم بيئة التطوير وأسرارها؛ وكل منصة نشر لها متغيرات وأسرار مستقلة.

- GitHub: لا أسرار.
- Codex Cloud: متغيرات لازمة للاختبار فقط، بأقل صلاحيات.
- Cloudflare Workers: bindings/secrets خاصة بالـ Worker.
- Railway: service-scoped variables فقط.
- Supabase/Zilliz/Neo4j/R2: credentials على الخادم فقط.
- Windows local bridge: device authorization محفوظ في Windows Credential Manager، وليس ملف .env داخل مجلد المزامنة.

## سياسة التكلفة

المتغيرات الإلزامية في جميع الخدمات:
- BILLING_POLICY=free_only
- ALLOW_PAID_SERVICES=false
- ALLOW_USAGE_OVERAGE=false
- ALLOW_PAID_AI_APIS=false
- ALLOW_PLAN_UPGRADES=false

هذه حواجز تطبيقية ولا تستبدل قيود الفوترة داخل لوحات المزودين. يجب التحقق من الخطة والحدود قبل النشر. إذا لم يمكن منع الفوترة، لا تنشئ المورد.

## متغيرات الخدمات

| المجموعة | المتغيرات | مكانها |
|---|---|---|
| Runtime | APP_ENV, NODE_ENV, LOG_LEVEL, TZ | كل خدمة حسب الحاجة |
| Free-only guard | BILLING_POLICY, ALLOW_PAID_SERVICES, ALLOW_USAGE_OVERAGE, ALLOW_PAID_AI_APIS, ALLOW_PLAN_UPGRADES | كل خدمة تنفذ provisioning/usage |
| Public URLs | PUBLIC_SITE_URL, PUBLIC_STUDIO_URL, PUBLIC_API_URL, PUBLIC_ASSETS_URL | واجهة/خدمة |
| Supabase | SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, DATABASE_URL | API/Workers server-side only |
| Zilliz | ZILLIZ_CLOUD_URI, ZILLIZ_CLOUD_TOKEN, ZILLIZ_COLLECTION_PREFIX | adapter عند تفعيله |
| Neo4j | NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD, NEO4J_DATABASE | adapter عند تفعيله |
| R2 | R2_ACCOUNT_ID, R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_PRIVATE, R2_BUCKET_PUBLIC, R2_BUCKET_BACKUPS | API/Worker server-side |
| Auth | AUTH_ISSUER, AUTH_AUDIENCE, AUTH_JWKS, AUTH_SECRET, SESSION_SECRET, ENCRYPTION_KEY | server-side |
| API limits | RATE_LIMIT_PER_MINUTE, QUOTA_USAGE_PERCENT | `apps/api/wrangler.toml` لكل بيئة |
| MCP/A2A | MCP_SHARED_SECRET, A2A_SIGNING_SECRET | gateways only |
| Deployment automation | CLOUDFLARE_API_TOKEN, RAILWAY_TOKEN, GITHUB_TOKEN | Codex Cloud deploy environment only, least privilege |
| Workspace connectors | LINEAR_API_KEY, NOTION_API_TOKEN | optional backend adapters only |

`AUTH_ISSUER` و`AUTH_AUDIENCE` معرّفان عامّان يُكتبان في `apps/api/wrangler.toml`. `AUTH_SECRET` سرّ Worker يُضاف بأمر `wrangler secret put` أو من بيئة النشر المحمية، ولا يُكتب في أي ملف متعقّب؛ بوابة `check:worker-vars` ترفض وجوده في `[vars]`. `RATE_LIMIT_PER_MINUTE` و`QUOTA_USAGE_PERCENT` قيم تشغيلية معلنة لكل بيئة، ويُرفض صفر أو نسبة فوق 100.

## مزودات الذكاء الاصطناعي

لا تضع مفاتيح OpenAI/Anthropic/Google/Kling/ElevenLabs/Runway/Fal وغيرها في .env.example كدعوة لاستخدامها. لا تُفعّل أي API إلا إذا:
1. يوجد free recurring quota موثق.
2. لا يتطلب plan مدفوعاً.
3. لا يمكن أن ينتج عنه overage أو charge تلقائي.
4. الخدمة متوافقة مع شروط الاستخدام والخصوصية.
5. تم اعتمادها لمهمة محددة.

إلا ذلك، يبقى adapter disabled ولا يتم استدعاؤه.

## Windows local sync — إعدادات غير سرية

المسار المحلي الافتراضي D:\CreativeStudio يضبط في إعدادات local bridge. يمكن استخدام:
- LOCAL_SYNC_ROOT
- LOCAL_SYNC_MODE=outbound_poll
- LOCAL_SYNC_API_BASE_URL

لا تستخدم LOCAL_BRIDGE_TOKEN طويل العمر في .env أو مجلد المزامنة. سجّل الجهاز بموافقة المستخدم وخزّن device credential في Windows Credential Manager. استخدم signed URLs قصيرة الصلاحية للملفات.

## الملفات

- .env.example: أسماء وقيم عامة/placeholder لخدمات السحابة فقط.
- .env.local.example: إعدادات مسار المزامنة المحلي غير السرية فقط.
- لا تنشئ .env محلياً تلقائياً.
- لا تطبع أي قيمة سرية. أظهر اسم المتغير وحالة وجوده فقط.

## التحقق

استخدم node scripts/validate-env.mjs --profile free-policy لفحص حواجز $0، و--profile cloud-api أو اسم خدمة محدد لفحص متغيرات runtime داخل بيئة Codex Cloud/الخدمة.
