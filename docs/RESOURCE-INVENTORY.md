# جرد الموارد المتصلة

**آخر فحص:** 2026-12-04. هذا جرد قراءة فقط؛ لا يعني أن كل حساب يحتوي موارد تشغيلية.

## GitHub

- Repository: `raidanstudio/CreativeStudio`, private.
- Branch: `main`.
- كان يحتوي README أولياً فقط قبل هذا التحديث.

## Cloudflare

- Zone `raidanstudio.com`: active، Free Website.
- Worker `site`: يخدم apex وwww.
- Pages project `raidan-studio-site.pages.dev`: موجود، لكن latest deployment فارغ.
- KV namespace: `RaidanStudio`.
- D1 databases: لا توجد.
- R2 buckets: خمسة.
- DNS email records موجودة؛ لا تعدّل MX/DKIM/SPF/DMARC.
- `voice`: CNAME إلى Vercel DNS.
- `production`: R2 custom domain على `raidanstudio-production`.
- `api`: Railway verification TXT فقط، دون CNAME خدمة.

### R2 inventory

| Bucket | Objects | الحجم | المحتوى |
|---|---:|---:|---|
| `studio` | 129 | 19.08 MB | revisions لـ SERIES-001؛ 107 Markdown، 16 JSON، 1 CSV، 5 PNG؛ private |
| `animation-studio-backups` | 11 | 58.84 MB | 7 binary chunks و4 JSON snapshots؛ private |
| `raidanstudio-production` | 5 | 18.41 MB | 5 PNG style references؛ public عبر production domain |
| `raidanstudio-dev-assets` | 0 | 0 | فارغ |
| `raidanstudio` | 0 | 0 | فارغ |

الإجمالي: 145 object، نحو 96.33 MB. R2 Free allowance المنشور: 10 GB-month standard storage، 1M Class A، 10M Class B، دون egress charges. راجع billing عند التوسع.

لا تربط `studio` أو backups بدومين عام. لا تحذف أي bucket أو object أو lifecycle rule.

## Vercel

- Team plan: Hobby.
- Projects: لا توجد.
- Domains: لا توجد.
- Deployments: لا توجد.
- لا توجد Drives قابلة للاستكشاف لأن Drives مرتبطة بمشروع ولا يوجد project.
- لم تظهر Storage Store IDs في جرد الحساب.
- Marketplace integrations مثبتة تشمل Neon وUpstash وMongoDB Atlas وMem0 وBrowserbase وFal وDeepInfra وAWS وGitHub Issues.
- التكامل المثبت لا يثبت وجود database/store provisioned.

### قرار Vercel

Vercel Drives يمكن أن توفر 15 GB lifetime included و30 GB/month reads/writes وفق صفحة الأسعار؛ لا Drive قائم حالياً. يمكن استخدامها لاحقاً كمساحة sandbox/cache. R2 أفضل للأصول الدائمة في هذا الحساب لوجود 5 buckets وحد مجاني أكبر وegress مجاني.

## Railway

المشاريع التي ظهرت في الفحص السابق: `router`, `Blender`, `RaidanStudio-API-Gateway`. لا توجد services مرتبطة بها وقت الفحص السابق. أعد الفحص قبل إنشاء خدمة؛ لا تفترض وجود OmniRoute أو Redis.

## Supabase

- Organization `RaidanStudio`, Free plan.
- Project `RaidanStudio`, ref `ljzpdhwmpvuipjiupckj`.
- Status `ACTIVE_HEALTHY`, Singapore `ap-southeast-1`, PostgreSQL 17.12.
- DB host `db.ljzpdhwmpvuipjiupckj.supabase.co`.
- `public` كان خالياً عند الفحص الأولي؛ extension `vector` متاح لكنه غير مثبت.
- لا تستبدل المشروع دون migration وrestore plan.

## Zilliz وNeo4j

أكد المستخدم توفر الحسابين. لم تعرض الموصلات الحالية cluster IDs أو credentials؛ خذ endpoint/token من الكونسول وضعها في secret manager.

## Linear وNotion

- Linear team `RAI` / `RaidanStudio` موجود.
- لم تكن هناك مشاريع Linear عند الفحص الأولي.
- Notion متصل؛ قاعدة Notes وصفحة Agent Operating Guide موجودتان.

## Preservation rule

هذا الجرد ليس إذناً بالحذف. أبقِ R2 objects وDNS email records وWorker `site` وPages project وKV وSupabase project وتكاملات Vercel كما هي إلا بموافقة صريحة بعد بيان الأثر.
