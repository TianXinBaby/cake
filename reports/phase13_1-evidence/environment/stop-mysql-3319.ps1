# Phase 13.1 隔离 MySQL 8.0.19 临时实例停止/清理脚本（只作用于本机临时实例 127.0.0.1:3319）
# ---------------------------------------------------------------------------
# 行为：
#   1. 通过 127.0.0.1:3319 正常 shutdown 本脚本创建的临时 mysqld（root 空密码，仅临时实例）；
#   2. 校验 3319 端口关闭；
#   3. 仅当 -RemoveData 显式传入时，删除 %TEMP%\cake-phase13_1-acceptance（清理临时数据与凭据）；
# 安全：不触碰 3306 开发库、不停止系统 MySQL80 服务、不删除其他目录。
# 用法：powershell.exe -NoProfile -ExecutionPolicy Bypass -File <本脚本> [-RemoveData]

param(
    [switch]$RemoveData
)

$ErrorActionPreference = 'Stop'
$BaseDir   = 'C:\Program Files\MySQL\MySQL Server 8.0'
$mysqladmin = Join-Path $BaseDir 'bin\mysqladmin.exe'
$mysqlExe   = Join-Path $BaseDir 'bin\mysql.exe'
$CmdExe     = Join-Path $env:SystemRoot 'System32\cmd.exe'
$Root       = Join-Path $env:TEMP 'cake-phase13_1-acceptance'
$Port       = 3319
$Evidence   = 'D:\study\cake\reports\phase13_1-evidence\environment'

function Log([string]$Message) {
    $line = "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-ddTHH:mm:ss'), $Message
    Write-Host $line
    Add-Content -LiteralPath (Join-Path $Evidence 'stop-console.log') -Value $line -Encoding UTF8
}

$listener = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $Port }
if (-not $listener) {
    Log "3319 无监听，无需 shutdown"
} else {
    & $CmdExe /c "`"$mysqladmin`" -u root --skip-password -h 127.0.0.1 -P $Port --protocol=TCP shutdown > NUL 2>&1"
    Log "mysqladmin shutdown 退出码：$LASTEXITCODE"
    Start-Sleep -Seconds 3
    $still = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $Port }
    if ($still) {
        Log "警告：3319 仍在监听（PID $($still.OwningProcess)）。未强制 kill，请人工确认。"
    } else {
        Log "3319 已关闭"
    }
}

if ($RemoveData) {
    if (Test-Path -LiteralPath $Root) {
        $resolved = (Resolve-Path -LiteralPath $Root).Path
        if ($resolved -eq (Join-Path $env:TEMP 'cake-phase13_1-acceptance')) {
            Remove-Item -LiteralPath $resolved -Recurse -Force
            Log "已删除临时目录：$resolved（含临时数据与凭据文件）"
        } else {
            Log "路径校验不通过，拒绝删除：$resolved"
        }
    } else {
        Log "临时目录不存在，无需删除"
    }
} else {
    Log "保留临时目录（未传 -RemoveData）：$Root"
}
