# Prompt 02 — Data Foundation (Free Resources Only)

نفّذ طبقة البيانات بعد موافقة المستخدم على التدقيق، وبعد التحقق من أن الموارد الحالية على Free tier.

1. افحص Supabase الحالي ومخططاته وسياساته ونسخه الاحتياطية قبل أي DDL.
2. أعد استخدام مشروع Supabase Free الحالي؛ لا تنشئ مشروعاً ثانياً ولا ترقِّ الخطة.
3. صمم migrations versioned لجداول projects, users/memberships, workflow_phases, assets, asset_versions, approvals, provider_runs, audit_events.
4. أضف tenant/project isolation وRLS واختبارات صلاحيات سلبية وإيجابية.
5. فعّل Zilliz فقط إذا كان Free cluster موجوداً/متاحاً وضمن 5 GB و2.5M vCUs/month؛ لا تنشئ Serverless/Dedicated.
6. فعّل Neo4j فقط إذا كان AuraDB Free متاحاً وضمن 1 GB و200k nodes و400k relationships.
7. استخدم R2 buckets الموجودة فقط، وراقب 10 GB-month وClass A/B free allowances. لا تنشئ اشتراكاً جديداً أو bucket إن تطلب ذلك تفعيل منتج مدفوع.
8. لا تضف Redis أو vector DB أو graph DB ثانية.
9. خطط idempotent indexing/outbox بين Postgres وZilliz وNeo4j.
10. خطط backup/restore غير مدفوع ولا تحذف بيانات.

إذا تعذر ضمان $0، أوقف الجزء المعني وقدم بديلاً مجانياً أو أجّله. لا تطبع tokens أو كلمات مرور.
