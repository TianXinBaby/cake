#!/usr/bin/env pwsh
# Phase 13.1 NFR-01 perf dataset import (ASCII-only script to stay PS 5.1 safe).
# Bulk INSERT through the mysql CLI only: no HTTP, no 3306 connection.
# DB connection parameters come from the Lead-provided isolated-instance env file
# (%TEMP%\cake-phase13_1-acceptance\env.ps1); credentials stay in the process environment only.
# The throwaway isolated MySQL instance also allows root with an empty password (non-secret; see dataset.md).
# Precondition: cake_order_system_phase13_1_perf must be empty (checked before import).
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File import-perf-data.ps1 [-EnvFile <path>]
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
$importLog = Join-Path $logDir 'import.log'
$manifestPath = Join-Path $dataDir 'manifest.json'
$mysqlArgs = @('-u', $env:DB_USERNAME, '-h', $env:DB_HOST, '-P', $env:DB_PORT,
    '--default-character-set=utf8mb4', "--database=$dbName")

# stderr is captured per mysql call; failures are detected through exit codes.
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
    if ($err) { Add-Content -Path $importLog -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $err.Trim()) -Encoding UTF8 }
    if ($code -ne 0) { throw "mysql failed ($context, exit $code): $err" }
    return $out
}
function Invoke-MySqlFile([string]$file) {
    $nativePath = (Resolve-Path $file).Path.Replace('\', '/')
    Invoke-MySql ($mysqlArgs + @('-e', "source $nativePath")) "source $file" | Out-Null
}
function Invoke-SqlScalar([string]$sql) {
    $out = Invoke-MySql ($mysqlArgs + @('-N', '-B', '-e', $sql)) $sql
    return (($out | Where-Object { $_ -ne $null }) | Select-Object -First 1)
}

$manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
Write-Output "== pre-import empty check =="
$emptyCheck = Invoke-SqlScalar "SELECT CONCAT((SELECT COUNT(*) FROM sys_user),',',(SELECT COUNT(*) FROM cake_merchant),',',(SELECT COUNT(*) FROM cake_category),',',(SELECT COUNT(*) FROM cake_product),',',(SELECT COUNT(*) FROM cake_order),',',(SELECT COUNT(*) FROM cake_order_item));"
if ($emptyCheck -ne '0,0,0,0,0,0') { throw "target database is not empty ($emptyCheck); refusing to import. Only allowed on an empty $dbName." }
Write-Output "empty=OK ($emptyCheck)"

$sw = [System.Diagnostics.Stopwatch]::StartNew()
Write-Output "== import static dimension rows =="
Invoke-MySqlFile (Join-Path $dataDir 'static-data.sql')
Write-Output "static-data.sql imported"

Write-Output "== import order/item batches ($($manifest.batchFiles.Count) batches) =="
foreach ($rel in $manifest.batchFiles) {
    $file = Join-Path $perfDir $rel
    Invoke-MySqlFile $file
    Write-Output ("imported {0}" -f (Split-Path -Leaf $file))
}
$sw.Stop()
Write-Output ("== import finished in {0:N2}s ==" -f $sw.Elapsed.TotalSeconds)

Write-Output "== post-import row counts =="
$counts = Invoke-SqlScalar "SELECT CONCAT('sys_user=',(SELECT COUNT(*) FROM sys_user),' cake_merchant=',(SELECT COUNT(*) FROM cake_merchant),' cake_category=',(SELECT COUNT(*) FROM cake_category),' cake_product=',(SELECT COUNT(*) FROM cake_product),' cake_order=',(SELECT COUNT(*) FROM cake_order),' cake_order_item=',(SELECT COUNT(*) FROM cake_order_item));"
Write-Output $counts
