$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$EnvExample = Join-Path $RepoRoot ".env.example"
$EnvFile = Join-Path $RepoRoot ".env"

if (-not (Test-Path $EnvExample)) {
    throw ".env.example was not found at repository root."
}

if (-not (Test-Path $EnvFile)) {
    Copy-Item -LiteralPath $EnvExample -Destination $EnvFile
    Write-Host "Created local .env from .env.example."
} else {
    Write-Host "Existing .env preserved; no overwrite performed."
}

$folders = @("projects","assets","references","incoming","exports","cache","logs","backups")
foreach ($folder in $folders) {
    $path = Join-Path $RepoRoot $folder
    if (-not (Test-Path $path)) {
        New-Item -ItemType Directory -Path $path | Out-Null
    }
}

$tools = @("git","node","npm","pnpm","python","ffmpeg","docker","blender")
foreach ($tool in $tools) {
    $cmd = Get-Command $tool -ErrorAction SilentlyContinue
    if ($cmd) {
        Write-Host ("FOUND   " + $tool + " -> " + $cmd.Source)
    } else {
        Write-Host ("MISSING " + $tool)
    }
}

Write-Host ""
Write-Host "Bootstrap completed without installing software or changing system settings."
Write-Host "Next: node scripts/validate-env.mjs --profile local"
Write-Host "Secrets were not printed or generated."
