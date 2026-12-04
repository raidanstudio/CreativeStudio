# نموذج البيانات وطبقة Postgres

**الحالة (2026-12-04):** المخطط والـ migrations مكتوبة ومُثبتة على PostgreSQL حقيقي (PGlite) داخل
الاختبارات. **لم تُطبَّق على مشروع Supabase بعد** — التطبيق خطوة يملكها المالك وحده، وفيها سلسلة
اتصال. لا مورد جديد ولا DDL سحابي في هذه المرحلة.

## مصدر الحقيقة

| المخزن | يملك | لا يحمل |
|---|---|---|
| Supabase PostgreSQL | المستأجرون، العضوية، المشاريع، حالة سير العمل، بيانات الأصول الوصفية، الاعتمادات، السجل | وسائط ثنائية، embeddings |
| Cloudflare R2 | البايتات التي يشير إليها `asset_versions.r2_key` | حالة قابلة للاستعلام |
| Zilliz / Neo4j | متجهات ورسم مشتقّان | مصدر حقيقة |

لذلك لا يوجد عمود `bytea` في المخطط، و`db:audit` يفشل إذا ظهر واحد.

## الشكل

```mermaid
erDiagram
  tenants ||--o{ members : "membership"
  tenants ||--o{ projects : "owns"
  projects ||--o{ assets : "has"
  assets ||--o{ asset_versions : "history"
  projects ||--o{ shots : "contains"
  projects ||--o{ approvals : "decisions"
  tenants ||--o{ audit_events : "log"
```

- `tenants` — مساحة عمل. كل صف في المخطط يصل إليها عبر `tenant_id`.
- `members` — من يرى المستأجر ودوره: `owner | producer | writer | artist | reviewer | viewer`.
- `projects` — مشروع إنتاج واحد؛ `stage` من `writing → visual_development → production → review → final`.
- `assets` — بيانات وصفية فقط + `mime_type` + `latest_version`.
- `asset_versions` — تاريخ إصدارات غير قابل للتعديل، كل إصدار يشير إلى مفتاح R2 فريد.
- `shots` — لقطة بكاميرا واحدة، مع `estimated_cost_usd` مقيد بالصفر.
- `approvals` — قرارات مُلحقة فقط؛ اعتماد `writing`/`visuals` يختم المشروع عبر trigger.
- `audit_events` — سجل إلحاقي فقط.
- `schema_migrations` — دفتر المشغّل (الإصدار + checksum + وقت التطبيق).

## ما تفرضه قاعدة البيانات نفسها

| القاعدة | كيف فُرضت | الاختبار |
|---|---|---|
| لا Production دون اعتمادَي الكتابة والصور | `projects_stage_requires_approvals` CHECK على `stage` | يفشل التحديث المباشر؛ ينجح بعد صفَّي اعتماد |
| الاعتماد يختم المشروع | trigger `approvals_apply` → `apply_approval()` | `writing_approved_at` يُملأ من الصف |
| الرفض ليس اعتماداً | الدالة تتجاهل `decision = 'rejected'` | الاختبار يثبت بقاء الطابع فارغاً |
| التاريخ لا يُعدَّل ولا يُحذف | trigger `reject_row_mutation()` على `asset_versions`, `approvals`, `audit_events` | UPDATE/DELETE يفشلان حتى بصلاحية المالك |
| لا استبدال صامت لإصدار | `unique (r2_key)` و`unique (asset_id, version)` | مفتاح أو رقم مكرر يفشل |
| التكلفة صفر في البيانات | `shots.estimated_cost_usd` = 0 | إدخال 1.50 يفشل |
| لا عبور بين المستأجرين حتى مع service role | مفاتيح أجنبية مركّبة `(tenant_id, parent_id)` | إدخال أصل لمشروع مستأجر آخر يفشل |
| `authenticated` لا يملك UPDATE على الإصدارات | لا يُمنَح الامتياز أصلاً | رفض على مستوى الصلاحية قبل RLS |
| `anon` لا يصل إلى شيء | `revoke all ... from anon` | `select` يفشل بـ permission denied |

`latest_version` يُحدَّث من trigger على إدخال إصدار، و`updated_at`/`revision` من triggers على
التحديث، فلا تعتمد على العميل في صحتها.

## الهوية وRLS

- `public.current_user_id()` يقرأ `sub` من JWT claims التي تضعها Supabase في
  `request.jwt.claim.sub` أو `request.jwt.claims`. لا يُقرأ من هيدر يستطيع المتصل كتابته.
- `is_tenant_member(uuid)` و`is_tenant_owner(uuid)` و`can_write_tenant(uuid)` كلها
  `SECURITY DEFINER` مع `set search_path = public, pg_temp`: سياسة على `members` تسأل عن
  `members` كانت ستستدعي نفسها بلا نهاية، والدالة تحسم السؤال مرة واحدة.
- RLS مفعّل على كل جدول. لا توجد سياسة على `schema_migrations` عمداً: لا أحد غير مالك قاعدة
  البيانات يقرؤها.
- `viewer` يقرأ ولا يكتب؛ إنشاء `tenants` وصفوف العضوية الأولى يبقى لـ service role، لأن منح
  المستخدم حق إنشاء عضويته يعني منحه مساحة عمل بلا موافقة.

## التشغيل (خطوات المالك)

```bash
# 1. سلسلة الاتصال في متغير البيئة فقط — لا في ملف داخل D:\CreativeStudio
#    أضف ?sslmode=require لعنوان Supabase
export DATABASE_URL='postgresql://...'

npm run db:migrate -- --dry-run   # اقرأ القائمة أولاً
npm run db:migrate                # كل ملف داخل معاملة واحدة، ويُسجَّل checksum
npm run db:audit                  # يجب أن ينجح قبل أن يشير API إلى القاعدة
```

`--json` متاح لكلا الأمرين. لا يطبع أي منهما سلسلة الاتصال، ولا يطبع `db:audit` قيمة سرية.
رموز الخروج: `0` نجاح، `1` فشل/فحص فاشل، `3` انحراف تاريخ migrations.

### أول مستأجر

RLS تمنع `authenticated` من إنشاء مستأجر أو عضوية لنفسه، فتُنفَّذ الخطوة مرة واحدة بـ service
role (أو من SQL editor بصلاحية المالك):

```sql
insert into public.tenants (slug, name)
values ('raidan-studio', 'Raidan Studio')
returning id;

insert into public.members (tenant_id, user_id, role)
values ('<tenant-id>', '<auth.users.id>', 'owner');
```

`<auth.users.id>` هو معرّف المستخدم في Supabase Auth، وليس بريده.

## لماذا PGlite

قبول المرحلة يقول «migrations، RLS، tests». الـ migration الذي لم يُنفَّذ ليس دليلاً، وتنفيذه
على Supabase الآن DDL بلا موافقة. PGlite هو PostgreSQL نفسه مُصرَّفاً إلى WASM: ينفّذ الملفات
ذاتها، بما فيها `security definer` و`set role` وRLS. هو dev dependency ولا يُشحن إلى الإنتاج.

فرق واحد يجب تذكّره: PGlite يعلن PostgreSQL 19، وSupabase عند 17.12. لذلك بقي SQL داخل
تقاطع الإصدارين (لا صياغة تخص 18/19).

## التراجع

كل الـ migrations إضافية وتُنفَّذ داخل معاملة. لا يوجد rollback تلقائي:

- على مشروع فارغ تماماً: `drop schema public cascade; create schema public;` ثم إعادة التطبيق.
- بعد وجود صفوف: التراجع هو migration جديد إلى الأمام، لا تعديل ملف مطبَّق. المشغّل يرفض
  checksum متغيّراً (exit 3) بدل أن يعيد التطبيق بصمت.

## الحدود المجانية

Supabase Free الحالي: 500 MB قاعدة، 1 GB تخزين ملفات، 5 GB egress، 50,000 MAU، ويتوقف
المشروع بعد أسبوع خمول. لذلك: بيانات وصفية فقط في Postgres، والوسائط في R2، ولا pgvector.
مراقبة الحصة تبقى على الخطوة 8 في `docs/HOSTING.md`؛ هذه المرحلة لا تُنشئ مورداً ولا تغيّر خطة.

## ما لم يُفعل

- لا اتصال بـ Supabase، ولا DDL عليه، ولا `DATABASE_URL` مخزّن في المستودع.
- لا ربط لـ API بقاعدة البيانات — ينتظر Phase 4.
- لا pgvector، ولا Zilliz، ولا Neo4j، ولا Redis.
