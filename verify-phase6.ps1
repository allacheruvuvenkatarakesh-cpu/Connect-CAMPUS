# Phase 6 check: automatic scheduling, emergency alerts and the priority queue, against the
# RUNNING backend (real MongoDB, real background worker).
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run migrate:phase6`,
# `npm run seed`, `npm run seed:demo-users`; backend running (`npm run dev`).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase6.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase6.ps1 -RunUnitTests   # also runs `npm test`
# The live part takes about 2 minutes: it waits for the real worker to start a schedule and to
# expire an emergency alert by itself. No physical LED hardware is contacted.

param(
    [string]$Api = 'http://localhost:5000/api',
    [switch]$RunUnitTests
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'

function Read-Secret($prompt) {
    $s = Read-Host -Prompt $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

Write-Host "`nPhase 6 verification" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\socket.io-client'))) {
    Write-Host "backend\node_modules is missing. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suite (in-memory MongoDB; schedules and emergencies driven by a test clock)" -ForegroundColor Cyan
    Push-Location $backend
    try { npm test; $unitExit = $LASTEXITCODE } finally { Pop-Location }
    if ($unitExit -ne 0) { Write-Host "  npm test reported failures (exit $unitExit)" -ForegroundColor Red }
    else { Write-Host "  npm test passed" -ForegroundColor Green }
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
    node scripts/verify-phase6-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual browser checks (simulation only)" -ForegroundColor Cyan
Write-Host "  1. Open http://localhost:5173/display/main-gate in one tab; sign in as operator@college.local in another."
Write-Host "  2. Schedules -> New schedule: an approved announcement, main-gate, today, starting 1-2 minutes from now, 10 minutes long."
Write-Host "     Within the start minute (worker polls every 5 s) the display tab shows it; at the end it disappears by itself."
Write-Host "  3. Sign in as principal@college.local -> Emergency -> New alert, CRITICAL, main-gate, 'Authorise and publish now':"
Write-Host "     the display tab switches to the red alert; cancel it and the scheduled item returns."
Write-Host "  4. Stop the backend during a schedule, start it again: the schedule continues (or is recorded as missed if its"
Write-Host "     whole window passed). Check the schedule's 'Occurrence history'."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 6 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 6 verification passed" -ForegroundColor Green
