# Windows local material sync boundary

## Purpose

D:\CreativeStudio is a material-exchange workspace for local creative applications and local agents. It is not the source-code repository, cloud build workspace, backend server, database host, or deployment target.

Cloud development happens in Codex Cloud. The source repository stays in GitHub. Cloud metadata/workflow state is stored in Supabase; binary media is stored in the existing R2 buckets.

## Directory layout

- incoming/ — files and tasks assigned from the cloud to the local workstation.
- references/ — approved character, location, style and production references.
- working/ — working copies opened by DCC applications.
- outgoing/ — local outputs awaiting sync/upload.
- manifests/ — JSON manifests, asset IDs, versions, checksums and provenance.
- conflicts/ — conflict copies; never silently overwrite a newer version.
- cache/ — disposable local cache.
- logs/ — redacted sync logs.

The sync bootstrap script creates these directories only. It does not clone GitHub, create .env files, install applications, or deploy services.

## Data authority

- Supabase is authoritative for asset metadata, version state, assignment, review and approval.
- R2 is authoritative for the binary object associated with each accepted asset version.
- D:\CreativeStudio contains local working copies and transfer queues, not authoritative final assets.
- GitHub contains source code and infrastructure only. Do not sync source repositories into this folder by default.

## Sync protocol

1. Local bridge registers a device after explicit operator approval.
2. Local bridge initiates outbound HTTPS requests to the cloud API; no inbound port or Cloudflare Tunnel is required by default.
3. Cloud issues a task manifest and short-lived signed download/upload URLs.
4. Downloads are resumable and verified by checksum before a file becomes available in working/.
5. Local DCCs and local MCP agents edit or process files in working/.
6. Completed files are placed in outgoing/ with a new asset version and manifest.
7. The cloud validates device, project scope, size, MIME type, checksum, quota and policy before accepting upload.
8. Accepted output is stored as a new R2 object/version; final approval is still a human action.

## Conflict and deletion policy

- Local delete never propagates to cloud.
- Cloud delete never silently removes a local working copy.
- Never overwrite a newer asset version.
- Same asset ID + different checksum creates a conflict copy in conflicts/.
- Use idempotency keys and resumable transfer IDs.
- A sync retry must not create duplicate asset versions.
- Final/published asset replacement requires an explicit approval event.

## Security

- Do not store Supabase service-role keys, R2 secret keys, Cloudflare account tokens, provider API keys, or cloud .env files in this folder.
- Device authentication uses device-scoped authorization and a credential stored in Windows Credential Manager or an equivalent OS secret store.
- File transfer uses short-lived signed URLs, least privilege and project-scoped permissions.
- Logs redact authorization headers, signed query strings and file content.
- No inbound listener is exposed to the public internet by default.
- Device revocation invalidates future sync requests.

## Sync bootstrap

Run scripts/bootstrap-windows.ps1 locally only to create the directory structure. This is separate from Codex Cloud repository setup and does not prepare a local software build environment.
