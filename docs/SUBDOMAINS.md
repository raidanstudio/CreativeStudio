
# سجل النطاقات الفرعية

## النطاقات القائمة

| Hostname | الوظيفة | الحالة |
|---|---|---|
| raidanstudio.com وwww | الموقع الرئيسي على Worker site | نشط |
| production.raidanstudio.com | R2 public bucket | نشط |
| voice.raidanstudio.com | CNAME إلى Vercel DNS | DNS موجود؛ لم يتم التحقق من Vercel deployment |
| api.raidanstudio.com | Railway verification TXT | لا توجد خدمة API مؤكدة بعد |

## النطاقات التنظيمية المنشأة

| Hostname | الوظيفة | الوجهة | الحالة |
|---|---|---|---|
| links.raidanstudio.com | دليل الخدمات | Worker links-directory | منشور؛ محمي بـ Cloudflare Access |
| docs.raidanstudio.com | اختصار وثائق Codex | Worker redirect إلى مستودع GitHub الخاص | منشور؛ محمي بـ Cloudflare Access |
| assets.raidanstudio.com | اسم موحد لأصول R2 العامة | R2 bucket raidanstudio-production | تم ربط الدومين؛ SSL/ownership كان Pending في آخر تحقق |

## نطاقات محجوزة وليست منشورة

| Hostname | الوظيفة | شرط التفعيل |
|---|---|---|
| studio.raidanstudio.com | لوحة الإدارة العربية | نشر الواجهة وفحص الصحة وCloudflare Access |
| api.raidanstudio.com | API وModel Gateway | نشر الخدمة واختبار auth/health |
| agent.raidanstudio.com | Agent Runtime | نشر runtime واختبار الصلاحيات |
| mcp.raidanstudio.com | MCP Gateway | نشر gateway واختبار المصادقة |
| a2a.raidanstudio.com | Agent-to-Agent | نشر endpoint واختبار التوقيع |
| router.raidanstudio.com | اسم توافق سابق للبوابة | قرار LiteLLM مقابل OmniRoute |
| status.raidanstudio.com | حالة الخدمات | health checks فعلية |

## قواعد DNS

- لا تنشئ A/CNAME إلى وجهة تخمينية.
- لا تعدّل MX/DKIM/SPF/DMARC في مهام النطاقات الفرعية.
- لا تجعل واجهات الإدارة وMCP وA2A عامة.
- assets مخصص فقط للمخرجات العامة المعتمدة؛ تبقى studio ونسخ backup خاصة.
- لا تصف أي نطاق بأنه جاهز قبل فحص DNS وTLS وHTTP health.
