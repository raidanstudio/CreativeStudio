
# Environment Variables & Secrets

## المبدأ

.env.example هو قاموس المتغيرات، وليس ملف تشغيل مكتمل. انسخه إلى .env محلياً، ولا ترفع .env إلى GitHub أو Notion أو Linear. متغيرات الإنتاج توضع في Secret Manager الخاص بالخدمة التي تستخدمها.

## متغيرات محددة مسبقاً من جرد الحساب

- Supabase Project Ref: ljzpdhwmpvuipjiupckj
- Supabase URL: https://ljzpdhwmpvuipjiupckj.supabase.co
- Supabase DB host: db.ljzpdhwmpvuipjiupckj.supabase.co
- Cloudflare Account ID: 9b8fb428b0f704dcc1e9000a3867a43e
- Cloudflare Zone ID: 01ef645c93c25bfaece8200d5ec1b691
- R2 endpoint: https://9b8fb428b0f704dcc1e9000a3867a43e.r2.cloudflarestorage.com
- R2 buckets: studio, raidanstudio-production, animation-studio-backups

## مجموعات المتغيرات

| المجموعة | أمثلة | مكانها |
|---|---|---|
| App config | APP_ENV, NODE_ENV, TZ, LOG_LEVEL | local/service config |
| Public URLs | PUBLIC_*_URL | public config |
| Supabase | SUPABASE_URL, SUPABASE_SECRET_KEY, DATABASE_URL | API runtime |
| Zilliz | ZILLIZ_CLOUD_URI, ZILLIZ_CLOUD_TOKEN | API runtime |
| Neo4j | NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD | API runtime |
| R2 | R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY | API runtime |
| Cloudflare | CLOUDFLARE_API_TOKEN | deployment automation only |
| App security | AUTH_SECRET, SESSION_SECRET, ENCRYPTION_KEY | server only |
| MCP/A2A | MCP_SHARED_SECRET, A2A_SIGNING_SECRET | gateway/runtime |
| Providers | OPENAI_API_KEY, KLING_ACCESS_KEY, ELEVENLABS_API_KEY etc. | only the adapter that needs them |
| Workspace connectors | GITHUB_TOKEN, LINEAR_API_KEY, NOTION_API_TOKEN | only when backend automation is implemented |
| Local DCC | LOCAL_STUDIO_ROOT, *_EXECUTABLE, LOCAL_BRIDGE_TOKEN | Windows bridge |

## قواعد التوزيع

- لا تمرر كل متغيرات البيئة إلى كل خدمة. استخدم أقل صلاحيات ممكنة.
- لا تضع مفاتيح server-side أو service role في الواجهة الأمامية.
- ChatGPT plugins/connectors ليست بديلاً عن API credentials لخدمات runtime.
- لا تنشئ Redis قبل إثبات حاجة فعلية.
- لا تضع مفاتيح مزودي التوليد في خدمات لا تستخدمها.
- استخدم مفاتيح منفصلة للتطوير والاختبار والإنتاج.
- لا تطبع قيم الأسرار في logs أو تقارير Codex.

## القيم غير المتاحة

لم يتم وضع قيم سرية في المستودع. حقول __SET_ME__ تحتاج إدخالاً من حساب المزود. لا يمكن إنشاء .env حقيقي على جهاز Windows من خلال تعديل GitHub وحده؛ شغّل bootstrap محلياً ثم أدخل القيم في مدير الأسرار أو الملف المحلي.

## التحقق

- Local: node scripts/validate-env.mjs --profile local
- API: node scripts/validate-env.mjs --profile api
- Data: node scripts/validate-env.mjs --profile data

أداة التحقق تطبع أسماء المتغيرات الناقصة فقط، ولا تطبع القيم.
