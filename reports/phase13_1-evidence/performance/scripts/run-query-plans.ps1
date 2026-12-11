#!/usr/bin/env pwsh
# Phase 13.1 NFR-01 read-only query plan capture (EXPLAIN only; no index/DDL change). ASCII-only script.
# Runs scripts/query-plans.sql through the mysql CLI (source) and stores the raw table output:
#   logs/query-plans-raw.txt, logs/query-plans.stderr.log
# DB connection parameters come from the Lead-provided isolated-instance env file
# (%TEMP%\cake-phase13_1-acceptance\env.ps1); credentials stay in the process environment only.
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File run-query-plans.ps1 [-EnvFile <path>]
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
$rawLog = Join-Path $logsDir 'query-plans-raw.txt'
$errLog = Join-Path $logsDir 'query-plans.stderr.log'
$sqlFile = (Join-Path $PSScriptRoot 'query-plans.sql').Replace('\', '/')
& $mysql -u $env:DB_USERNAME -h $env:DB_HOST -P $env:DB_PORT --default-character-set=utf8mb4 --database=$dbName -t -e "source $sqlFile" 1> $rawLog 2> $errLog
$code = $LASTEXITCODE
if ($code -ne 0) {
    if (Test-Path $errLog) { Get-Content $errLog -Raw | Write-Output }
    throw "query-plans.sql failed (exit $code)"
}
Write-Output ("query plans captured -> {0}" -f $rawLog)
Write-Output ("stderr -> {0}" -f $errLog)
