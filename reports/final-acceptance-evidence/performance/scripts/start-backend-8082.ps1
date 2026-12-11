#!/usr/bin/env pwsh
# Phase 13 NFR-01 dedicated second backend instance on 127.0.0.1:8082 (ASCII-only script).
# - Uses the Lead-provided isolated MySQL env file (127.0.0.1:3319) and overrides DB_NAME to the perf database.
# - Timeout scan is disabled via documented Spring property overrides so background order cancellation
#   cannot mutate the synthetic pending-payment rows during measurement (recorded in environment.md).
# - Generates a random 32-byte Base64 JWT secret in memory only; never written to disk or evidence.
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File start-backend-8082.ps1 [-EnvFile <path>]
param(
    [string]$EnvFile = (Join-Path $env:TEMP 'cake-phase13-acceptance\db.env.ps1')
)
$ErrorActionPreference = 'Stop'
$perfDir = Split-Path -Parent $PSScriptRoot
$logsDir = Join-Path $perfDir 'logs'
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$java = 'D:\study\jdk18\bin\java.exe'
$jar = 'D:\study\cake\backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar'
$outLog = Join-Path $logsDir '8082-backend.out.log'
$errLog = Join-Path $logsDir '8082-backend.err.log'
$pidFile = Join-Path $logsDir '8082.pid'
$envMeta = Join-Path $logsDir '8082-start-info.txt'

if (-not (Test-Path $EnvFile)) { throw "isolated DB env file not found: $EnvFile" }
if (-not (Test-Path $java)) { throw "JDK 18 not found: $java" }
if (-not (Test-Path $jar)) { throw "backend jar not found: $jar" }
$inUse = (Test-NetConnection -ComputerName 127.0.0.1 -Port 8082 -WarningAction SilentlyContinue).TcpTestSucceeded
if ($inUse) { throw '127.0.0.1:8082 is already in use; refusing to start a second instance.' }

# Load isolated MySQL credentials (local temp instances only) and point this process at the dedicated perf DB.
. $EnvFile
$env:DB_NAME = 'cake_order_system_phase13_perf'
$env:DB_TEST_NAME = 'cake_order_system_phase13_perf'
$env:SERVER_PORT = '8082'
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SPRING_PROFILES_ACTIVE = 'dev'
$env:JAVA_HOME = 'D:\study\jdk18'
# Random 32-byte Base64 JWT secret, kept only in this process environment.
$secretBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($secretBytes)
$rng.Dispose()
$env:JWT_SECRET_BASE64 = [Convert]::ToBase64String($secretBytes)

$arguments = @(
    '-jar', $jar,
    '--cake.order.timeout-initial-delay-ms=3600000',
    '--cake.order.timeout-scan-ms=3600000'
)
$process = Start-Process -FilePath $java -ArgumentList $arguments -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $outLog -RedirectStandardError $errLog
Set-Content -Path $pidFile -Value $process.Id -Encoding ASCII
$meta = @(
    "PID=$($process.Id)",
    "startedAt=$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff zzz')",
    "SERVER_ADDRESS=$($env:SERVER_ADDRESS)",
    "SERVER_PORT=$($env:SERVER_PORT)",
    "SPRING_PROFILES_ACTIVE=$($env:SPRING_PROFILES_ACTIVE)",
    "DB_HOST=$($env:DB_HOST)",
    "DB_PORT=$($env:DB_PORT)",
    "DB_NAME=$($env:DB_NAME)",
    "JAVA_HOME=$($env:JAVA_HOME)",
    "JAVA_EXE=$java",
    "JAR=$jar",
    "TIMEOUT_SCAN_OVERRIDE=cake.order.timeout-initial-delay-ms=3600000,cake.order.timeout-scan-ms=3600000",
    "stdoutLog=$outLog",
    "stderrLog=$errLog"
)
Set-Content -Path $envMeta -Value $meta -Encoding ASCII
Write-Output ("started pid={0}" -f $process.Id)

# Readiness probe: public GET /api/merchants until HTTP 200 (up to 120 s).
$deadline = (Get-Date).AddSeconds(120)
$ready = $false
$readyAfterSeconds = $null
$startedAt = Get-Date
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 1500
    if ($process.HasExited) { throw "backend exited early with code $($process.ExitCode); see $errLog / $outLog" }
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:8082/api/merchants?page=1&size=10' -UseBasicParsing -TimeoutSec 5
        if ($response.StatusCode -eq 200) { $ready = $true; $readyAfterSeconds = [Math]::Round(((Get-Date) - $startedAt).TotalSeconds, 1); break }
    } catch {
        # not ready yet
    }
}
if (-not $ready) { throw "backend did not become ready within 120 s; see $errLog" }
Add-Content -Path $envMeta -Value "readyAfterSeconds=$readyAfterSeconds" -Encoding ASCII
Write-Output 'ready: GET http://127.0.0.1:8082/api/merchants -> HTTP 200'
Write-Output ("ready after {0}s; logs: {1} | {2}" -f $readyAfterSeconds, $outLog, $errLog)
