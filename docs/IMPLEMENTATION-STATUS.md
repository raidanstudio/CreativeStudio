# CreativeStudio implementation status

## First executable slice

The portal is a Cloudflare Worker with four custom hostnames:

- `portal.raidanstudio.com`: Arabic operator UI.
- `api.raidanstudio.com`: JSON API.
- `mcp.raidanstudio.com/mcp`: stateless MCP JSON-RPC endpoint.
- `a2a.raidanstudio.com/a2a`: A2A task-intake endpoint and agent card.

All four hostnames are protected by Cloudflare Access allow policies. The Worker forwards the signed Access JWT to the Supabase Edge Function, which verifies the signature, issuer, expiry and audience before calling the database API. The Worker has an R2 binding to the existing private `studio` bucket. Uploads through the portal are currently limited to 25 MB per file; larger files are reserved for the resumable local sync bridge.

## Existing data reused

The portal reads the existing `studio` schema. It does not create a parallel project/episode/character database. Existing Safwan series, episode, scenes, shots, characters, locations, documents and assets remain intact.

## New additive database objects

- `studio.tasks`: manual tasks and priority tracking.
- `studio.agents`: agent registry and capability metadata; agents default to `planned` and are not auto-executed.
- `public.creativestudio_api`: SECURITY INVOKER RPC, executable only by `service_role`; it enforces the Writing + Visual Bible + Storyboard production gate.

## Execution boundaries

- No model-generation API is called.
- No render or production batch is started.
- Task creation does not execute agents.
- Local commands are recorded as pending approval; they are not dispatched automatically.
- R2 objects uploaded through the portal remain private and download through an authenticated route.

## Validation

Run `npm test` and `npm run check` from the repository root. Live smoke checks require a valid Cloudflare Access session.
