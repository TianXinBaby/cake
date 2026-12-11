# Phase 13.1 production-profile documentation closure verification (ASCII-only script).
# ------------------------------------------------------------------------------------
# Purpose: start the FINAL jar with the real "prod" profile and prove, on a real HTTP
#          server, that the API documentation and debug entry points are closed by default
#          (springdoc api-docs/swagger-ui disabled, knife4j production guard on), while the
#          ordinary business API still works.
# Isolation: only 127.0.0.1:8081 on this machine; databases remain the isolated temporary
#            127.0.0.1:3319 instance; the 3306 development database is never contacted.
#            The prod datasource URL is overridden to sslMode=PREFERRED ONLY so the isolated
#            temporary MySQL (self-signed CA) can be reached for the readiness/login probes;
#            all documentation-closure switches come from application-prod.yml unchanged.
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File verify-prod-docs-closed.ps1
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$RepoRoot = 'D:\study\cake'
$Evidence = Join-Path $RepoRoot 'reports\phase13_1-evidence\environment'
$EnvFile = Join-Path $env:TEMP 'cake-phase13_1-acceptance\env.ps1'
$Jar = Join-Path $RepoRoot 'backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar'
$Java = 'D:\study\jdk18\bin\java.exe'
$Port = 8081
$Base = "http://127.0.0.1:$Port"

New-Item -ItemType Directory -Force -Path $Evidence | Out-Null
$logPath = Join-Path $Evidence 'prod-closure-http.json'

if (-not (Test-Path $EnvFile)) { throw "isolated env file not found: $EnvFile" }
if (-not (Test-Path $Jar)) { throw "final jar not found: $Jar" }
if (-not (Test-Path $Java)) { throw "JDK 18 not found: $Java" }
$inUse = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $Port }
if ($inUse) { throw "port $Port is already in use; refusing to start" }

. $EnvFile
$env:SPRING_PROFILES_ACTIVE = 'prod'
$env:SERVER_PORT = "$Port"
$env:SERVER_ADDRESS = '127.0.0.1'
$env:JAVA_HOME = 'D:\study\jdk18'
# Preserve prod settings; override only JDBC TLS mode for the isolated self-signed temporary instance.
$env:SPRING_DATASOURCE_URL = "jdbc:mysql://127.0.0.1:3319/$($env:DB_NAME)?characterEncoding=UTF-8&connectionTimeZone=%2B08:00&forceConnectionTimeZoneToSession=true&preserveInstants=true&sslMode=PREFERRED&allowPublicKeyRetrieval=false&connectTimeout=3000&socketTimeout=5000"

$outLog = Join-Path $Evidence 'prod-closure-app.out.log'
$errLog = Join-Path $Evidence 'prod-closure-app.err.log'
$arguments = @('-jar', $Jar)
$process = Start-Process -FilePath $Java -ArgumentList $arguments -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $outLog -RedirectStandardError $errLog
Set-Content -Path (Join-Path $Evidence 'prod-closure-app.pid') -Value $process.Id -Encoding ASCII
Write-Output "started prod-profile app pid=$($process.Id) on $Base"

function Invoke-Probe([string]$Name, [string]$Method, [string]$Path, [hashtable]$Headers = @{}, [string]$Body = $null) {
    $result = [ordered]@{
        name = $Name; method = $Method; path = $Path
        status = $null; contentType = $null; bodyLength = 0; bodyPreview = $null
        error = $null
    }
    $url = "$Base$Path"
    try {
        $params = @{ Uri = $url; Method = $Method; UseBasicParsing = $true; TimeoutSec = 20
                     MaximumRedirection = 0 }
        if ($Headers.Count -gt 0) { $params.Headers = $Headers }
        if ($Body) { $params.Body = $Body; $params.ContentType = 'application/json' }
        $resp = Invoke-WebRequest @params
        $result.status = [int]$resp.StatusCode
        $result.contentType = [string]$resp.Headers['Content-Type']
        $text = [string]$resp.Content
        $result.bodyLength = $text.Length
        $result.bodyPreview = if ($text.Length -gt 400) { $text.Substring(0, 400) } else { $text }
    } catch {
        $response = $_.Exception.Response
        if ($response) {
            $result.status = [int]$response.StatusCode
            try { $result.contentType = [string]$response.ContentType } catch { }
            try {
                $stream = $response.GetResponseStream()
                $reader = New-Object System.IO.StreamReader($stream)
                $text = $reader.ReadToEnd()
                $reader.Close()
                $result.bodyLength = $text.Length
                $result.bodyPreview = if ($text.Length -gt 400) { $text.Substring(0, 400) } else { $text }
            } catch { }
        } else {
            $result.error = $_.Exception.Message
        }
    }
    Write-Output ("{0} {1} -> {2}" -f $Method, $Path, $result.status)
    return $result
}

$results = [ordered]@{ startedAt = (Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK'); profile = 'prod'; baseUrl = $Base; probes = @() }
try {
    $ready = $false
    $deadline = (Get-Date).AddSeconds(150)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 1500
        if ($process.HasExited) { throw "prod app exited early: $($process.ExitCode); see $errLog" }
        try {
            $r = Invoke-WebRequest -Uri "$Base/api/merchants?page=1&size=10" -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -eq 200) { $ready = $true; break }
        } catch { }
    }
    if (-not $ready) { throw "prod app not ready within 150 s; see $errLog" }
    $results.ready = $true

    $results.probes += Invoke-Probe -Name 'doc.html (anonymous)' -Method 'GET' -Path '/doc.html'
    $results.probes += Invoke-Probe -Name 'v3/api-docs (anonymous)' -Method 'GET' -Path '/v3/api-docs'
    $results.probes += Invoke-Probe -Name 'v3/api-docs/swagger-config (anonymous)' -Method 'GET' -Path '/v3/api-docs/swagger-config'
    $results.probes += Invoke-Probe -Name 'swagger-ui/index.html (anonymous)' -Method 'GET' -Path '/swagger-ui/index.html'
    $results.probes += Invoke-Probe -Name 'knife4j/config (anonymous)' -Method 'GET' -Path '/knife4j/config'
    $results.probes += Invoke-Probe -Name 'business api anonymous (merchants)' -Method 'GET' -Path '/api/merchants?page=1&size=10'
    $results.probes += Invoke-Probe -Name 'business api anonymous (products)' -Method 'GET' -Path '/api/products?merchantId=1&page=1&size=10'

    $loginBody = (@{ username = '13800000000'; password = $env:PROD_ADMIN_PASSWORD } | ConvertTo-Json -Compress)
    $login = Invoke-Probe -Name 'admin login' -Method 'POST' -Path '/api/auth/login' -Body $loginBody
    $results.probes += $login
    $token = $null
    if ($login.status -eq 200) {
        try { $token = ($login.bodyPreview | ConvertFrom-Json).data.token } catch { }
        if (-not $token) {
            # bodyPreview is truncated; re-read full body via a direct login call.
            $full = Invoke-RestMethod -Uri "$Base/api/auth/login" -Method POST -ContentType 'application/json' -Body $loginBody -TimeoutSec 20
            $token = $full.data.token
        }
    }
    $results.loginSucceeded = [bool]$token
    if ($token) {
        $authHeaders = @{ Authorization = "Bearer $token" }
        $results.probes += Invoke-Probe -Name 'doc.html (authenticated ADMIN)' -Method 'GET' -Path '/doc.html' -Headers $authHeaders
        $results.probes += Invoke-Probe -Name 'v3/api-docs (authenticated ADMIN)' -Method 'GET' -Path '/v3/api-docs' -Headers $authHeaders
        $results.probes += Invoke-Probe -Name 'admin api (authenticated ADMIN)' -Method 'GET' -Path '/api/admin/merchants?page=1&size=10' -Headers $authHeaders
    }
    $results.conclusion = 'completed'
} catch {
    $results.error = $_.Exception.Message
    $results.conclusion = 'failed'
} finally {
    if (-not $process.HasExited) {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    $results.appExited = $process.HasExited
    $results.stoppedAt = (Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK')
    $results | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $logPath -Encoding UTF8
    Write-Output "evidence written: $logPath"
    $listener = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $Port }
    Write-Output ("port {0} listening after stop: {1}" -f $Port, [bool]$listener)
}
