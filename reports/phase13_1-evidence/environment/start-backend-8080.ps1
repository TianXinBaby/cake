# Phase 13.1 start the FINAL backend jar on 127.0.0.1:8080 (dev profile, isolated DB 3319).
# ASCII-only script. Secrets (JWT secret, DB password) come from the Lead temp env file and are
# injected into the child process environment only; they are never written to logs or evidence.
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File start-backend-8080.ps1
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$RepoRoot = 'D:\study\cake'
$Evidence = Join-Path $RepoRoot 'reports\phase13_1-evidence\environment'
$EnvFile = Join-Path $env:TEMP 'cake-phase13_1-acceptance\env.ps1'
$Jar = Join-Path $RepoRoot 'backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar'
$Java = 'D:\study\jdk18\bin\java.exe'
$Port = 8080

New-Item -ItemType Directory -Force -Path $Evidence | Out-Null
if (-not (Test-Path $EnvFile)) { throw "isolated env file not found: $EnvFile" }
if (-not (Test-Path $Jar)) { throw "final jar not found: $Jar" }
$inUse = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $Port }
if ($inUse) { throw "port $Port is already in use (PID $($inUse.OwningProcess)); refusing to replace an unknown process" }

. $EnvFile
$env:SPRING_PROFILES_ACTIVE = 'dev'
$env:SERVER_PORT = "$Port"
$env:SERVER_ADDRESS = '127.0.0.1'
$env:JAVA_HOME = 'D:\study\jdk18'

$outLog = Join-Path $Evidence 'backend-8080.out.log'
$errLog = Join-Path $Evidence 'backend-8080.err.log'
$process = Start-Process -FilePath $Java -ArgumentList @('-jar', $Jar) -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $outLog -RedirectStandardError $errLog
Set-Content -Path (Join-Path $Evidence 'backend-8080.pid') -Value $process.Id -Encoding ASCII
Write-Output "started jar pid=$($process.Id)"

$deadline = (Get-Date).AddSeconds(150)
$ready = $false
$startedAt = Get-Date
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 1500
    if ($process.HasExited) { throw "backend exited early: $($process.ExitCode); see $errLog" }
    try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/api/merchants?page=1&size=10" -UseBasicParsing -TimeoutSec 5
        if ($r.StatusCode -eq 200) { $ready = $true; break }
    } catch { }
}
if (-not $ready) { throw "backend not ready within 150 s; see $errLog" }
$readyAfter = [Math]::Round(((Get-Date) - $startedAt).TotalSeconds, 1)
$meta = @(
    "PID=$($process.Id)",
    "startedAt=$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff zzz')",
    "readyAfterSeconds=$readyAfter",
    "SERVER_ADDRESS=127.0.0.1",
    "SERVER_PORT=$Port",
    "SPRING_PROFILES_ACTIVE=dev",
    "DB_HOST=$($env:DB_HOST)",
    "DB_PORT=$($env:DB_PORT)",
    "DB_NAME=$($env:DB_NAME)",
    "JAVA_HOME=$($env:JAVA_HOME)",
    "JAR=$Jar",
    "JAR_SHA256=$((Get-FileHash -LiteralPath $Jar -Algorithm SHA256).Hash)",
    "stdoutLog=$outLog",
    "stderrLog=$errLog"
)
Set-Content -Path (Join-Path $Evidence 'backend-8080-info.txt') -Value $meta -Encoding ASCII
Write-Output ("ready after {0}s: GET /api/merchants -> HTTP 200" -f $readyAfter)
