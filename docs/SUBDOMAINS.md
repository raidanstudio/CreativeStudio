# سجل النطاقات الفرعية

النطاق الأساسي `raidanstudio.com` وDNS على Cloudflare.

## النطاقات الموجودة

| Hostname | الوظيفة | الوجهة الحالية | الحالة |
|---|---|---|---|
| `raidanstudio.com`, `www` | الموقع الرئيسي | Cloudflare Worker `site` | نشط |
| `production.raidanstudio.com` | أصول عامة | R2 `raidanstudio-production` | نشط |
| `voice.raidanstudio.com` | تطبيق الصوت | CNAME إلى Vercel DNS | DNS موجود؛ لا يوجد Vercel project/deployment |
| `api.raidanstudio.com` | API/Gateway | Railway verification TXT فقط | لا توجد خدمة أو CNAME |

## النطاقات التنظيمية المنشأة

| Hostname | الوظيفة | الوجهة | الحالة |
|---|---|---|---|
| `links.raidanstudio.com` | دليل الخدمات والروابط | Worker `links-directory` | منشور؛ محمي بـ Access |
| `docs.raidanstudio.com` | بوابة وثائق Codex | Worker redirect إلى GitHub الخاص | منشور؛ محمي بـ Access |
| `assets.raidanstudio.com` | اسم موحد للأصول العامة | R2 `raidanstudio-production` | domain attached؛ SSL/ownership pending في آخر فحص |

## نطاقات محجوزة للتنفيذ

| Hostname | الدور | شرط إنشاء DNS |
|---|---|---|
| `studio.raidanstudio.com` | لوحة التحكم الخاصة | نشر الواجهة وفحص health |
| `api.raidanstudio.com` | API وModel Gateway | نشر API واختبار auth/health |
| `agent.raidanstudio.com` | Agent Runtime | نشر runtime واختبار الصلاحيات |
| `mcp.raidanstudio.com` | MCP Gateway | نشر gateway واختبار المصادقة |
| `a2a.raidanstudio.com` | Agent-to-Agent | نشر endpoint واختبار التوقيع |
| `router.raidanstudio.com` | اسم سابق/توافق للبوابة | حسم LiteLLM مقابل OmniRoute |
| `status.raidanstudio.com` | حالة الخدمات | وجود health checks حقيقية |

## قواعد DNS

- لا تنشئ A/CNAME إلى IP أو hostname تخميني.
- Worker Custom Domains وR2 Custom Domains تُربط من الخدمة نفسها.
- لا تعدّل MX/DKIM/SPF/DMARC أثناء أعمال النطاقات الفرعية.
- احتفظ بسجل Railway TXT الحالي تحت `_railway-verify.api.raidanstudio.com`.
- لا تجعل واجهات الإدارة أو MCP أو A2A عامة.
- اجعل `assets` عاماً فقط للمخرجات المعتمدة. تبقى `studio` والنسخ الاحتياطية خاصة.
- لا تعلن hostname على أنه live إلا بعد DNS/TLS/health verification.
