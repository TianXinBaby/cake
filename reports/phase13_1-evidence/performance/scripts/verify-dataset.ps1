#!/usr/bin/env pwsh
# Phase 13.1 NFR-01 dataset verification + API measurement expectations export (ASCII-only script).
# Reads the isolated MySQL (DB_HOST/DB_PORT from the Lead env file) / cake_order_system_phase13_1_perf and writes:
#   data/verification.json   - row counts, distributions, integrity and boundary checks
#   data/expectations.json   - fixed expected values for the HTTP measurement scenarios
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File verify-dataset.ps1 [-EnvFile <path>]
param(
    [string]$EnvFile = (Join-Path $env:TEMP 'cake-phase13_1-acceptance\env.ps1')
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $EnvFile)) { throw "isolated DB env file not found: $EnvFile" }
. $EnvFile
$dbName = if ($env:DB_PERF_NAME) { $env:DB_PERF_NAME } else { 'cake_order_system_phase13_1_perf' }
$mysql = if ($env:MYSQL_EXE) { $env:MYSQL_EXE } else { 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' }
$env:MYSQL_PWD = $env:DB_PASSWORD
$perfDir = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $perfDir 'data'
$logDir = Join-Path $perfDir 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$verifyLog = Join-Path $logDir 'verify.log'
$mysqlArgs = @('-u', $env:DB_USERNAME, '-h', $env:DB_HOST, '-P', $env:DB_PORT,
    '--default-character-set=utf8mb4', "--database=$dbName")

# stderr is captured per mysql call; failures are detected through exit codes.
function Invoke-MySqlRows([string]$sql) {
    $stderrFile = [System.IO.Path]::GetTempFileName()
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $out = & $mysql @mysqlArgs -N -B -e $sql 2> $stderrFile
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
    }
    $err = ''
    if (Test-Path $stderrFile) { $err = (Get-Content $stderrFile -Raw -ErrorAction SilentlyContinue); Remove-Item $stderrFile -ErrorAction SilentlyContinue }
    if ($err) { Add-Content -Path $verifyLog -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $err.Trim()) -Encoding UTF8 }
    if ($code -ne 0) { throw "mysql failed: $sql :: $err" }
    return @($out | Where-Object { $_ -ne $null })
}
function Get-Scalar([string]$sql) {
    $rows = @(Invoke-MySqlRows $sql)
    if ($rows.Count -eq 0) { return $null }
    return [string]$rows[0]
}
function Get-Groups([string]$sql) { return ,@(Invoke-MySqlRows $sql) }

$manifest = Get-Content (Join-Path $dataDir 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$mA = '920000001'; $mB = '920000002'
$c1 = '910000004'

$counts = [ordered]@{}
$counts['sys_user'] = [int](Get-Scalar 'SELECT COUNT(*) FROM sys_user')
$counts['cake_merchant'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_merchant')
$counts['cake_category'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_category')
$counts['cake_product'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_product')
$counts['cake_order'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_order')
$counts['cake_order_item'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_order_item')

$byStatus = @(Invoke-MySqlRows "SELECT CONCAT(status,'=',COUNT(*)) FROM cake_order GROUP BY status ORDER BY status")
$byType = @(Invoke-MySqlRows "SELECT CONCAT(order_type,'=',COUNT(*)) FROM cake_order GROUP BY order_type ORDER BY order_type")
$byMerchant = @(Invoke-MySqlRows "SELECT CONCAT(merchant_id,'=',COUNT(*)) FROM cake_order GROUP BY merchant_id ORDER BY merchant_id")
$byCustomer = @(Invoke-MySqlRows "SELECT CONCAT(user_id,'=',COUNT(*)) FROM cake_order GROUP BY user_id ORDER BY user_id")
$itemsPerOrder = @(Invoke-MySqlRows "SELECT CONCAT(c,'=',COUNT(*)) FROM (SELECT order_id,COUNT(*) c FROM cake_order_item GROUP BY order_id) t GROUP BY c ORDER BY c")
$completedByMonth = @(Invoke-MySqlRows "SELECT CONCAT(ym,'=',c) FROM (SELECT DATE_FORMAT(complete_time,'%Y-%m') ym, COUNT(*) c FROM cake_order WHERE status=3 GROUP BY ym) t ORDER BY ym")
$dbTime = Get-Scalar "SELECT CONCAT(DATE_FORMAT(NOW(3),'%Y-%m-%d %H:%i:%s.%f'),'|',@@global.time_zone,'|',@@session.time_zone)"
$createRange = Get-Scalar "SELECT CONCAT(DATE_FORMAT(MIN(create_time),'%Y-%m-%d %H:%i:%s.%f'),'|',DATE_FORMAT(MAX(create_time),'%Y-%m-%d %H:%i:%s.%f')) FROM cake_order"
$completeRange = Get-Scalar "SELECT CONCAT(DATE_FORMAT(MIN(complete_time),'%Y-%m-%d %H:%i:%s.%f'),'|',DATE_FORMAT(MAX(complete_time),'%Y-%m-%d %H:%i:%s.%f')) FROM cake_order WHERE status=3"
$boundaryRows = @(Invoke-MySqlRows "SELECT CONCAT(id,'|',order_no,'|',DATE_FORMAT(create_time,'%Y-%m-%d %H:%i:%s.%f'),'|',DATE_FORMAT(complete_time,'%Y-%m-%d %H:%i:%s.%f')) FROM cake_order WHERE id BETWEEN 950000001 AND 950000008 ORDER BY id")
$mismatchedTotals = [int](Get-Scalar "SELECT COUNT(*) FROM (SELECT o.id FROM cake_order o JOIN (SELECT order_id,SUM(subtotal) s FROM cake_order_item GROUP BY order_id) i ON i.order_id=o.id WHERE i.s<>o.total_amount) t")
$sumTotals = Get-Scalar "SELECT CONCAT((SELECT CAST(SUM(total_amount) AS CHAR) FROM cake_order),'|',(SELECT CAST(SUM(subtotal) AS CHAR) FROM cake_order_item))"
$status0Expired = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE status=0 AND expire_time<=NOW(3)")
$status3NoItems = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order o LEFT JOIN cake_order_item i ON i.order_id=o.id WHERE o.status=3 AND i.id IS NULL")
$badSnapshots = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order o JOIN cake_merchant m ON m.id=o.merchant_id WHERE o.merchant_name<>m.name")
$cnSpotChecks = [ordered]@{}
$cnSpotChecks['merchant_name_char7_hex'] = Get-Scalar "SELECT HEX(SUBSTRING(name,7,1)) FROM cake_merchant WHERE id=$mA"
$cnSpotChecks['merchant_name_char7_expected'] = 'E7949C'
$cnSpotChecks['user_nickname_char6_hex'] = Get-Scalar "SELECT HEX(SUBSTRING(nickname,6,1)) FROM sys_user WHERE id=910000002"
$cnSpotChecks['user_nickname_char6_expected'] = 'E59586'
$cnSpotChecks['product_name_char7_hex'] = Get-Scalar "SELECT HEX(SUBSTRING(name,7,1)) FROM cake_product WHERE id=940000001"
$cnSpotChecks['product_name_char7_expected'] = 'E59586'

# ---- fixed HTTP scenario expectations (query conditions are fixed by measure-api.mjs) ----
$rangeCreateStart = '2026-01-01 00:00:00.000'
$rangeCreateEnd = '2026-12-11 00:00:00.000'
$dayStart = '2025-12-15 00:00:00.000'
$dayEnd = '2026-12-11 00:00:00.000'
$monthStart = '2026-01-01 00:00:00.000'
$monthEnd = '2027-01-01 00:00:00.000'
$recentStart = '2026-11-01 00:00:00.000'
$recentEnd = '2027-01-01 00:00:00.000'

$api = [ordered]@{}
$api['07_default_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE merchant_id=$mA")
$api['07_status3_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE merchant_id=$mA AND status=3")
$api['07_range_status3_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE merchant_id=$mA AND status=3 AND create_time>='$rangeCreateStart' AND create_time<'$rangeCreateEnd'")
$api['42_default_total'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_order')
$api['42_merchant_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE merchant_id=$mA")
$api['42_range_status3_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE status=3 AND create_time>='$rangeCreateStart' AND create_time<'$rangeCreateEnd'")
$api['23_default_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE user_id=$c1")
$api['23_status3_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE user_id=$c1 AND status=3")
$api['09_day_order_count'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE merchant_id=$mA AND status=3 AND complete_time>='$dayStart' AND complete_time<'$dayEnd'")
$api['09_month_order_count'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE merchant_id=$mA AND status=3 AND complete_time>='$monthStart' AND complete_time<'$monthEnd'")
$api['44_day_order_count'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE status=3 AND complete_time>='$dayStart' AND complete_time<'$dayEnd'")
$api['44_month_order_count'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE status=3 AND complete_time>='$monthStart' AND complete_time<'$monthEnd'")
$api['44_merchant_month_order_count'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_order WHERE merchant_id=$mA AND status=3 AND complete_time>='$monthStart' AND complete_time<'$monthEnd'")
$api['32_hot_full_items'] = [Math]::Min(10, [int](Get-Scalar "SELECT COUNT(DISTINCT i.product_id) FROM cake_order o JOIN cake_order_item i ON i.order_id=o.id WHERE o.merchant_id=$mA AND o.status=3 AND o.complete_time>='$dayStart' AND o.complete_time<'$dayEnd'"))
$api['32_hot_recent_items'] = [Math]::Min(10, [int](Get-Scalar "SELECT COUNT(DISTINCT i.product_id) FROM cake_order o JOIN cake_order_item i ON i.order_id=o.id WHERE o.merchant_id=$mA AND o.status=3 AND o.complete_time>='$recentStart' AND o.complete_time<'$recentEnd'"))
$api['45_hot_full_items'] = [Math]::Min(10, [int](Get-Scalar "SELECT COUNT(DISTINCT i.product_id) FROM cake_order o JOIN cake_order_item i ON i.order_id=o.id WHERE o.status=3 AND o.complete_time>='$dayStart' AND o.complete_time<'$dayEnd'"))
$api['45_hot_merchant_full_items'] = [Math]::Min(10, [int](Get-Scalar "SELECT COUNT(DISTINCT i.product_id) FROM cake_order o JOIN cake_order_item i ON i.order_id=o.id WHERE o.merchant_id=$mA AND o.status=3 AND o.complete_time>='$dayStart' AND o.complete_time<'$dayEnd'"))
$api['27_detail_order_no'] = Get-Scalar 'SELECT order_no FROM cake_order WHERE id=950000001'
$api['27_detail_items'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_order_item WHERE order_id=950000001')
$api['27_detail_status'] = [int](Get-Scalar 'SELECT status FROM cake_order WHERE id=950000001')
$api['27_detail_total_amount'] = Get-Scalar 'SELECT CAST(total_amount AS CHAR) FROM cake_order WHERE id=950000001'
$api['04_merchant_products_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_product WHERE merchant_id=$mA")
$api['02_public_products_total'] = [int](Get-Scalar "SELECT COUNT(*) FROM cake_product WHERE merchant_id=$mA AND status=1")
$api['16_public_merchants_total'] = [int](Get-Scalar 'SELECT COUNT(*) FROM cake_merchant WHERE status=1')

$verification = [ordered]@{
    verifiedAt = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff zzz')
    verifiedAtUtc = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    database = $dbName
    mysqlEndpoint = "$($env:DB_HOST):$($env:DB_PORT)"
    sixTableCounts = $counts
    expectedTableCounts = $manifest.expectedTableCounts
    countsMatchManifest = (($counts['sys_user'] -eq [int]$manifest.expectedTableCounts.sys_user) -and ($counts['cake_merchant'] -eq [int]$manifest.expectedTableCounts.cake_merchant) -and ($counts['cake_category'] -eq [int]$manifest.expectedTableCounts.cake_category) -and ($counts['cake_product'] -eq [int]$manifest.expectedTableCounts.cake_product) -and ($counts['cake_order'] -eq [int]$manifest.expectedTableCounts.cake_order) -and ($counts['cake_order_item'] -eq [int]$manifest.expectedTableCounts.cake_order_item))
    distribution = [ordered]@{
        byStatus = $byStatus
        byOrderType = $byType
        byMerchant = $byMerchant
        byCustomer = $byCustomer
        itemsPerOrder = $itemsPerOrder
        completedByMonth = $completedByMonth
    }
    timeRanges = [ordered]@{
        databaseNowAndZone = $dbTime
        createTimeMinMax = $createRange
        completeTimeMinMax = $completeRange
        boundaryOrders = $boundaryRows
    }
    integrity = [ordered]@{
        orderTotalAmountVsItemSubtotalMismatchRows = $mismatchedTotals
        orderAmountSumVsItemSubtotalSum = $sumTotals
        completedOrdersWithoutItems = $status3NoItems
        orderMerchantNameSnapshotMismatch = $badSnapshots
        pendingPaymentExpiredAtVerifyTime = $status0Expired
        chineseUtf8SpotChecks = $cnSpotChecks
    }
    manifest = @{
        batch = $manifest.batch
        generatedAtShanghai = $manifest.generatedAtShanghai
        idRanges = $manifest.idRanges
        accounts = $manifest.accounts
        expectedDistribution = $manifest.expectedDistribution
    }
    apiExpectations = $api
}
$verificationJson = $verification | ConvertTo-Json -Depth 12
[System.IO.File]::WriteAllText((Join-Path $dataDir 'verification.json'), $verificationJson + "`n", (New-Object System.Text.UTF8Encoding($false)))
[System.IO.File]::WriteAllText((Join-Path $dataDir 'expectations.json'), (($api | ConvertTo-Json) + "`n"), (New-Object System.Text.UTF8Encoding($false)))

Write-Output '== six-table counts =='
$counts.GetEnumerator() | ForEach-Object { Write-Output ("{0}={1}" -f $_.Key, $_.Value) }
Write-Output ("countsMatchManifest={0}" -f $verification.countsMatchManifest)
Write-Output '== distribution =='
Write-Output ("byStatus: " + ($byStatus -join ','))
Write-Output ("byOrderType: " + ($byType -join ','))
Write-Output ("byMerchant: " + ($byMerchant -join ','))
Write-Output ("byCustomer: " + ($byCustomer -join ','))
Write-Output ("itemsPerOrder: " + ($itemsPerOrder -join ','))
Write-Output ("completedByMonth: " + ($completedByMonth -join ','))
Write-Output '== integrity =='
Write-Output ("totalAmountMismatchRows={0}; amountSums={1}; completedNoItems={2}; merchantSnapshotMismatch={3}; expiredPendingAtVerify={4}" -f $mismatchedTotals, $sumTotals, $status3NoItems, $badSnapshots, $status0Expired)
Write-Output ("createMinMax=" + $createRange)
Write-Output ("completeMinMax=" + $completeRange)
Write-Output '== api expectations =='
$api.GetEnumerator() | ForEach-Object { Write-Output ("{0}={1}" -f $_.Key, $_.Value) }
Write-Output "verification=OK -> $dataDir\verification.json, expectations.json"
