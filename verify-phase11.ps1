# Phase 11 check: everything that proves the code is ready for production, on YOUR machine.
#   powershell -ExecutionPolicy Bypass -File .\verify-phase11.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase11.ps1 -Url https://campusconnect.your-college.edu
# Runs: lint, type check, ALL tests (backend includes the database integration suites: needs
# internet once to download the MongoDB test binary), frontend build, docker compose validation,
# and (with -Url) health checks of a deployed instance. Prerequisite: npm install in root,
# backend, frontend and gateway-agent.
param([string]$Url = '')

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$failed = @()
function Step($name, [scriptblock]$cmd) {
    Write-Host "`n== $name" -ForegroundColor Cyan
    & $cmd
    if ($LASTEXITCODE -ne 0) { Write-Host "   FAILED: $name" -ForegroundColor Red; $script:failed += $name }
    else { Write-Host "   OK: $name" -ForegroundColor Green }
}

Push-Location $root
try {
    Step 'Lint' { npm run lint }
    Step 'Type check' { npm run typecheck }
    Step 'Backend tests (unit + database integration)' { npm --prefix backend test }
    Step 'Gateway agent tests' { npm --prefix gateway-agent test }
    Step 'Frontend unit + component tests' { npm --prefix frontend test }
    Step 'Frontend production build' { npm --prefix frontend run build }
    if (Get-Command docker -ErrorAction SilentlyContinue) {
        Copy-Item .env.production.example "$env:TEMP\cc.env.production" -Force
        Step 'docker compose config' { docker compose --env-file "$env:TEMP\cc.env.production" config -q }
    } else { Write-Host "`n(docker not installed: compose validation skipped)" -ForegroundColor Yellow }
    if ($Url) {
        Step "Live readiness $Url" {
            try { $r = Invoke-WebRequest -Uri "$Url/api/health/ready" -UseBasicParsing; if ($r.StatusCode -ne 200) { $global:LASTEXITCODE = 1 } else { $global:LASTEXITCODE = 0 } }
            catch { Write-Host $_; $global:LASTEXITCODE = 1 }
        }
        Step "Live health $Url" {
            try { $h = Invoke-RestMethod -Uri "$Url/api/health"; Write-Host ($h.data | ConvertTo-Json -Compress); if ($h.data.status -ne 'ok' -or $h.data.scheduler -ne 'running') { $global:LASTEXITCODE = 1 } else { $global:LASTEXITCODE = 0 } }
            catch { Write-Host $_; $global:LASTEXITCODE = 1 }
        }
    }
} finally { Pop-Location }

if ($failed.Count) { Write-Host "`nPhase 11 verification FAILED: $($failed -join ', ')" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 11 verification passed. Manual items remain: real phone push, physical LED (not connected), backup restore test (docs\PHASE11_TEST_REPORT.md)." -ForegroundColor Green
