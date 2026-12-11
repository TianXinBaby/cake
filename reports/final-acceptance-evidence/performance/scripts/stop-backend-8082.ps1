#!/usr/bin/env pwsh
# Phase 13 NFR-01 stop the dedicated 8082 backend started by this task. ASCII-only script.
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File stop-backend-8082.ps1
$ErrorActionPreference = 'Stop'
$perfDir = Split-Path -Parent $PSScriptRoot
$logsDir = Join-Path $perfDir 'logs'
$pidFile = Join-Path $logsDir '8082.pid'
if (-not (Test-Path $pidFile)) { Write-Output 'no 8082.pid found; nothing to stop'; exit 0 }
$backendPid = [int]((Get-Content $pidFile -Raw).Trim())
$process = Get-Process -Id $backendPid -ErrorAction SilentlyContinue
if ($null -eq $process) {
    Write-Output ("pid {0} is not running" -f $backendPid)
} else {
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
