# Phase 7 check: AI announcement assistant against the RUNNING backend (real MongoDB, the
# AI provider configured in backend/.env: a real OPENAI_API_KEY, or AI_PROVIDER=mock).
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run seed`,
# `npm run seed:demo-users`; backend running (`npm run dev`).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase7.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase7.ps1 -RunUnitTests   # also runs `npm test`
# With a real key the live part makes about 8 small model calls. Nothing is approved or
# published, and no physical LED hardware is contacted.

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

Write-Host "`nPhase 7 verification" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\express'))) {
    Write-Host "backend\node_modules is missing. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suites (backend: in-memory MongoDB + fake OpenAI server; frontend: speech and editor logic)" -ForegroundColor Cyan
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
    node scripts/verify-phase7-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual browser checks (see docs\PHASE7_TEST_REPORT.md, steps M1-M12)" -ForegroundColor Cyan
Write-Host "  1. Chrome or Edge: http://localhost:5173 -> sign in as staff@college.local -> AI Assistant."
Write-Host "  2. Speak in English, then in Telugu (allow the microphone); edit the recognised text."
Write-Host "  3. Generate -> check both language tabs and 'Side by side' -> Save draft -> Submit (tick the review box)."
Write-Host "  4. Sign in as principal@college.local -> Approvals: the AI card shows the original text and both versions."
Write-Host "  5. Firefox: voice works only through server transcription (needs OPENAI_API_KEY)."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 7 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 7 verification passed" -ForegroundColor Green
