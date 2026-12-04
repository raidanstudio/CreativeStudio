# Prompt 03 — Runtime, Gateway, MCP & A2A

نفذ طبقة التطبيق بعد اعتماد Data Foundation.

- أعد فحص مشاريع Railway وخدماتها الحالية قبل الاستخدام.
- قارن LiteLLM وOmniRoute عملياً على provider coverage، streaming، OAuth/API keys، text/image/audio/video، retries/fallback، cost logging، وOpenAI-compatible endpoints.
- اختر بوابة واحدة فقط، ولا تنشرها قبل اعتماد القرار والتكلفة.
- نفذ API وagent runtime بواجهات health/readiness، logs منقحة، rate limits، timeouts، retries، circuit breakers.
- نفذ MCP وA2A بهويات منفصلة وصلاحيات scoped وتوقيع للطلبات وسجل تدقيق.
- اجعل الأدوات read-only افتراضياً. عمليات الكتابة والحذف والنشر والتوليد المدفوع تحتاج موافقة بشرية.
- لا تعتبر ChatGPT plugin credential اعتماداً للـ backend.
- لا تنشئ Redis إلا إذا أظهرت القياسات حاجة فعلية.
- اختبر فشل المزود وانقطاع الشبكة وانتهاء الصلاحية ورفض الصلاحيات.
