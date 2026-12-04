# Prompt 02 — Data Foundation

صمم ونفذ طبقة البيانات بعد اعتماد التدقيق وتوفر بيانات الاتصال.

1. افحص Supabase الحالي ومخططاته وسياساته ونسخه الاحتياطية قبل DDL.
2. صمم migrations versioned لجداول projects, users/memberships, workflow_phases, assets, asset_versions, approvals, provider_runs, audit_events.
3. أضف tenant/project isolation وRLS واختبارات صلاحيات سلبية وإيجابية.
4. صمم Zilliz collections للبحث في النصوص والمشاهد والأصول، مع source IDs وversion/model metadata.
5. صمم Neo4j graph schema للعلاقات Character-Scene-Shot-Asset وcontinuity/provenance.
6. حدد idempotent indexing/outbox strategy بين Postgres وZilliz وNeo4j.
7. خطط نسخ R2 الاحتياطية والاستعادة واختبر restore غير مدمر.

لا تنشئ قواعد جديدة أو تغيّر خطة أو تحذف بيانات. قدم التكلفة والrollback قبل أي تعديل. لا تسجل tokens أو كلمات مرور.
