# سجل التكاملات ومزودي الإنتاج

## معيار الإضافة

لا يُضاف plugin أو خدمة إلا إذا حقق capability محددة أو رفع جودة/سرعة/اتساقاً قابلاً للقياس، وله adapter واختبارات، وتُعرف مصادقته وتكلفته وحدوده، ويمكن تعطيله أو استبداله.

## الإدارة والهندسة

| الخدمة | الدور | القرار |
|---|---|---|
| GitHub | source code، docs، CI، PRs | أساسي |
| Linear | Roadmap، Projects، Issues، dependencies، cycles | أساسي |
| Notion | SOPs، دليل الوكلاء، المعرفة البشرية | أساسي للمعرفة، لا للكود |
| Cloudflare | DNS، Access، Workers، R2 | أساسي |
| Railway | API/runtime والحاويات | أساسي للخلفية |
| Supabase | Postgres/Auth/RLS | أساسي |
| Vercel | Sandboxes/Drives وواجهة عند ملاءمة الخطة | مساند |

### Notion

استخدمه لأدلة الوكلاء وإجراءات التشغيل والسياسات والدروس والقرارات. اربط ملفات GitHub وLinear بدلاً من نسخها. لا تضع أسراراً أو transcripts حساسة أو ملفات repository.

### Linear

استخدم Projects/Issues/Milestones/Dependencies لمتابعة التنفيذ، واربطها بفروع GitHub وPRs. لا تدع الوكلاء يغيرون الأولويات أو يغلقون milestones دون صلاحية.

## قواعد البيانات والخدمات

| الخدمة | الاستخدام | القرار |
|---|---|---|
| Zilliz | vector retrieval | أساسي |
| Neo4j Aura | graph relationships | أساسي |
| Neon | preview/staging Postgres | اختياري؛ لا يستبدل Supabase |
| Upstash Redis | cache/queue/rate limit | عند الحاجة فقط |
| MongoDB Atlas Free | document DB 512 MB | غير مطلوب حالياً |
| Mem0 | ذاكرة جاهزة للوكيل | تجربة محدودة فقط؛ لا يصبح مصدر الحقيقة |

## Vercel marketplace integrations

التكاملات المثبتة لا تعني وجود موارد مهيأة. لم تظهر مشاريع Vercel أو قواعد/Stores مرفقة وقت الفحص.

- Neon: مناسب لبيئات preview/branching؛ لا تستبدل قاعدة Supabase.
- Upstash: Redis/QStash؛ Redis فقط عند إثبات الحاجة. لا تستخدم Upstash Vector مع Zilliz.
- MongoDB Atlas: 512 MB Free؛ لا تضف قاعدة ثانية دون سبب.
- Mem0: طبقة ذاكرة جاهزة؛ لا تكرر مسؤوليات Postgres/Zilliz/Neo4j.
- Browserbase: متصفح آلي لاختبارات smoke محدودة؛ لا تستخدمه كـ runtime.
- Fal: inference مدفوع؛ استخدم عند وجود رصيد وموافقة.
- DeepInfra: الرصيد الظاهر صفر؛ لا تستخدم قبل الشحن/الموافقة.
- AWS: تكامل جاهز، لكن لا موارد ظاهرة؛ لا تنشئ موارد لمجرد توفره.
- GitHub Issues: لا تستخدمه بالتوازي مع Linear لنفس المهام.

## Vercel Drives وBlob

Vercel Drives متاحة على Hobby/Pro/Enterprise؛ الأسعار المنشورة تعرض 15 GB lifetime included و30 GB/month included reads/writes. لا يوجد Drive قائم حالياً لأن الحساب لا يحتوي مشاريع. يمكن استخدام Drive لاحقاً كمساحة عمل دائمة لـ Vercel Sandbox أو cache للوكلاء، وليس كمخزن الأصول الوحيد. R2 يبقى المصدر الأساسي للوسائط؛ Vercel Blob مناسب لملفات تطبيق صغيرة عند الحاجة.

## الإنتاج الإبداعي

| الخدمة | المهمة |
|---|---|
| Adobe | تحرير/تركيب وتجهيز الأصول وملفات ما بعد الإنتاج |
| Figma | UX/UI وdesign systems |
| ElevenLabs | أصوات الشخصيات والدبلجة |
| Kling | توليد وتحريك لقطات الفيديو |
| Runway | توليد/تعديل فيديو عند تفوقه في shot معين |
| OpenArt | صور ومراجع بصرية |
| Hyper3D Rodin | أصول 3D وprops وpreviz عند الحاجة |
| Mixos | أداة تفاعلية للنمذجة/التحريك/المشاهد 3D؛ ليست orchestrator أو خدمة خلفية |
| Blender | layout/rigging/assembly محلي عبر MCP |
| DaVinci Resolve | editing/color/audio finishing |
| Moho/OpenToonz | 2D animation عند اعتماد pipeline |
| FL Studio | music/audio design |

لا تشغّل عدة مزودات لنفس المهمة إلا لاختبار A/B محدد. قارن consistency، style adherence، motion quality، identity preservation، latency، cost per accepted shot، licensing، failure rate.

## البحث والاختبارات

- Exa/Parallel/Firecrawl: بحث خارجي واستخراج صفحات مع مصادر.
- Browserbase: smoke tests محدودة.
- Google Drive: مصدر مستندات عند وجودها؛ لا تنسخ كل شيء إلى Notion.
- Calendar/Gmail/Outlook: جدولة وإشعارات عند وجود حاجة فعلية.

## نوع الاتصال

- ChatGPT connector/plugin: وصول عبر إجراءات الموصل، وليس runtime API credential.
- Direct API adapter: يحتاج OAuth/API credential في Secret Manager.
- MCP tool: يحدد identity/scope/audit قبل إتاحته للوكلاء.
- Interactive DCC connector: يتطلب تطبيقاً مفتوحاً وجلسة متصلة، مثل Mixos.

كل adapter يسجل capabilities، schemas، auth، pricing، rate limits، region، data retention، retry، timeout، quality metrics، health check، وmanual approval.
