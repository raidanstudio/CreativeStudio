# Raidan Studio — CreativeStudio

CreativeStudio is the private cloud control plane for Raidan Studio's creative production pipeline. Engineering runs in Codex Cloud; GitHub is the source of truth; Cloudflare Workers hosts the private portal/API/MCP/A2A edge; Supabase stores operational data; R2 stores private media. Windows `D:\\CreativeStudio` remains a material exchange and sync workspace only.

## First executable slice

- Portal: https://portal.raidanstudio.com
- API: https://api.raidanstudio.com
- MCP: https://mcp.raidanstudio.com/mcp
- A2A: https://a2a.raidanstudio.com/a2a

The portal reuses the existing `studio` schema and existing Safwan data. It adds a manual task board and agent registry. The Writing → Visual Bible → Storyboard approvals are enforced in the database API before Production can start.

## Development

- Read `AGENTS.md` and `CODEX_START.md`.
- Run `npm test` and `npm run check`.
- Worker source/config: `apps/portal-worker/`.
- Supabase API: `supabase/functions/studio-api/`.
- SQL migrations: `supabase/migrations/`.

## Free-only policy

No paid plans, add-ons, API overages, trial-credit dependencies or paid generation APIs. Existing resources are reused; no existing Cloudflare/Railway projects or R2 buckets are deleted or replaced.
