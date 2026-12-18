# Phase 9 check: LED gateway framework against the RUNNING backend (real MongoDB), SIMULATED screens only.
# Also re-runs the automated suites (backend, gateway agent, frontend) with -RunUnitTests.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run seed`, `npm run seed:demo-users`;
# backend running (`npm run dev`); in gateway-agent/: `npm install` (for -RunUnitTests).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase9.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase9.ps1 -RunUnitTests
# Creates one approved [verify-phase9] announcement and sends it to ONE SIMULATED screen.
# No physical LED controller is contacted.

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

Write-Host "`nPhase 9 verification (simulated LED gateway; physical board NOT connected)" -ForegroundColor Cyan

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
    node scripts/verify-phase9-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual checks (docs\PHASE9.md section 8)" -ForegroundColor Cyan
Write-Host "  1. Sign in as approver.admin@college.local -> Monitoring -> Register gateway; copy id and key."
Write-Host "  2. cd gateway-agent; copy .env.example .env; copy controllers.example.json controllers.json; fill them in."
Write-Host "  3. npm run check; npm start  -> LED Operations shows the gateway Connected / SIMULATED."
Write-Host "  4. Send an approved announcement; open http://127.0.0.1:8787 on the gateway PC for the simulator."
Write-Host "  5. Hardware discovery: fill in what LedArt Lite and the controller label show (docs\PHASE9_HARDWARE_INFO_NEEDED.md)."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 9 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 9 verification passed (simulated). Physical board: not connected." -ForegroundColor Green
