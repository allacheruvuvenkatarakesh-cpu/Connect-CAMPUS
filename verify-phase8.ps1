# Phase 8 check: ERP integration against the RUNNING backend (real MongoDB) with a MOCK ERP
# connection (sample data). Also re-runs the automated suites of Phases 1-8 with -RunUnitTests.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run seed`,
# `npm run seed:demo-users`; backend running (`npm run dev`).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase8.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase8.ps1 -RunUnitTests   # also runs `npm test`
# Creates and archives a test connection and leaves one [MOCK] draft. Nothing is submitted,
# approved or published; no real ERP and no LED hardware are contacted.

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

Write-Host "`nPhase 8 verification" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\express'))) {
    Write-Host "backend\node_modules is missing. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suites (backend: in-memory MongoDB + fake ERP and OpenAI servers; frontend helpers)" -ForegroundColor Cyan
    Push-Location $backend
    try { npm test; $unitExit = $LASTEXITCODE } finally { Pop-Location }
    Push-Location (Join-Path $root 'frontend')
    try { npm test; if ($LASTEXITCODE -ne 0) { $unitExit = $LASTEXITCODE } } finally { Pop-Location }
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
    node scripts/verify-phase8-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual checks (see docs\PHASE8_TEST_REPORT.md, steps M1-M10)" -ForegroundColor Cyan
Write-Host "  1. Sign in as approver.admin@college.local -> ERP Integration -> Add connection -> MOCK -> Sync now."
Write-Host "  2. Imported records -> open a holiday -> Create announcement draft -> it opens as a [MOCK] DRAFT."
Write-Host "  3. REST path without a real ERP: in another window run  cd backend; npm run mock-erp"
Write-Host "     then add a REST connection to http://localhost:5055 with the printed key (X-API-Key)."
Write-Host "  4. Real ERP: follow docs\PHASE8.md section 'Connecting a real college ERP'."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 8 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 8 verification passed" -ForegroundColor Green
