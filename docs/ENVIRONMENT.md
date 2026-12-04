# Environment Variables & Secrets

## القاعدة

- `.env.example` يوثق أسماء المتغيرات ويحتوي معرفات عامة تم التحقق منها فقط.
- انسخه إلى `.env` محلياً؛ لا ترفعه إلى Git.
- ضع القيم الإنتاجية في Railway Variables أو Cloudflare Worker Secrets/Bindings أو Vercel Environment Variables حسب مكان التنفيذ.
- لا تنسخ الأسرار إلى Notion أو Linear أو GitHub.
- عند التشخيص اطبع اسم المتغير وحالة وجوده فقط، لا قيمته.

## المتغيرات الأساسية

| Variable | الاستخدام | Secret؟ | المصدر |
|---|---|---:|---|
| APP_ENV / NODE_ENV / LOG_LEVEL / TZ | إعداد الخدمة | لا | config |
| PUBLIC_*_URL | روابط الواجهات | لا | سجل النطاقات |
| SUPABASE_URL / PROJECT_REF / DB_HOST | اتصال Supabase | لا | Supabase |
| SUPABASE_PUBLISHABLE_KEY | client مع RLS | لا، public | Supabase |
| SUPABASE_SECRET_KEY / DATABASE_URL | server/database | نعم | Supabase |
| ZILLIZ_CLOUD_URI | vector endpoint | لا | Zilliz |
| ZILLIZ_CLOUD_TOKEN | vector auth | نعم | Zilliz |
| NEO4J_URI / USERNAME | graph connection | لا/حسب السياسة | Neo4j |
| NEO4J_PASSWORD | graph auth | نعم | Neo4j |
| REDIS_URL / UPSTASH_* | cache/queue عند الحاجة | نعم | Upstash/Railway |
| R2_ENDPOINT / BUCKET_* | object storage | لا | Cloudflare |
| R2_ACCESS_KEY_ID / SECRET_ACCESS_KEY | R2 auth | نعم | Cloudflare |
| AUTH_SECRET / SESSION_SECRET / ENCRYPTION_KEY | auth/session/crypto | نعم | generate securely |
| MCP_SHARED_SECRET / A2A_SIGNING_SECRET | internal service auth | نعم | generate securely |
| CLOUDFLARE_API_TOKEN | Cloudflare automation | نعم | least-privilege token |
| LINEAR_API_KEY / NOTION_API_TOKEN | runtime API adapters | نعم | provider consoles |
| GITHUB_TOKEN / RAILWAY_TOKEN / VERCEL_TOKEN | automation/deploy | نعم | provider consoles |
| provider API keys | cloud inference/creative generation | نعم | each provider |

## ملفات وبيئات التشغيل

الملف الموحد `.env.example` يحتوي مجموعات Core, Providers, Windows DCC. في النشر لا تنسخ كل المفاتيح لكل خدمة؛ امنح كل runtime أقل مجموعة لازمة.

- Local Windows: user-only .env under `D:\CreativeStudio`.
- Railway: service-scoped variables.
- Cloudflare: Worker bindings for R2/KV/service bindings; secrets for tokens.
- Vercel: project/environment-scoped variables only after a project is selected.

## قواعد الأسرار

- لا تضع privileged database keys في browser.
- فضّل tokens محدودة الصلاحيات على account-wide tokens.
- افصل dev/staging/production.
- دوّر credentials بعد أي كشف أو تغيير صلاحيات.
- لا تضع production secrets في preview environments إلا عند الضرورة.
- لا تفترض أن ChatGPT connector credentials قابلة للاستخدام من backend.

## متغيرات غير مهيأة

Zilliz وNeo4j endpoints/tokens تُؤخذ من الكونسول؛ لم يتم تخمينها. Redis يبقى غير مفعّل حتى تثبت حاجة runtime. مفاتيح المزودات الاختيارية تظل غير مهيأة حتى اختيار الخدمة والموافقة على التكلفة.
