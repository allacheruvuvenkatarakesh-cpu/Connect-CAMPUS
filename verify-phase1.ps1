# Phase 1 end-to-end check: frontend <-> backend <-> MongoDB <-> simulated LED feed.
# Run from the project root while BOTH `npm run dev` processes are running:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase1.ps1

$ErrorActionPreference = 'Stop'
$api = 'http://localhost:5000/api'
$web = 'http://localhost:5173'
$failures = 0

function Pass($msg) { Write-Host "  [PASS] $msg" -ForegroundColor Green }
function Fail($msg) { Write-Host "  [FAIL] $msg" -ForegroundColor Red; $script:failures++ }

Write-Host "`n1. Backend API" -ForegroundColor Cyan
try {
    $health = (Invoke-RestMethod "$api/health").data
    Pass "API is up (status: $($health.status))"
} catch { Fail "Backend not reachable at $api. Run 'npm run dev' in backend."; $health = $null }

Write-Host "`n2. MongoDB" -ForegroundColor Cyan
if ($health -and $health.database -eq 'connected') { Pass 'Database connected' }
else { Fail "Database state: $($health.database). Start MongoDB: Start-Service MongoDB (Admin)" }

Write-Host "`n3. Demo screens (seed data)" -ForegroundColor Cyan
$screens = @()
try {
    $screens = (Invoke-RestMethod "$api/screens?limit=100").data
    if ($screens.Count -ge 3) { Pass "$($screens.Count) screens found: $(($screens | ForEach-Object name) -join ', ')" }
    else { Fail "Only $($screens.Count) screens. Run 'npm run seed' in backend." }
    $fake = $screens | Where-Object { $_.isDemo -and $_.connectionStatus -eq 'online' }
    if ($fake) { Fail 'A demo screen reports online without a heartbeat' } else { Pass 'No demo screen claims to be online' }
} catch { Fail "GET /screens failed: $($_.Exception.Message)" }

Write-Host "`n4. Dashboard summary" -ForegroundColor Cyan
try {
    $sum = (Invoke-RestMethod "$api/dashboard/summary").data
    Pass "Screens total=$($sum.screens.total) online=$($sum.screens.online) unknown=$($sum.screens.unknown); announcements=$($sum.announcements.total)"
} catch { Fail "GET /dashboard/summary failed: $($_.Exception.Message)" }

Write-Host "`n5. Simulated LED feed" -ForegroundColor Cyan
foreach ($s in ($screens | Where-Object { $_.integrationMode -eq 'simulated' })) {
    try {
        $feed = (Invoke-RestMethod "$api/simulator/screens/$($s._id)/content").data
        if ($feed.mode -eq 'simulation') { Pass "$($s.name): feed OK ($($feed.playlist.Count) item(s), tz $($feed.screen.timezone))" }
        else { Fail "$($s.name): unexpected mode '$($feed.mode)'" }
    } catch { Fail "$($s.name): simulator feed failed: $($_.Exception.Message)" }
}

Write-Host "`n6. Frontend + proxy to backend" -ForegroundColor Cyan
try {
    $page = Invoke-WebRequest $web -UseBasicParsing
    if ($page.Content -match '<div id="root">') { Pass "Frontend served at $web" } else { Fail 'Frontend HTML unexpected' }
    $viaProxy = (Invoke-RestMethod "$web/api/health").data
    if ($viaProxy.api -eq 'up') { Pass 'Frontend proxy reaches backend (/api through port 5173)' } else { Fail 'Proxy response unexpected' }
} catch { Fail "Frontend not reachable at $web. Run 'npm run dev' in frontend." }

if ($screens.Count -gt 0) {
    Write-Host "`nOpen a simulated display in your browser:" -ForegroundColor Cyan
    Write-Host "  $web/simulator/$($screens[0]._id)"
}

Write-Host ''
if ($failures -eq 0) { Write-Host 'ALL PHASE 1 CHECKS PASSED' -ForegroundColor Green; exit 0 }
else { Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1 }
