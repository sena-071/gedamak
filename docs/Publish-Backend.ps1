# Run from a normal PowerShell terminal signed in to GitHub with repository write access.
$ErrorActionPreference = 'Stop'
$sourceDir = Split-Path -Parent $PSScriptRoot
$repoUrl = 'https://github.com/sena-071/gedamak.git'
$checkout = Join-Path $env:TEMP ('gedamak-publish-' + [guid]::NewGuid())
$files = @(
 '.gitignore', '.env.example', 'API_CONTRACT.md',
 'docs/api-types.ts', 'docs/BACKEND_SETUP.md', 'docs/DEMO_GUIDE.md', 'docs/PROVENANCE.md', 'docs/Publish-Backend.ps1',
 'supabase/config.toml', 'supabase/seed.sql',
 'supabase/migrations/20261210000100_schema.sql',
 'supabase/migrations/20261210000200_queue_engine.sql',
 'supabase/migrations/20261210000300_notifications.sql',
 'supabase/tests/database.cjs', 'supabase/tests/demo-accounts.mjs', 'supabase/tests/demo-roles.sql', 'supabase/tests/live.cjs'
)
function Invoke-Git {
 & git @args
 if ($LASTEXITCODE -ne 0) {throw "Git failed. Inspect the output above. Checkout: $checkout"}
}
foreach ($file in $files) {
 $src = Join-Path $sourceDir $file
 if (!(Test-Path -LiteralPath $src -PathType Leaf)) {throw "Missing $file"}
 if (Select-String -LiteralPath $src -Quiet -Pattern '-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{24,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}') {throw "Check potential credential in $file"}
}
Invoke-Git clone --no-tags $repoUrl $checkout
& git -C $checkout show-ref --verify --quiet refs/remotes/origin/codex-backend
if ($LASTEXITCODE -eq 0) {
 Invoke-Git -C $checkout switch codex-backend
} elseif ($LASTEXITCODE -eq 1) {
 Invoke-Git -C $checkout switch --no-track -c codex-backend origin/main
} else {throw 'Could not inspect the remote branch'}
foreach ($file in $files) {
 $src = Join-Path $sourceDir $file
 $dst = Join-Path $checkout $file
 if (Test-Path -LiteralPath $dst) {
  if ((Get-FileHash -LiteralPath $src).Hash -eq (Get-FileHash -LiteralPath $dst).Hash) {continue}
  if ($file -eq '.gitignore') {
   $existing = [IO.File]::ReadAllText($dst)
   $rules = [IO.File]::ReadAllText($src)
   if (!$existing.Contains($rules)) {[IO.File]::AppendAllText($dst,([Environment]::NewLine + $rules))}
   continue
  }
  throw "Existing backend path differs: $file. Review in $checkout before publishing."
 }
 [IO.Directory]::CreateDirectory((Split-Path -Parent $dst)) | Out-Null
 Copy-Item -LiteralPath $src -Destination $dst
}
Invoke-Git -C $checkout add -- $files
Invoke-Git -C $checkout diff --cached --check
Invoke-Git -C $checkout diff --cached --stat
& git -C $checkout diff --cached --quiet
if ($LASTEXITCODE -eq 1) {
 Invoke-Git -C $checkout commit -m 'Publish competition queue backend, migrations, tests and API contract'
} elseif ($LASTEXITCODE -ne 0) {throw 'Could not inspect staged files'}
Invoke-Git -C $checkout push -u origin codex-backend
$localCommit = Invoke-Git -C $checkout rev-parse HEAD
$remoteLine = Invoke-Git -C $checkout ls-remote --exit-code --heads origin refs/heads/codex-backend
if (($remoteLine -split '\s+')[0] -ne $localCommit) {throw 'Remote commit differs from local HEAD'}
Write-Host "Verified origin/codex-backend at $localCommit. Connected checkout: $checkout"
