# Prompt 03 — Cloud Runtime, MCP & A2A (Free Only)

نفذ طبقة التطبيق بعد اعتماد Data Foundation.

- استخدم Cloudflare Workers Free للوظائف القصيرة وedge auth/API عند ملاءمتها لحدود CPU/request والطلبات اليومية.
- استخدم Railway Free فقط لخدمة API/agent صغيرة event-driven، إذا كانت ضمن الرصيد الشهري المجاني وحدود 1 vCPU/0.5 GB RAM والخدمة التي تنام عند الخمول. لا تستخدم Hobby أو Pro.
- لا تنشئ خدمة always-on أو polling loop أو WebSocket دائم على Railway Free.
- لا تستخدم Vercel Hobby لاستضافة منتج تجاري.
- لا تفعل Redis أو queue مدفوعة.
- قارن LiteLLM وOmniRoute نظرياً/اختبارياً فقط إذا أمكن بلا موارد مدفوعة؛ لا تنشر بوابتين ولا تستدعِ مزود API مدفوع.
- نفذ MCP/A2A auth scopes/audit مع حماية Cloudflare Access أو device-scoped credentials.
- الأدوات read-only افتراضياً. عمليات الكتابة والحذف والنشر والتوليد المدفوع تحتاج موافقة بشرية؛ التوليد المدفوع ممنوع في المرحلة الحالية.
- أضف free-quota counters/guards، وتوقف قبل 85% من الحدود.
- اختبر فشل المزود وانقطاع الشبكة وانتهاء الصلاحية ورفض الصلاحيات.
- إذا تطلبت أي ميزة خطة مدفوعة أو overage، لا تنفذها وسجلها BLOCKED_BY_ZERO_COST_POLICY.
