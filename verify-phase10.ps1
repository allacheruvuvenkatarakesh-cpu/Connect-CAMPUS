# Phase 10 check: mobile app API, roles, preferences and device validation against the RUNNING backend.
# Also re-runs the automated suites (backend, gateway agent, frontend) with -RunUnitTests.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run seed`, `npm run seed:demo-users`;
# backend running (`npm run dev`); in gateway-agent/: `npm install` (for -RunUnitTests).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase10.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase10.ps1 -RunUnitTests
# Changes only reversible per-user state (a saved flag and one preference, both restored).
# Never registers a real device and never sends a push notification.

param(
    [string]$Api = 'http://localhost:5000/api',
    [switch]$RunUnitTests
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$agent = Join-Path $root 'gateway-agent'

function Read-Secret($prompt) {
    $s = Read-Host -Prompt $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

Write-Host "`nPhase 10 verification (mobile app and push notifications)" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\express'))) {
    Write-Host "backend\node_modules is missing. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suites" -ForegroundColor Cyan
    foreach ($dir in @($backend, $agent, (Join-Path $root 'frontend'))) {
        if (-not (Test-Path (Join-Path $dir 'node_modules'))) {
            Write-Host "  $dir\node_modules missing. Run npm install there." -ForegroundColor Red
            $unitExit = 1
            continue
        }
        Write-Host "  npm test in $dir"
        Push-Location $dir
        try { npm test; if ($LASTEXITCODE -ne 0) { $unitExit = $LASTEXITCODE } } finally { Pop-Location }
    }
    if ($unitExit -ne 0) { Write-Host "  npm test reported failures (exit $unitExit)" -ForegroundColor Red }
    else { Write-Host "  npm test passed (backend, gateway agent, frontend)" -ForegroundColor Green }
}

Write-Host "`nB. Live checks against $Api" -ForegroundColor Cyan
try {
    $h = Invoke-RestMethod -Uri "$Api/health" -UseBasicParsing
    if ($h.data.database -ne 'connected') { throw 'database not connected' }
} catch {
    Write-Host "  Backend/DB not ready at $Api ($_). Start MongoDB and 'npm run dev' in backend." -ForegroundColor Red
    exit 1
}

$demoPw = Read-Secret 'SEED_DEMO_PASSWORD'
# The secret goes to the child process environment only, never to disk or the command line.
$env:VERIFY_API = $Api
$env:SEED_DEMO_PASSWORD = $demoPw
Push-Location $backend
try {
    node scripts/verify-phase10-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual checks on an Android phone (docs\PHASE10.md section 6)" -ForegroundColor Cyan
Write-Host "  1. Generate push keys once:  cd backend; npm run push:keys   (paste into backend\.env, restart)"
Write-Host "  2. Serve the app over HTTPS (or use Chrome's port forwarding to localhost) and open /m on the phone."
Write-Host "  3. Chrome menu -> Install app. Sign in as student@college.local, choose a language."
Write-Host "  4. Me -> Push notifications -> Turn on -> Send a test notification."
Write-Host "  5. Publish an announcement for students; check the phone. Turn on airplane mode and reopen the app."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 10 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 10 verification passed. Push on a real phone: see docs\PHASE10.md section 6." -ForegroundColor Green
