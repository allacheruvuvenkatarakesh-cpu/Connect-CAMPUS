# Phase 5 check: LED screen & display management engine (simulated displays, publishing,
# delivery states, gateway path, media) against the RUNNING backend.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run migrate:phase5`,
# `npm run seed`, `npm run seed:demo-users`; backend running (`npm run dev`).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase5.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase5.ps1 -RunUnitTests   # also runs `npm test`
#
# The live part simulates display pages and a gateway agent with socket.io-client
# (backend/scripts/verify-phase5-live.js). It never contacts physical LED hardware.

param(
    [string]$Api = 'http://localhost:5000/api',
    [string]$AdminEmail = 'admin@college.local',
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

Write-Host "`nPhase 5 verification" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\socket.io-client'))) {
    Write-Host "backend\node_modules is missing socket.io-client. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suite (in-memory MongoDB, real HTTP + Socket.IO)" -ForegroundColor Cyan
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
$adminPw = Read-Secret "Password for $AdminEmail (press Enter to skip the gateway checks)"

# Secrets go to the child process environment only, never to disk or the command line.
$env:VERIFY_API = $Api
$env:SEED_DEMO_PASSWORD = $demoPw
$env:VERIFY_ADMIN_EMAIL = $AdminEmail
$env:VERIFY_ADMIN_PASSWORD = $adminPw
Push-Location $backend
try {
    node scripts/verify-phase5-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD, Env:VERIFY_ADMIN_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual browser checks (simulation only)" -ForegroundColor Cyan
Write-Host "  1. Open http://localhost:5173/display/main-gate, /display/cse and /display/auditorium in three tabs."
Write-Host "  2. Sign in as operator@college.local -> LED Screens: the three show Online with '1 open'."
Write-Host "  3. Publish an approved announcement to all three (Publish to Screens): the tabs change within a second;"
Write-Host "     delivery rows show 'Display confirmed (simulated)'."
Write-Host "  4. Stop the backend: tabs show 'Connection lost - showing last content'. Start it: they reconnect by themselves."
Write-Host "  5. Close /display/cse and publish to CSE again: the row shows 'Unknown (simulated)', never 'confirmed'."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 5 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 5 verification passed" -ForegroundColor Green
