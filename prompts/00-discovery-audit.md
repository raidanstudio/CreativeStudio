# Prompt 00 — Discovery Audit (READ ONLY)

نفّذ تدقيقاً شاملاً لمستودع CreativeStudio وجهاز Windows والموارد المتصلة. اقرأ AGENTS.md وCODEX_START.md وكل وثائق المعمارية والجرد والأمان.

**ممنوع في هذه المهمة:** الكتابة أو الحذف أو التثبيت أو تغيير DNS أو إنشاء موارد أو تنفيذ migrations أو النشر أو استهلاك أرصدة توليد.

افحص:
- repository integrity وgit status والملفات المفقودة والروابط الداخلية المكسورة.
- بيئة Windows ومسار D:\\CreativeStudio والتبعيات المحلية.
- DCCs وإصداراتها وMCP bridges المتاحة.
- أسماء متغيرات البيئة ووجودها فقط؛ لا تطبع قيم الأسرار.
- اتصالات الخدمات: Cloudflare, Vercel, Railway, Supabase, Zilliz, Neo4j, R2, GitHub, Linear, Notion.
- الأقراص وBuckets وDatabases والنسخ الاحتياطية والاستخدام والتكلفة والقيود.
- كل خدمة/Plugin: capability، طريقة المصادقة، API/runtime support، حدود الخطة، التكلفة، وسبب الاستخدام.

أخرج جدولاً لكل مورد بحالة واحدة: CONNECTED, CONFIGURED, MISSING, BLOCKED, NOT VERIFIED. لا تخلط بين Connector في بيئة Codex وبين API credentials المتاحة للتطبيق.

قدّم ملخصاً تنفيذياً، الموجودات الواجب الحفاظ عليها، المتغيرات الناقصة بأسمائها فقط، التبعيات والمشاكل، معمارية مستهدفة مع قرارات مبررة، وخطة مراحل مع acceptance criteria وtests وrollback، وقائمة قرارات تحتاج موافقة المستخدم.

لا تنفذ أي تعديل. انتظر موافقة المستخدم.
