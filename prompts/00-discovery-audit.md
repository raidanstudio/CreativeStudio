# Prompt 00 — Cloud Discovery Audit (READ ONLY)

نفّذ تدقيقاً سحابياً لمشروع Raidan Studio من داخل Codex Cloud. اقرأ AGENTS.md وCODEX_START.md وdocs/FREE-TIER-DEPLOYMENT.md وdocs/LOCAL-SYNC.md وبقية وثائق المشروع.

**ممنوع:** تعديل الملفات، إنشاء/حذف الموارد، migrations، DNS changes، deployments، تثبيت البرامج، أو استهلاك أي رصيد مدفوع.

افحص:
- GitHub repository/branch/commit/status والملفات والاختبارات.
- Codex Cloud environment وإمكانية البناء والاختبار والأسرار المتاحة (أسماء فقط).
- Cloudflare Free: zones, Access, Workers, Pages, R2 buckets, usage, subscriptions and billing.
- Railway: exact plan (must be Free), projects/services, monthly free credits, usage, sleep behavior, payment method and overage behavior.
- Supabase: existing project, plan, schema, usage, pause status, backup/restore and RLS.
- Zilliz Free and Neo4j AuraDB Free: whether free resources already exist, quota and credentials presence (names only).
- Vercel: plan and current Hobby terms; do not deploy.
- Any existing services or data that must be preserved.
- Current DNS records; do not change email-related DNS records.
- Current environment variable names and presence only; never print secret values.

**Important boundary:** Codex Cloud cannot inspect the user's Windows DCC installation unless a local bridge is already connected and explicitly authorized. Do not ask for D:\CreativeStudio as a repository path. Record local app discovery as a separate workstation task.

For every provider, report recurring price, trial-vs-free status, quota, payment method requirement, overage behavior, and whether $0 can be guaranteed. Use official provider docs and cite links.

Output:
1. Resource inventory with CONNECTED / CONFIGURED / MISSING / BLOCKED / NOT VERIFIED.
2. Free-only hosting allocation.
3. Existing resources to preserve.
4. Missing variables by name only.
5. Security, quota, availability and cold-start risks.
6. A staged implementation plan with expected spend exactly $0.
7. Any blocked components that have no safe free option.

Stop after the report and wait for approval.
