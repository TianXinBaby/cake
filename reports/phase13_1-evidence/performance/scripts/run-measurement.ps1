#!/usr/bin/env pwsh
# Phase 13.1 NFR-01 measurement orchestration (ASCII-only script).
# - Snapshots the isolated DB row counts/status before and after the HTTP run to prove no data mutation.
# - Captures same-machine load/process evidence before and after the run.
# - Runs scripts/measure-api.mjs (requires PERF_*_PASS environment variables; passwords never stored here).
# DB connection parameters come from the Lead-provided isolated-instance env file
# (%TEMP%\cake-phase13_1-acceptance\env.ps1); credentials stay in the process environment only.
# Usage:
#   $env:PERF_ADMIN_PASS=...; $env:PERF_MERCHANT_PASS=...; $env:PERF_CUSTOMER_PASS=...
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File run-measurement.ps1 [-EnvFile <path>]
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
$logsDir = Join-Path $perfDir 'logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$mysqlArgs = @('-u', $env:DB_USERNAME, '-h', $env:DB_HOST, '-P', $env:DB_PORT,
    '--default-character-set=utf8mb4', "--database=$dbName")

foreach ($name in @('PERF_ADMIN_PASS', 'PERF_MERCHANT_PASS', 'PERF_CUSTOMER_PASS')) {
    if (-not (Test-Path Env:$name) -or [string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($name))) {
        throw "environment variable $name is required; do not write passwords to any file."
    }
}

function Invoke-MySqlRows([string[]]$arguments, [string]$context) {
    $stderrFile = [System.IO.Path]::GetTempFileName()
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $out = & $mysql @arguments 2> $stderrFile
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
    }
    $err = ''
    if (Test-Path $stderrFile) { $err = (Get-Content $stderrFile -Raw -ErrorAction SilentlyContinue); Remove-Item $stderrFile -ErrorAction SilentlyContinue }
    if ($code -ne 0) { throw "mysql failed ($context, exit $code): $err" }
    return @($out | Where-Object { $_ -ne $null })
}
function Get-DbSnapshot {
    $queries = [ordered]@{
        sixTableCounts = "SELECT CONCAT('sys_user=',(SELECT COUNT(*) FROM sys_user),' cake_merchant=',(SELECT COUNT(*) FROM cake_merchant),' cake_category=',(SELECT COUNT(*) FROM cake_category),' cake_product=',(SELECT COUNT(*) FROM cake_product),' cake_order=',(SELECT COUNT(*) FROM cake_order),' cake_order_item=',(SELECT COUNT(*) FROM cake_order_item))"
        byStatus = "SELECT CONCAT(status,'=',COUNT(*)) FROM cake_order GROUP BY status ORDER BY status"
        amountSum = "SELECT CAST(SUM(total_amount) AS CHAR) FROM cake_order"
        itemSubtotalSum = "SELECT CAST(SUM(subtotal) AS CHAR) FROM cake_order_item"
        completedCount = "SELECT COUNT(*) FROM cake_order WHERE status=3"
        pendingCount = "SELECT COUNT(*) FROM cake_order WHERE status=0"
    }
    $snapshot = [ordered]@{ capturedAt = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff zzz') }
    foreach ($key in $queries.Keys) {
        $rows = Invoke-MySqlRows ($mysqlArgs + @('-N', '-B', '-e', $queries[$key])) $key
        $snapshot[$key] = @($rows)
    }
    return $snapshot
}
function Get-LoadSnapshot([string]$label) {
    $lines = @()
    $lines += "capturedAt=$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff zzz')"
    $os = Get-CimInstance Win32_OperatingSystem
    $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
    $lines += "os=$($os.Caption) $($os.Version)"
    $lines += "cpu=$($cpu.Name) cores=$($cpu.NumberOfCores) logical=$($cpu.NumberOfLogicalProcessors) loadPercentage=$($cpu.LoadPercentage)"
    $lines += "memoryTotalKB=$($os.TotalVisibleMemorySize) memoryFreeKB=$($os.FreePhysicalMemory)"
    $lines += "ports: 8080=$((Test-NetConnection -ComputerName 127.0.0.1 -Port 8080 -WarningAction SilentlyContinue).TcpTestSucceeded) 8082=$((Test-NetConnection -ComputerName 127.0.0.1 -Port 8082 -WarningAction SilentlyContinue).TcpTestSucceeded) 5173=$((Test-NetConnection -ComputerName 127.0.0.1 -Port 5173 -WarningAction SilentlyContinue).TcpTestSucceeded) 3319=$((Test-NetConnection -ComputerName 127.0.0.1 -Port 3319 -WarningAction SilentlyContinue).TcpTestSucceeded)"
    $lines += 'process name,pid,cpuSeconds,workingSetMB,startTime'
    foreach ($processName in @('java', 'node', 'mysqld')) {
        Get-Process -Name $processName -ErrorAction SilentlyContinue | ForEach-Object {
            $startTime = ''
            try { $startTime = $_.StartTime.ToString('yyyy-MM-dd HH:mm:ss') } catch { $startTime = 'n/a' }
            $lines += ("{0},{1},{2:N1},{3:N1},{4}" -f $_.ProcessName, $_.Id, $_.CPU, ($_.WorkingSet64 / 1MB), $startTime)
        }
    }
    $lines += 'listening tcp ports (local):'
    Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
        Where-Object { $_.LocalPort -in @(8080, 8082, 5173, 3319) } |
        ForEach-Object { $lines += ("{0}:{1} owningPid={2}" -f $_.LocalAddress, $_.LocalPort, $_.OwningProcess) }
    $content = $lines -join "`n"
    Set-Content -Path (Join-Path $logsDir ("environment-{0}.txt" -f $label)) -Value $content -Encoding UTF8
    return $content
}

Write-Output '== environment before measurement =='
Get-LoadSnapshot 'before-measurement' | Write-Output
$before = Get-DbSnapshot
[System.IO.File]::WriteAllText((Join-Path $logsDir 'db-snapshot-before.json'), (($before | ConvertTo-Json -Depth 4) + "`n"), (New-Object System.Text.UTF8Encoding($false)))

Write-Output '== run HTTP measurement =='
$nodeExit = 0
$previous = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
    & node (Join-Path $PSScriptRoot 'measure-api.mjs')
    $nodeExit = $LASTEXITCODE
} finally {
    $ErrorActionPreference = $previous
}

Write-Output '== environment after measurement =='
Get-LoadSnapshot 'after-measurement' | Write-Output
$after = Get-DbSnapshot
[System.IO.File]::WriteAllText((Join-Path $logsDir 'db-snapshot-after.json'), (($after | ConvertTo-Json -Depth 4) + "`n"), (New-Object System.Text.UTF8Encoding($false)))

$comparable = @('sixTableCounts', 'byStatus', 'amountSum', 'itemSubtotalSum', 'completedCount', 'pendingCount')
$differences = @()
foreach ($key in $comparable) {
    if (($before[$key] -join '|') -ne ($after[$key] -join '|')) {
        $differences += ("{0}: before=[{1}] after=[{2}]" -f $key, ($before[$key] -join '|'), ($after[$key] -join '|'))
    }
}
$verification = [ordered]@{
    before = $before
    after = $after
    comparedKeys = $comparable
    unchanged = ($differences.Count -eq 0)
    differences = $differences
    measurementNodeExitCode = $nodeExit
}
[System.IO.File]::WriteAllText((Join-Path $logsDir 'db-during-measurement-verification.json'), (($verification | ConvertTo-Json -Depth 5) + "`n"), (New-Object System.Text.UTF8Encoding($false)))
Write-Output ("dataset unchanged during measurement: {0}" -f $verification.unchanged)
foreach ($difference in $differences) { Write-Output $difference }
Write-Output ("measurement node exit code: {0}" -f $nodeExit)
if ($nodeExit -ne 0) { exit $nodeExit }
if (-not $verification.unchanged) { throw 'dataset changed during measurement; results are not trustworthy.' }
