#!/usr/bin/env pwsh
# Phase 13.1 NFR-01 stop the dedicated 8082 backend started by this task. ASCII-only script.
# Safety: only stops the PID recorded in logs/8082.pid after verifying that the PID is a java process whose
# command line points at the expected backend JAR and that 127.0.0.1:8082 is owned by that same PID.
# Anything else is refused and reported (never stops an unrelated process).
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File stop-backend-8082.ps1
$ErrorActionPreference = 'Stop'
$perfDir = Split-Path -Parent $PSScriptRoot
$logsDir = Join-Path $perfDir 'logs'
$pidFile = Join-Path $logsDir '8082.pid'
$expectedJar = 'cake-order-platform-0.0.1-SNAPSHOT.jar'
if (-not (Test-Path $pidFile)) { Write-Output 'no 8082.pid found; nothing to stop'; exit 0 }
$backendPid = [int]((Get-Content $pidFile -Raw).Trim())
$process = Get-Process -Id $backendPid -ErrorAction SilentlyContinue
if ($null -eq $process) {
    Write-Output ("pid {0} is not running" -f $backendPid)
} else {
    $cim = Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $backendPid) -ErrorAction SilentlyContinue
    $commandLine = if ($null -ne $cim) { [string]$cim.CommandLine } else { '' }
    $jarMatch = $commandLine -like ("*{0}*" -f $expectedJar)
    Write-Output ("pid {0} process={1}" -f $backendPid, $process.ProcessName)
    Write-Output ("pid {0} commandLineMatchesBackendJar={1}" -f $backendPid, $jarMatch)
    if (-not ($process.ProcessName -eq 'java' -and $jarMatch)) {
        throw ("pid {0} is not the expected java backend process; refusing to stop it. commandLine=[{1}]" -f $backendPid, $commandLine)
    }
    $owners = @(Get-NetTCPConnection -LocalPort 8082 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
    Write-Output ("port 8082 owners before stop: {0}" -f ($owners -join ','))
    if ($owners.Count -gt 0 -and -not ($owners -contains $backendPid)) {
        throw ("127.0.0.1:8082 is owned by pid(s) {0}, not {1}; refusing to stop." -f ($owners -join ','), $backendPid)
    }
    Stop-Process -Id $backendPid -Force
    Start-Sleep -Milliseconds 1000
    $still = Get-Process -Id $backendPid -ErrorAction SilentlyContinue
    if ($null -ne $still) { throw ("failed to stop pid {0}" -f $backendPid) }
    Write-Output ("stopped pid {0}" -f $backendPid)
}
# Verify the listening port is gone / not owned by our java process.
$inUse = (Test-NetConnection -ComputerName 127.0.0.1 -Port 8082 -WarningAction SilentlyContinue).TcpTestSucceeded
Write-Output ("127.0.0.1:8082 listening: {0}" -f $inUse)
if ($inUse) {
    $owners = Get-NetTCPConnection -LocalPort 8082 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    Write-Output ("port 8082 owners: {0}" -f ($owners -join ','))
}
