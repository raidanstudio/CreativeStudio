# Prompt 06 — Windows Local Sync Bridge & DCC Agents

هذا البرومبت ينفذ بعد استقرار cloud API/storage والـ auth. لا يحول المشروع إلى local-first.

## الهدف

إنشاء طبقة محلية خفيفة على Windows لربط البرامج والوكلاء المحليين بالمنصة السحابية. مساحة الملفات الوحيدة هي D:\CreativeStudio. لا تنسخ مستودع التطبيق إليها.

## المتطلبات

- local bridge يبدأ اتصالات HTTPS صادرة إلى cloud API؛ لا public inbound port ولا Cloudflare Tunnel افتراضياً.
- device registration بموافقة صريحة، scoped permissions، revocation، وcredential محفوظ في Windows Credential Manager.
- استخدم short-lived signed URLs وresumable transfers وchecksums.
- مزامنة manifest-based مع asset ID, version, checksum, project ID, source, status, timestamp.
- أنشئ المجلدات: incoming, references, working, outgoing, manifests, conflicts, cache, logs.
- لا تضع secrets أو .env أو cloud service keys في المجلد.
- لا تحذف cloud assets عند حذف local files.
- لا overwrite لإصدار أحدث؛ أنشئ conflict copy.
- upload يضيف version جديداً ولا يستبدل الأصل.
- كل final/publish يحتاج موافقة بشرية.

## DCC / MCP

اكتشف البرامج المحلية وإصداراتها ومساراتها فقط: Blender, DaVinci Resolve, Adobe apps, Moho, OpenToonz, FL Studio. لا تثبت أو تحدث أو تزيل شيئاً دون موافقة.

اربط MCP adapters فقط للتطبيقات المثبتة والمدعومة. الوكيل المحلي ينفذ مهام التحرير/التركيب/التجميع، وليس استضافة API أو قواعد البيانات أو تشغيل نماذج AI محلية.

## الاختبارات

- device authentication and revocation.
- signed URL expiry.
- interrupted/resumed download and upload.
- checksum mismatch.
- conflict and version ordering.
- no delete propagation.
- no secret leakage.
- DCC app unavailable/version mismatch.
- zero-cost sync quota enforcement.

لا تبدأ تنفيذ هذا البرومبت قبل اعتماد المرحلة، ولا تفتح أي منفذ inbound.
