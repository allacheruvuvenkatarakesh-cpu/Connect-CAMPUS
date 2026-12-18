# Phase 3 end-to-end check: announcement CRUD, workflow, permissions, search and expiry rules
# against the RUNNING backend.
# Prerequisites: MongoDB running; `npm run migrate:phase3`; `npm run seed`; `npm run seed:demo-users`;
# backend `npm run dev`. Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase3.ps1
# Creates a few announcements titled "[verify-phase3 …]" (one stays PENDING for Phase 4 testing).

param([string]$Api = 'http://localhost:5000/api')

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

# College-time "YYYY-MM-DDTHH:mm" N hours from now (IST = UTC+05:30)
function IstIn([double]$hours) { ([DateTime]::UtcNow.AddHours($hours + 5.5)).ToString('yyyy-MM-ddTHH:mm') }

Write-Host "`n0. Backend and demo accounts" -ForegroundColor Cyan
$h = Call GET '/health'
if ($h.Status -ne 200 -or $h.Body.data.database -ne 'connected') { Fail 'Backend/DB not ready'; exit 1 }
$pw = Read-Secret 'SEED_DEMO_PASSWORD'
$tok = @{}
foreach ($r in 'staff', 'principal', 'operator', 'viewer') {
    $res = Call POST '/auth/login' @{ email = "$r@college.local"; password = $pw }
    if ($res.Status -eq 200) { $tok[$r] = $res.Body.data.accessToken; Pass "$r signed in" }
    else { Fail "$r login failed ($($res.Status)). Run 'npm run seed:demo-users'."; exit 1 }
}

Write-Host "`n1. Screens staff may target" -ForegroundColor Cyan
$scr = Call GET '/screens?assignable=true&limit=50' $null $tok['staff']
$codes = @($scr.Body.data | ForEach-Object { $_.code })
Check 'Staff (CSE) can target CSE-DEPT and AUDITORIUM only' (($codes -contains 'CSE-DEPT') -and ($codes -contains 'AUDITORIUM') -and -not ($codes -contains 'MAIN-GATE')) "got: $($codes -join ',')"
$cseId = ($scr.Body.data | Where-Object code -eq 'CSE-DEPT')._id
$allScreens = (Call GET '/screens?limit=50' $null $tok['principal']).Body.data
$gateId = ($allScreens | Where-Object code -eq 'MAIN-GATE')._id

$stamp = Get-Date -Format 'HHmmss'
$body = @{
    title = "[verify-phase3 $stamp] Mid-semester exams"
    content = @{ text = 'Mid-semester exams begin Monday 9:30 AM. Check the notice board for your hall.' }
    category = 'examination'; priority = 'high'; contentType = 'scrolling_text'
    targetScreens = @($cseId); startAt = (IstIn 1); endAt = (IstIn 48)
    displaySettings = @{ textColor = '#FFD400'; backgroundColor = '#000000'; fontSizePx = 40; durationSeconds = 20; scrollSpeed = 6 }
}

Write-Host "`n2. Create" -ForegroundColor Cyan
$c = Call POST '/announcements' $body $tok['staff']
Expect 'Staff creates draft' $c 201
$id = $c.Body.data._id
Check 'Status is draft' ($c.Body.data.status -eq 'draft')
Expect 'Duplicate rejected' (Call POST '/announcements' $body $tok['staff']) 409 'DUPLICATE_ANNOUNCEMENT'
Expect 'Viewer cannot create' (Call POST '/announcements' $body $tok['viewer']) 403
Expect 'Operator cannot create' (Call POST '/announcements' $body $tok['operator']) 403
$bad = $body.Clone(); $bad.title = "[verify-phase3 $stamp] bad colour"; $bad.displaySettings = @{ textColor = 'yellow' }
Expect 'Invalid colour' (Call POST '/announcements' $bad $tok['staff']) 400 'VALIDATION_ERROR'
$em = $body.Clone(); $em.title = "[verify-phase3 $stamp] emergency"; $em.category = 'emergency'
Expect 'Staff cannot create emergency' (Call POST '/announcements' $em $tok['staff']) 403 'EMERGENCY_NOT_ALLOWED'
$gate = $body.Clone(); $gate.title = "[verify-phase3 $stamp] gate"; $gate.targetScreens = @($gateId)
Expect 'Staff cannot target Main Gate' (Call POST '/announcements' $gate $tok['staff']) 403 'SCREEN_NOT_ASSIGNABLE'
$inj = $body.Clone(); $inj.title = "[verify-phase3 $stamp] injection"; $inj.status = 'approved'
Expect 'Status injection rejected' (Call POST '/announcements' $inj $tok['staff']) 400 'VALIDATION_ERROR'

Write-Host "`n3. Update" -ForegroundColor Cyan
$u = Call PUT "/announcements/$id" @{ displaySettings = @{ fontSizePx = 32 } } $tok['staff']
Expect 'Owner updates draft' $u 200
Check 'Revision incremented' ($u.Body.data.revision -eq 2)
Expect 'Viewer update blocked' (Call PUT "/announcements/$id" @{ title = 'Viewer edit here' } $tok['viewer']) 403
Expect 'Principal update blocked (not owner)' (Call PUT "/announcements/$id" @{ title = 'Principal edit' } $tok['principal']) 403 'NOT_OWNER'
Expect 'Operator delete blocked' (Call DELETE "/announcements/$id" $null $tok['operator']) 403

Write-Host "`n4. Search, filters, pagination" -ForegroundColor Cyan
$s = Call GET "/announcements?search=verify-phase3%20$stamp&limit=50" $null $tok['staff']
Check 'Search finds the new announcement' (@($s.Body.data | Where-Object _id -eq $id).Count -eq 1)
$f = Call GET '/announcements?category=examination&status=draft&limit=50' $null $tok['staff']
Check 'Category+status filter' (@($f.Body.data | Where-Object { $_.category -ne 'examination' -or $_.status -ne 'draft' }).Count -eq 0)
$p = Call GET '/announcements?limit=1&page=1&sort=oldest' $null $tok['principal']
Check 'Pagination meta' (($p.Body.meta.limit -eq 1) -and ($p.Body.data.Count -le 1) -and ($p.Body.meta.totalPages -ge 1))
Expect 'Invalid sort rejected' (Call GET '/announcements?sort=random' $null $tok['staff']) 400 'VALIDATION_ERROR'

Write-Host "`n5. Submit" -ForegroundColor Cyan
$inc = Call POST '/announcements' @{ title = "[verify-phase3 $stamp] incomplete"; content = @{ text = 'No screens yet' }; category = 'general' } $tok['staff']
Expect 'Incomplete draft created' $inc 201
Expect 'Incomplete draft cannot be submitted' (Call POST "/announcements/$($inc.Body.data._id)/submit" $null $tok['staff']) 400 'SUBMISSION_INCOMPLETE'
$past = Call POST '/announcements' @{ title = "[verify-phase3 $stamp] past window"; content = @{ text = 'Old' }; category = 'general'; targetScreens = @($cseId); startAt = (IstIn -48); endAt = (IstIn -1) } $tok['staff']
Expect 'Past-window draft created' $past 201
Expect 'Expired window cannot be submitted' (Call POST "/announcements/$($past.Body.data._id)/submit" $null $tok['staff']) 400 'SUBMISSION_INCOMPLETE'
$sub = Call POST "/announcements/$id/submit" $null $tok['staff']
Expect 'Complete draft submitted' $sub 200
Check 'Status is pending' ($sub.Body.data.status -eq 'pending')
Expect 'Pending cannot be edited' (Call PUT "/announcements/$id" @{ title = 'Edit after submit' } $tok['staff']) 409 'NOT_EDITABLE'
$pv = Call GET "/announcements/$id" $null $tok['principal']
Check 'Principal sees it as approvable' ($pv.Body.data.actions.canApprove -eq $true)

Write-Host "`n6. Visibility" -ForegroundColor Cyan
$vl = Call GET '/announcements?limit=50' $null $tok['viewer']
Check 'Viewer sees published only' (@($vl.Body.data | Where-Object status -ne 'published').Count -eq 0)
Expect 'Viewer cannot open the pending item' (Call GET "/announcements/$id" $null $tok['viewer']) 404
Expect 'Operator cannot open the pending item' (Call GET "/announcements/$id" $null $tok['operator']) 404

Write-Host "`n7. Delete and history" -ForegroundColor Cyan
Expect 'Owner deletes draft' (Call DELETE "/announcements/$($inc.Body.data._id)" $null $tok['staff']) 200
Expect 'Deleted draft is gone' (Call GET "/announcements/$($inc.Body.data._id)" $null $tok['staff']) 404
Call DELETE "/announcements/$($past.Body.data._id)" $null $tok['staff'] | Out-Null
$hist = Call GET "/announcements/$id/history" $null $tok['staff']
$acts = @($hist.Body.data | ForEach-Object { $_.action })
Check 'History has create, update, submit' (($acts -contains 'announcement.create') -and ($acts -contains 'announcement.update') -and ($acts -contains 'announcement.submit'))

Write-Host ''
Write-Host "Left PENDING for Phase 4: $($body.title) ($id)"
if ($failures -eq 0) { Write-Host 'ALL PHASE 3 CHECKS PASSED' -ForegroundColor Green; exit 0 }
Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1
