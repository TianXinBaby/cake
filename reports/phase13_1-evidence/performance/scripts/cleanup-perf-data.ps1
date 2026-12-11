#!/usr/bin/env pwsh
# Phase 13.1 NFR-01 perf dataset cleanup (ASCII-only script to stay PS 5.1 safe).
# Deletes ONLY this batch (P13B1) rows located by fixed ID ranges plus prefixes, then verifies all six tables.
# DB connection parameters come from the Lead-provided isolated-instance env file
# (%TEMP%\cake-phase13_1-acceptance\env.ps1); credentials stay in the process environment only.
# The throwaway isolated MySQL instance also allows root with an empty password (non-secret; see cleanup.md).
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File cleanup-perf-data.ps1 [-EnvFile <path>]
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
$logDir = Join-Path $perfDir 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$cleanupLog = Join-Path $logDir 'cleanup.log'
$mysqlArgs = @('-u', $env:DB_USERNAME, '-h', $env:DB_HOST, '-P', $env:DB_PORT,
    '--default-character-set=utf8mb4', "--database=$dbName")
$mysqlArgsNoDb = @('-u', $env:DB_USERNAME, '-h', $env:DB_HOST, '-P', $env:DB_PORT,
    '--default-character-set=utf8mb4')

function Invoke-MySql([string[]]$arguments, [string]$context) {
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
    if ($err) { Add-Content -Path $cleanupLog -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $err.Trim()) -Encoding UTF8 }
    if ($code -ne 0) { throw "mysql failed ($context, exit $code): $err" }
    return $out
}
function Invoke-Sql([string]$sql) { return Invoke-MySql ($mysqlArgs + @('-N', '-B', '-e', $sql)) $sql }
function Get-Counts {
    return (Invoke-Sql "SELECT CONCAT('sys_user=',(SELECT COUNT(*) FROM sys_user),' cake_merchant=',(SELECT COUNT(*) FROM cake_merchant),' cake_category=',(SELECT COUNT(*) FROM cake_category),' cake_product=',(SELECT COUNT(*) FROM cake_product),' cake_order=',(SELECT COUNT(*) FROM cake_order),' cake_order_item=',(SELECT COUNT(*) FROM cake_order_item));" | Select-Object -First 1)
}
function Get-DbExists([string]$name) {
    $v = Invoke-MySql ($mysqlArgsNoDb + @('-N', '-B', '-e', "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='$name';")) "check database"
    return (($v | Select-Object -First 1) -eq '1')
}

$db = $dbName
if (-not (Get-DbExists $db)) {
    Write-Output "target database $db does not exist; nothing to clean"
    exit 0
}

Write-Output "== six-table counts before cleanup =="
Get-Counts | Write-Output

# RESTRICT-safe delete order: items -> orders -> products -> categories -> merchants -> accounts.
$statements = @(
    "DELETE FROM cake_order_item WHERE order_id BETWEEN 950000001 AND 950010000",
    "DELETE FROM cake_order WHERE id BETWEEN 950000001 AND 950010000 AND order_no LIKE 'P13B1%'",
    "DELETE FROM cake_product WHERE id BETWEEN 940000001 AND 940000032 AND name LIKE 'P13B1-%'",
    "DELETE FROM cake_category WHERE id BETWEEN 930000001 AND 930000008 AND name LIKE 'P13B1-%'",
    "DELETE FROM cake_merchant WHERE id BETWEEN 920000001 AND 920000002 AND name LIKE 'P13B1-%'",
    "DELETE FROM sys_user WHERE id BETWEEN 910000001 AND 910000006 AND phone LIKE '1395000%'"
)
foreach ($sql in $statements) {
    $out = Invoke-Sql "$sql; SELECT ROW_COUNT();"
    $affected = (($out | Where-Object { $_ -ne $null }) | Select-Object -Last 1)
    Write-Output ("deleted rows: {0}  <- {1}" -f $affected, $sql)
}

Write-Output "== six-table counts after cleanup =="
$after = Get-Counts
$after | Write-Output
if ($after -ne 'sys_user=0 cake_merchant=0 cake_category=0 cake_product=0 cake_order=0 cake_order_item=0') {
    throw "six tables did not return to zero; check retained reasons: $after"
}
Write-Output "cleanup=OK all six tables are 0"
