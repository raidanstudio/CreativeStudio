# Raidan Studio — CreativeStudio

مستودع البنية الهندسية والوثائق التشغيلية لمنصة Raidan Studio لإدارة إنتاج الأنيميشن والفيديو والوكلاء والخدمات السحابية.

> **الحالة:** Architecture Baseline — 2026-12-04  
> **المبدأ:** Cloud-first AI generation، local DCC editing، manual production approval.

## ابدأ من هنا

1. اقرأ [تعليمات Codex](AGENTS.md) قبل تعديل أي شيء.
2. اقرأ [المعمارية](docs/ARCHITECTURE.md).
3. راجع [جرد الموارد](docs/RESOURCE-INVENTORY.md) قبل إنشاء أو حذف موارد.
4. راجع [النطاقات الفرعية](docs/SUBDOMAINS.md) قبل تعديل DNS.
5. استخدم [خطة التنفيذ](docs/EXECUTION-PLAN.md) وتابع المهام في Linear.
6. جهّز الأسرار محلياً من [.env.example](.env.example) ودليل [Environment](docs/ENVIRONMENT.md).

## قرارات أساسية

- Supabase PostgreSQL للبيانات التشغيلية.
- Zilliz للبحث المتجهي؛ Neo4j للعلاقات البيانية.
- Cloudflare R2 للوسائط والنسخ الاحتياطية.
- Cloudflare لـ DNS وAccess وWorkers والـ edge.
- Railway للخدمات الخلفية والحاويات.
- Linear لإدارة التنفيذ؛ GitHub للكود؛ Notion للمعرفة والإجراءات.
- لا تشغيل إنتاج تلقائي. اعتماد الكتابة والتطوير البصري شرط قبل Production.
- لا نماذج AI محلية؛ التوليد عبر مزودات سحابية، وDCC المحلي للتحرير والتجميع.

## التحقق

```bash
node scripts/validate-env.mjs --profile local
```

هذا المستودع لا يحتوي على أسرار فعلية. انسخ ملف المثال إلى `.env` محلياً، ثم أدخل القيم من لوحات المزودين أو Secret Manager.

## روابط العمل

- [GitHub](https://github.com/raidanstudio/CreativeStudio)
- [Linear](https://linear.app)
- [Notion](https://www.notion.so)
- [Cloudflare](https://dash.cloudflare.com)
- [Vercel](https://vercel.com/dashboard)
- [Supabase](https://supabase.com/dashboard)
- [Zilliz](https://cloud.zilliz.com)
- [Neo4j](https://console.neo4j.io)
- [Railway](https://railway.app)
