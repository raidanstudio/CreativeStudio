# Prompt 05 — Quality, Free-Tier & Release Gate

قبل أي نشر أو تسليم:

- شغّل lint, typecheck, unit, integration, security and migration tests المتاحة.
- اختبر RLS والعزل بين المشاريع والمستخدمين.
- اختبر free-only policy: رفض paid plans، paid add-ons، API billing، overage وtrial-credit dependency.
- اختبر أن quota guard يوقف الخدمة قبل تجاوز الحصة.
- اختبر manual production gate ومنع الانتقال عند غياب الاعتماد.
- تحقق من عدم وجود secrets في Git history, logs, artifacts, screenshots أو مجلد المزامنة.
- نفذ backup/restore drill غير مدفوع.
- افحص DNS/TLS/Access/health لكل نطاق.
- راجع الشروط الحالية لـ Vercel Hobby ولا تنشر عليه المنتج التجاري.
- جهّز release notes، rollback plan، known limitations، وموافقة مالك المشروع.
- لا تنشر production ولا تشغّل توليداً أو renders إلا بعد موافقة صريحة منفصلة.
- إذا لم يكن النشر $0 بشكل موثوق، لا تنشره؛ أعد الحالة BLOCKED_BY_ZERO_COST_POLICY.
