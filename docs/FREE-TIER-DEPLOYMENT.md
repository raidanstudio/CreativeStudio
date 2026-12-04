# Free-tier deployment policy — Raidan Studio

**Budget ceiling: USD 0 incremental spend.** This policy is stricter than simply choosing a provider with a free plan. A resource is allowed only if it can operate within a recurring free allowance and cannot silently cross into a paid tier.

## Approved hosting split

| Provider | Approved role | Current free allowance / constraint | Decision |
|---|---|---|---|
| Codex Cloud | Cloud development, code changes, tests, PR preparation | Development environment, not permanent hosting | Approved for engineering |
| GitHub | Private source repository, docs, IaC | Use included free features/quotas only | Approved |
| Cloudflare Free | DNS, Access, static UI, lightweight Workers | Workers Free: 100,000 requests/day, 10 ms CPU per invocation, 128 MB memory. | Primary edge/UI |
| Cloudflare R2 existing buckets | Asset binaries and sync payloads | 10 GB-month storage, 1M Class A, 10M Class B operations/month; egress free. Usage above free allowance is billed. | Approved only inside quota |
| Railway Free | Small API/agent service when request-driven | $0 plan with $5 monthly usage credits; no credit card required; 1 project, up to 3 services; services sleep when idle. The last account inventory listed 3 existing projects, so re-audit and select one only; never delete/merge projects to fit the plan without approval. | Approved conditionally; stop before credits/limits |
| Supabase Free existing project | PostgreSQL, Auth/RLS, workflow and asset metadata | 500 MB DB, 1 GB file storage, 5 GB egress, 50,000 MAU; free projects pause after one week inactivity. | Reuse existing project; no upgrade |
| Zilliz Free | Vector search | One Free cluster per organization without payment method; 5 GB and 2.5M vCUs/month. | Optional; only if free cluster exists/available |
| Neo4j AuraDB Free | Character/scene/shot graph | 1 GB storage, 200,000 nodes, 400,000 relationships. | Optional; only if free instance exists/available |
| Vercel Hobby | No Raidan Studio commercial hosting | Hobby is restricted to personal or non-commercial use; current Hobby terms also permit use of submitted content for AI/model training and sharing for product improvement. | Excluded from product hosting |

## Explicitly prohibited in the current phase

- Railway Hobby or Pro, paid usage beyond Free credits, always-on services requiring a paid plan.
- Vercel Pro or commercial production use on Hobby.
- Cloudflare Workers Paid, Stream, Images, Load Balancing, Argo, paid add-ons, or any subscription activation.
- R2 storage/operations beyond free quota.
- Supabase Pro, extra projects, paid add-ons, or quota overages.
- Zilliz Serverless/Dedicated, Neo4j paid tiers.
- Upstash paid products, paid Redis, new database services, managed queues.
- Paid AI model APIs, image/video/audio generation APIs, paid browser automation, paid marketplace add-ons.
- Trial credits or temporary promotions treated as recurring free hosting.

## Deployment placement

1. Static private control center: Cloudflare Pages/Workers Free with Cloudflare Access.
2. Lightweight edge endpoints and auth routing: Cloudflare Workers Free.
3. API and short-lived agent requests: Railway Free only if the workload fits its resource cap and $5 monthly allowance. Services may sleep and cold-start.
4. Operational data: existing Supabase Free project.
5. Media and binary assets: existing R2 buckets, with usage monitoring.
6. Vector and graph stores: Zilliz Free and Neo4j AuraDB Free only if their free instances are available and needed.
7. Vercel: no production deployment for this company workload under Hobby.
8. Codex Cloud: build/test/engineering only; it is not a runtime host.

## Mandatory pre-deploy gate

Before creating or deploying anything, Codex must produce:
- Provider and exact plan name.
- Proof the plan is recurring $0, not a trial.
- Whether a payment method is required.
- Hard quota and what happens when it is reached.
- Whether overage can be billed automatically.
- Estimated usage for this workload.
- How the feature is stopped before reaching 70–85% of the quota.

If the platform cannot prevent billing beyond the allowance, do not activate that feature. Reuse existing resources or leave the component unhosted until a free-safe option is found.

## Sources — official provider documentation

- Railway pricing: https://railway.com/pricing
- Railway pricing FAQ: https://docs.railway.com/pricing/faqs
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare R2 pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Supabase pricing: https://supabase.com/pricing
- Zilliz limits: https://docs.zilliz.com/docs/limits
- Neo4j Aura quotas: https://neo4j.com/docs/aura/quotas-and-limits/
- Vercel Terms of Service: https://vercel.com/legal/terms

Free allowances and terms can change. Recheck official sources before every new deployment.
