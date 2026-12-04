# Prompt 05 — Quality, Security & Release Gate

قبل أي نشر أو تسليم:

- شغّل lint, typecheck, unit, integration, security, and migration tests المتاحة.
- اختبر RLS والعزل بين المشاريع والمستخدمين.
- اختبر manual production gate ومنع الانتقال عند غياب الاعتماد.
- اختبر provider failure, retries, timeouts, rate limits, and cost caps.
- تحقق من عدم وجود secrets في Git history, logs, artifacts, screenshots.
- نفذ backup/restore drill غير مدمر.
- افحص DNS/TLS/Access/health لكل نطاق.
- جهّز release notes، rollback plan، known limitations، وموافقة مالك المشروع.
- لا تنشر production ولا تشغّل توليداً أو renders إلا بعد موافقة صريحة منفصلة.
