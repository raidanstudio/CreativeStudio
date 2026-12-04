# Security and access policy

## Identity and authorization

- Private operator surfaces use Cloudflare Access.
- Backend service-to-service calls use scoped tokens or signed requests.
- The API verifies compact JWTs itself (`@raidan/auth`): fixed algorithm allowlist (`HS256`/`RS256`/`ES256`), exact issuer match, audience match, mandatory `exp` with 60-second skew, mandatory `sub`, and a `jti` replay guard. A claim is never read before the signature verifies.
- Scopes are checked per request and per MCP tool call; `*` and `prefix:*` are the only wildcards. A write tool needs `mcp:read` and `mcp:write`.
- Every tool call records actor, scope, project context, correlation ID, and audit event. The `authorization` header is never recorded.
- Default-deny for destructive actions, deployments, billing changes, credential rotation, and production runs.
- MCP tools are read-only by default; write tools require explicit scope.
- The rate limiter is per isolate, not global, until a reviewed Cloudflare binding is approved. It is a partial control and is documented as such in `docs/API.md`.
- Without `AUTH_SECRET` or a valid `AUTH_JWKS`, protected routes answer `503 AUTH_NOT_CONFIGURED` instead of serving unauthenticated.

## Secrets

- Never commit secrets, even to private repositories.
- Never put secrets in Notion, Linear, prompts, logs, or screenshots.
- Use per-service credentials, not one global admin token.
- Browser/client receives publishable keys only; privileged database/service keys stay server-side.
- Redact authorization headers, query strings, and connection strings from logs.
- Do not return secret values in diagnostic responses.

## Cloudflare

- Keep Access on control plane, docs, MCP, A2A, and admin routes.
- Use public R2 custom domains only for approved public assets.
- Keep `studio` and backup buckets private.
- Keep mail DNS records unchanged.
- Use least-privilege API tokens.

## Database

- Supabase RLS on tenant/project-scoped tables.
- Validate tenant/project scope at API and database layers.
- Zilliz/Neo4j tokens remain server-side.
- No direct browser access to private vector or graph endpoints.
- Encrypt backups and test restore.

## Production safeguards

- Writing approval before Visual Development/Production.
- Visual Development approval before Production.
- Production trigger is manual only.
- Paid generation, publishing, deletion, migration, and plan upgrade require explicit approval.
- Every accepted asset stores provider/model/version, prompt/reference lineage, task ID, and approval state.
