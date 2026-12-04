$ErrorActionPreference = "Stop"

# This script creates ONLY the local material-sync workspace.
# It does not clone/build the cloud application, create .env, install software,
# configure hosting, or start a local backend.

$DefaultRoot = "D:\CreativeStudio"
$SyncRoot = if ($env:LOCAL_SYNC_ROOT) { $env:LOCAL_SYNC_ROOT } else { $DefaultRoot }

if (-not [System.IO.Path]::IsPathRooted($SyncRoot)) {
    throw "LOCAL_SYNC_ROOT must be an absolute path."
}

$folders = @(
    "incoming",
    "references",
    "working",
    "outgoing",
    "manifests",
    "conflicts",
    "cache",
    "logs"
)

if (-not (Test-Path -LiteralPath $SyncRoot)) {
    New-Item -ItemType Directory -Path $SyncRoot -Force | Out-Null
}

foreach ($folder in $folders) {
    $path = Join-Path $SyncRoot $folder
    if (-not (Test-Path -LiteralPath $path)) {
        New-Item -ItemType Directory -Path $path -Force | Out-Null
    }
}

$syncIgnore = Join-Path $SyncRoot ".syncignore"
if (-not (Test-Path -LiteralPath $syncIgnore)) {
    @(
        ".env"
        ".env.*"
        "*.pem"
        "*.key"
        "credentials/"
        "secrets/"
        "cache/"
        "logs/"
        "conflicts/"
        "*.tmp"
        "*.partial"
    ) | Set-Content -LiteralPath $syncIgnore -Encoding UTF8
}

Write-Host ""
Write-Host "Local material-sync workspace is ready:"
Write-Host $SyncRoot
Write-Host ""
Write-Host "Created/verified folders: $($folders -join ', ')"
Write-Host "No repository was cloned."
Write-Host "No .env or cloud secret was created."
Write-Host "No software was installed or updated."
Write-Host "No local server, inbound port, or tunnel was started."
Write-Host "Next: register this workstation through the approved cloud sync flow."
