# Phase 4 end-to-end check: approval workflow, authorization rules, history, notifications
# and live Socket.IO events against the RUNNING backend.
# Prerequisites: MongoDB running; `npm run migrate:phase4`; `npm run seed`; `npm run seed:demo-users`
# (re-run it to add approver.admin@college.local); backend `npm run dev`.
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase4.ps1

param([string]$Api = 'http://localhost:5000/api', [string]$AdminEmail = 'admin@college.local')

$failures = 0
function Pass($m) { Write-Host "  [PASS] $m" -ForegroundColor Green }
function Fail($m) { Write-Host "  [FAIL] $m" -ForegroundColor Red; $script:failures++ }
function Check($label, [bool]$cond, $detail = '') { if ($cond) { Pass $label } else { Fail "$label $detail" } }
function Expect($label, $res, [int]$status, [string]$code = $null) {
    $actual = if ($res.Body -and $res.Body.error) { $res.Body.error.code } else { '' }
    if ($res.Status -eq $status -and (-not $code -or $actual -eq $code)) { Pass "$label -> $status $actual" }
    else {
        $msg = if ($res.Body -and $res.Body.error) { $res.Body.error.message } else { '' }
        Fail "$label -> expected $status $code, got $($res.Status) $actual $msg"
    }
}
function Call([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null) {
    $headers = @{ 'X-Requested-With' = 'XMLHttpRequest' }
    if ($Token) { $headers['Authorization'] = "Bearer $Token" }
    $params = @{ Method = $Method; Uri = "$Api$Path"; Headers = $headers; UseBasicParsing = $true; ContentType = 'application/json; charset=utf-8' }
    if ($null -ne $Body) { $params['Body'] = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 6 -Compress)) }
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
function IstIn([double]$hours) { ([DateTime]::UtcNow.AddHours($hours + 5.5)).ToString('yyyy-MM-ddTHH:mm') }

Write-Host "`n0. Sign in" -ForegroundColor Cyan
$h = Call GET '/health'
if ($h.Status -ne 200 -or $h.Body.data.database -ne 'connected') { Fail 'Backend/DB not ready'; exit 1 }
$demoPw = Read-Secret 'SEED_DEMO_PASSWORD'
$adminPw = Read-Secret "Password for $AdminEmail (Super Admin WITHOUT approval rights)"
$tok = @{}
$accounts = @{ staff = 'staff@college.local'; principal = 'principal@college.local'; operator = 'operator@college.local'; viewer = 'viewer@college.local'; approver = 'approver.admin@college.local' }
foreach ($k in $accounts.Keys) {
    $r = Call POST '/auth/login' @{ email = $accounts[$k]; password = $demoPw }
    if ($r.Status -eq 200) { $tok[$k] = $r.Body.data.accessToken; Pass "$k signed in" } else { Fail "$k login failed ($($r.Status)) - run 'npm run seed:demo-users'"; exit 1 }
}
$r = Call POST '/auth/login' @{ email = $AdminEmail; password = $adminPw }
if ($r.Status -eq 200) { $tok['admin'] = $r.Body.data.accessToken; Pass 'admin signed in' } else { Fail 'admin login failed'; exit 1 }

$scr = (Call GET '/screens?assignable=true&limit=50' $null $tok['staff']).Body.data
$cse = ($scr | Where-Object code -eq 'CSE-DEPT')._id
$stamp = Get-Date -Format 'HHmmss'
function NewPending($token, [string]$name, $extra = @{}) {
    $b = @{ title = "[verify-phase4 $stamp] $name"; content = @{ text = "Phase 4 check: $name" }; category = 'examination'; targetScreens = @($cse); startAt = (IstIn 1); endAt = (IstIn 72) }
    foreach ($k in $extra.Keys) { $b[$k] = $extra[$k] }
    $c = Call POST '/announcements' $b $token
    if ($c.Status -ne 201) { Fail "create $name -> $($c.Status) $($c.Body.error.code)"; return $null }
    $s = Call POST "/announcements/$($c.Body.data._id)/submit" $null $token
    if ($s.Status -ne 200) { Fail "submit $name -> $($s.Status) $($s.Body.error.code)"; return $null }
    return $c.Body.data._id
}

Write-Host "`n1. Unauthorized users cannot access approval endpoints" -ForegroundColor Cyan
$A = NewPending $tok['staff'] 'approve-me'
Expect 'No token -> pending' (Call GET '/approvals/pending') 401
foreach ($who in 'staff', 'operator', 'viewer', 'admin') {
    Expect "$who -> pending list" (Call GET '/approvals/pending' $null $tok[$who]) 403
    Expect "$who -> approve" (Call POST "/approvals/$A/approve" @{} $tok[$who]) 403
}

Write-Host "`n2. Principal reviews and approves" -ForegroundColor Cyan
$q = Call GET '/approvals/pending?limit=50' $null $tok['principal']
Check 'Pending queue contains the submission' (@($q.Body.data | Where-Object _id -eq $A).Count -eq 1)
$rv = Call GET "/approvals/$A" $null $tok['principal']
Expect 'Review detail' $rv 200
Check 'Review shows screens and schedule' (($rv.Body.data.announcement.targetScreens.Count -ge 1) -and $rv.Body.data.announcement.startAt -and $rv.Body.data.announcement.endAt)
Check 'Principal may approve' ($rv.Body.data.announcement.actions.canApprove -eq $true)
Expect 'Staff approves own announcement' (Call POST "/approvals/$A/approve" @{} $tok['staff']) 403
$ap = Call POST "/approvals/$A/approve" @{ comment = 'Approved by verify script' } $tok['principal']
Expect 'Principal approves' $ap 200
Check 'Status is approved' ($ap.Body.data.announcement.status -eq 'approved')
Expect 'Second approval refused' (Call POST "/approvals/$A/approve" @{} $tok['principal']) 409 'NOT_PENDING'

Write-Host "`n3. Principal rejects" -ForegroundColor Cyan
$B = NewPending $tok['staff'] 'reject-me'
Expect 'Reject without reason' (Call POST "/approvals/$B/reject" @{} $tok['principal']) 400 'VALIDATION_ERROR'
$rj = Call POST "/approvals/$B/reject" @{ reason = 'Please add the exam hall numbers' } $tok['principal']
Expect 'Principal rejects with reason' $rj 200
Check 'Status is rejected' ($rj.Body.data.announcement.status -eq 'rejected')

Write-Host "`n4. Publishing rules (endpoint in Phase 5; rule enforced now)" -ForegroundColor Cyan
$ga = Call GET "/announcements/$A" $null $tok['approver']
$gb = Call GET "/announcements/$B" $null $tok['approver']
Check 'Approved announcement is publishable' ($ga.Body.data.actions.canPublish -eq $true)
Check 'Rejected announcement is NOT publishable' ($gb.Body.data.actions.canPublish -eq $false)
Expect 'Operator cannot even see rejected content' (Call GET "/announcements/$B" $null $tok['operator']) 404
Expect 'Operator can see approved content' (Call GET "/announcements/$A" $null $tok['operator']) 200

Write-Host "`n5. Self-approval and Super Admin authorisation" -ForegroundColor Cyan
$C = NewPending $tok['approver'] 'admin-own'
Expect 'Authorised admin approves own' (Call POST "/approvals/$C/approve" @{} $tok['approver']) 403 'SELF_APPROVAL_FORBIDDEN'
Expect 'Principal approves it instead' (Call POST "/approvals/$C/approve" @{} $tok['principal']) 200
$D = NewPending $tok['staff'] 'by-approver-admin'
Expect 'Authorised admin approves staff item' (Call POST "/approvals/$D/approve" @{} $tok['approver']) 200

Write-Host "`n6. Approval history" -ForegroundColor Cyan
$hist = (Call GET "/approvals/history?search=verify-phase4%20$stamp&limit=50" $null $tok['principal']).Body.data
$ea = $hist | Where-Object { $_.announcementId -eq $A -and $_.action -eq 'approved' }
$eb = $hist | Where-Object { $_.announcementId -eq $B -and $_.action -eq 'rejected' }
Check 'Approval recorded (reviewer, author, status change)' ($ea -and $ea.reviewedBy.name -and $ea.submittedBy.name -and $ea.fromStatus -eq 'pending' -and $ea.toStatus -eq 'approved')
Check 'Rejection recorded with reason' ($eb -and $eb.reason -eq 'Please add the exam hall numbers')
Expect 'History cannot be deleted' (Call DELETE '/approvals/history' $null $tok['principal']) 404

Write-Host "`n7. Notifications" -ForegroundColor Cyan
$sn = (Call GET '/notifications?limit=50' $null $tok['staff']).Body.data
Check 'Staff notified of approval' (@($sn | Where-Object { $_.entityId -eq $A -and $_.type -eq 'announcement_approved' }).Count -ge 1)
Check 'Staff notified of rejection' (@($sn | Where-Object { $_.entityId -eq $B -and $_.type -eq 'announcement_rejected' }).Count -ge 1)
$pn = (Call GET '/notifications?limit=50' $null $tok['principal']).Body.data
Check 'Principal notified of new submission' (@($pn | Where-Object { $_.entityId -eq $A -and $_.type -eq 'announcement_submitted' }).Count -ge 1)
$on = (Call GET '/notifications?limit=50' $null $tok['operator']).Body.data
Check 'Operator told it is ready to publish' (@($on | Where-Object { $_.entityId -eq $A -and $_.type -eq 'announcement_ready_to_publish' }).Count -ge 1)
Expect 'Mark all read' (Call POST '/notifications/read-all' $null $tok['staff']) 200
Check 'Unread count is 0' ((Call GET '/notifications/unread-count' $null $tok['staff']).Body.data.unread -eq 0)

Write-Host "`n8. Live notifications (Socket.IO)" -ForegroundColor Cyan
$env:DEMO_PASSWORD = $demoPw
$env:API_URL = $Api
Push-Location backend
node scripts/verify-realtime.js
if ($LASTEXITCODE -ne 0) { $failures++ }
Pop-Location
Remove-Item Env:DEMO_PASSWORD

Write-Host ''
if ($failures -eq 0) { Write-Host 'ALL PHASE 4 CHECKS PASSED' -ForegroundColor Green; exit 0 }
Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1
