# Phase 2 end-to-end check: login, tokens, profile and role-based access against the RUNNING backend.
# Prerequisites: MongoDB running, `npm run seed`, `npm run seed:demo-users`, backend `npm run dev`.
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase2.ps1
# Works in Windows PowerShell 5.1 and PowerShell 7.

param(
    [string]$Api = 'http://localhost:5000/api',
    [string]$AdminEmail = 'admin@college.local'
)

$failures = 0
function Pass($m) { Write-Host "  [PASS] $m" -ForegroundColor Green }
function Fail($m) { Write-Host "  [FAIL] $m" -ForegroundColor Red; $script:failures++ }
function Expect($label, $res, [int]$status, [string]$code = $null) {
    $actualCode = if ($res.Body -and $res.Body.error) { $res.Body.error.code } else { '' }
    if ($res.Status -eq $status -and (-not $code -or $actualCode -eq $code)) { Pass "$label -> $status $actualCode" }
    else { Fail "$label -> expected $status $code, got $($res.Status) $actualCode" }
}

function Call([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null) {
    $headers = @{ 'X-Requested-With' = 'XMLHttpRequest' }
    if ($Token) { $headers['Authorization'] = "Bearer $Token" }
    $params = @{ Method = $Method; Uri = "$Api$Path"; Headers = $headers; UseBasicParsing = $true; ContentType = 'application/json' }
    if ($null -ne $Body) { $params['Body'] = ($Body | ConvertTo-Json -Compress) }
    try {
        $r = Invoke-WebRequest @params
        return @{ Status = [int]$r.StatusCode; Body = ($r.Content | ConvertFrom-Json) }
    } catch {
        $resp = $_.Exception.Response
        if (-not $resp) { return @{ Status = 0; Body = $null } }
        $content = $null
        try { if ($_.ErrorDetails.Message) { $content = $_.ErrorDetails.Message | ConvertFrom-Json } } catch {}
        return @{ Status = [int]$resp.StatusCode; Body = $content }
    }
}

function Read-Secret($prompt) {
    $s = Read-Host -Prompt $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

Write-Host "`n0. Backend reachable" -ForegroundColor Cyan
$h = Call GET '/health'
if ($h.Status -eq 200 -and $h.Body.data.database -eq 'connected') { Pass 'API up and database connected' }
else { Fail "Backend/DB not ready (status $($h.Status)). Start MongoDB and 'npm run dev'."; exit 1 }

$adminPw = Read-Secret "Super Admin password for $AdminEmail"
$demoPw = Read-Secret 'SEED_DEMO_PASSWORD (press Enter to skip role checks)'

Write-Host "`n1. Login" -ForegroundColor Cyan
$admin = Call POST '/auth/login' @{ email = $AdminEmail; password = $adminPw }
Expect 'Super Admin correct password' $admin 200
$adminToken = $admin.Body.data.accessToken
if ($admin.Body -and ($admin.Body | ConvertTo-Json -Depth 6) -match 'passwordHash') { Fail 'Login response contains passwordHash' } else { Pass 'No password hash in login response' }
Expect 'Wrong password' (Call POST '/auth/login' @{ email = $AdminEmail; password = 'Definitely-Wrong-1' }) 401 'INVALID_CREDENTIALS'
Expect 'Invalid email format' (Call POST '/auth/login' @{ email = 'not-an-email'; password = 'x' }) 400 'VALIDATION_ERROR'
Expect 'Unknown email' (Call POST '/auth/login' @{ email = 'nobody@college.local'; password = 'Whatever-123' }) 401 'INVALID_CREDENTIALS'

Write-Host "`n2. Tokens" -ForegroundColor Cyan
Expect 'No token on protected route' (Call GET '/screens') 401 'UNAUTHORIZED'
Expect 'Garbage token' (Call GET '/auth/profile' $null 'abc.def.ghi') 401 'INVALID_TOKEN'
Expect 'Valid token -> profile' (Call GET '/auth/profile' $null $adminToken) 200
$fakeExpired = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAiLCJleHAiOjF9.x'
Expect 'Tampered/expired-looking token' (Call GET '/auth/profile' $null $fakeExpired) 401

Write-Host "`n3. Super Admin access" -ForegroundColor Cyan
Expect 'List users' (Call GET '/users?limit=5' $null $adminToken) 200
Expect 'Screens' (Call GET '/screens' $null $adminToken) 200
Expect 'Dashboard' (Call GET '/dashboard/summary' $null $adminToken) 200
Expect 'Change own role (blocked)' (Call PUT "/users/$($admin.Body.data.user._id)" @{ role = 'viewer' } $adminToken) 403 'CANNOT_CHANGE_OWN_ROLE'

if ($demoPw) {
    Write-Host "`n4. Role-based access (demo users)" -ForegroundColor Cyan
    $tok = @{}
    foreach ($r in 'principal', 'staff', 'operator', 'viewer') {
        $res = Call POST '/auth/login' @{ email = "$r@college.local"; password = $demoPw }
        if ($res.Status -eq 200) { $tok[$r] = $res.Body.data.accessToken; Pass "$r login ($($res.Body.data.user.role))" }
        else { Fail "$r login failed ($($res.Status)). Run 'npm run seed:demo-users'." }
    }
    Expect 'Disabled user login' (Call POST '/auth/login' @{ email = 'disabled@college.local'; password = $demoPw }) 403 'ACCOUNT_DISABLED'
    Expect 'Staff -> list users' (Call GET '/users' $null $tok['staff']) 403 'FORBIDDEN'
    Expect 'Staff -> create user' (Call POST '/users' @{ name = 'X Y'; email = 'x@y.z'; role = 'super_admin'; password = 'Abcdefgh123' } $tok['staff']) 403 'FORBIDDEN'
    Expect 'Staff -> register' (Call POST '/auth/register' @{ name = 'X Y'; email = 'x@y.z'; role = 'staff'; password = 'Abcdefgh123' } $tok['staff']) 403 'FORBIDDEN'
    Expect 'Staff -> escalate via profile' (Call PUT '/auth/profile' @{ role = 'super_admin' } $tok['staff']) 400 'VALIDATION_ERROR'
    Expect 'Staff -> screens' (Call GET '/screens' $null $tok['staff']) 200
    Expect 'Principal -> screens' (Call GET '/screens' $null $tok['principal']) 200
    Expect 'Principal -> list users' (Call GET '/users' $null $tok['principal']) 403 'FORBIDDEN'
    Expect 'Operator -> screen list' (Call GET '/screens' $null $tok['operator']) 200
    Expect 'Viewer -> screens' (Call GET '/screens' $null $tok['viewer']) 403 'FORBIDDEN'
    Expect 'Viewer -> dashboard' (Call GET '/dashboard/summary' $null $tok['viewer']) 403 'FORBIDDEN'
    Expect 'Viewer -> profile' (Call GET '/auth/profile' $null $tok['viewer']) 200

    $p = (Call GET '/auth/profile' $null $tok['principal']).Body.data.permissions
    if ($p -contains 'announcements:approve' -and $p -notcontains 'announcements:publish') { Pass 'Principal: can approve, cannot publish' } else { Fail 'Principal permissions wrong' }
    $o = (Call GET '/auth/profile' $null $tok['operator']).Body.data.permissions
    if ($o -contains 'announcements:publish' -and $o -notcontains 'announcements:approve') { Pass 'Operator: can publish, cannot approve' } else { Fail 'Operator permissions wrong' }
} else {
    Write-Host "`n4. Role checks skipped (no demo password given)" -ForegroundColor Yellow
}

Write-Host "`n5. Logout" -ForegroundColor Cyan
Expect 'Logout' (Call POST '/auth/logout') 200

Write-Host ''
if ($failures -eq 0) { Write-Host 'ALL PHASE 2 CHECKS PASSED' -ForegroundColor Green; exit 0 }
Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1
