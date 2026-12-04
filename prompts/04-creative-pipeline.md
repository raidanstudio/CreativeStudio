# Prompt 04 — Creative Production Workflow

ابنِ workflow للإنتاج الإبداعي بعد استقرار runtime والبيانات.

المراحل: Writing → Visual Development → Production → Review → Final.

- اعتماد Writing إلزامي قبل Visual Development/Production.
- اعتماد Visual Development إلزامي قبل Production.
- Production لا يبدأ إلا بضغط المستخدم على trigger يدوي.
- كل shot له script excerpt، character/location/style references، prompt version، provider/model/version، cost estimate، output asset/version، review state، approval actor/time.
- أنشئ كتالوج الشخصيات والمواقع والمراجع المعتمدة مع provenance وversioning.
- طبّق فحوص consistency للهوية والملابس والألوان والخطوط والمواقع والحركة والكاميرا والصوت.
- لا تشغّل مزودات توليد API إلا إذا ثبتت حصة مجانية متكررة ولا يوجد أي overage أو charge. خلاف ذلك يبقى التوليد الخارجي معطلاً في هذه المرحلة.
- ملفات الأصول النهائية والوسائط تحفظ في R2 ضمن الحصة المجانية؛ البيانات الوصفية في Supabase.
- المخرجات المحلية تنتقل عبر D:\CreativeStudio/outgoing إلى cloud sync bridge، ولا تعتبر نهائية قبل التحقق والموافقة.
- استخدم DCCs المحلية للتحرير والتركيب والتجميع عبر MCP بعد اكتشاف التطبيق ونسخته.
- لا تشغّل render أو batch أو توليداً مدفوعاً خلال الاختبارات.
