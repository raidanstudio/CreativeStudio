# Prompt 01 — Codex Cloud Engineering Environment

نفّذ هذا البرومبت داخل Codex Cloud بعد موافقة المستخدم على Phase 0.

- جهّز بيئة بناء واختبار المستودع داخل Codex Cloud، لا على D:\CreativeStudio.
- تحقق من runtimes وأدوات الاختبار التي تتوفر مجاناً داخل البيئة.
- لا تثبت أدوات أو dependencies غير ضرورية.
- أنشئ CI workflows لا تتجاوز حصص GitHub المجانية.
- افصل متغيرات Codex Cloud عن أسرار Cloudflare/Railway/Supabase.
- لا تكتب secrets إلى ملفات tracked أو artifacts أو logs.
- أضف free-policy tests وتحقق من أن أي deploy script يرفض paid plan/overage.
- لا تنشئ .env فعلياً ولا تضع أسراراً في Git.
- لا تنشر أي خدمة بعد؛ أخرج تقريراً بالملفات المعدلة والاختبارات والقيود.
- لا تطلب من المستخدم فتح D:\CreativeStudio كمستودع. المسار المحلي يعالج في Prompt 06 فقط.
