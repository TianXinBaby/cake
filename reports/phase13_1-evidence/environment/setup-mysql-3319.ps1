# Phase 13.1 隔离 MySQL 8.0.19 临时实例初始化脚本（仅本机 127.0.0.1:3319）
# ---------------------------------------------------------------------------
# 目的：为 Phase 13.1（Knife4j/OpenAPI 集成后最终闭环验收）重建隔离 MySQL 临时实例与三个临时库，
#       完全不接触开发库 127.0.0.1:3306/cake_order_system。
# 依据：reports/final-acceptance-evidence/environment/environment-baseline.md 的上一轮隔离方案。
# 用法（项目根目录）：
#   cmd /c "powershell.exe -NoProfile -ExecutionPolicy Bypass -File <本脚本> > setup-console.log 2>&1"
# 产物：%TEMP%\cake-phase13_1-acceptance\ 下的 data / 日志 / env.ps1（凭据只存在临时目录，不进入仓库）
# 安全：本脚本不写入仓库任何明文密码；env.ps1 位于系统 TEMP，由收尾流程删除。
# 注意：只创建临时实例和临时库，不修改 database/** 原始 SQL（占位符仅在内存替换）。

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$BaseDir   = 'C:\Program Files\MySQL\MySQL Server 8.0'
$MysqldExe = Join-Path $BaseDir 'bin\mysqld.exe'
$MysqlExe  = Join-Path $BaseDir 'bin\mysql.exe'
$CmdExe    = Join-Path $env:SystemRoot 'System32\cmd.exe'
$Root      = Join-Path $env:TEMP 'cake-phase13_1-acceptance'
$DataDir   = Join-Path $Root 'data'
$RepoRoot  = 'D:\study\cake'

$Port      = 3319
$Collation = 'utf8mb4_0900_as_cs'
$Dbs = @(
    'cake_order_system_phase13_1_test',
    'cake_order_system_phase13_1_mysql_test',
    'cake_order_system_phase13_1_perf'
)

function Write-Log([string]$Message) {
    $line = "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-ddTHH:mm:ss'), $Message
    Write-Host $line
    Add-Content -LiteralPath (Join-Path $Root 'setup.log') -Value $line -Encoding UTF8
}

function Assert-Path([string]$Path, [string]$What) {
    if (-not (Test-Path -LiteralPath $Path)) { throw "缺少$What：$Path" }
}

# 用 cmd 重定向执行 mysql 客户端（Windows PowerShell 5.1 下 Start-Process -RedirectStandardInput 会挂起，
# 故统一使用 cmd /c 文件重定向，字节原样传递，中文 UTF-8 不被控制台代码页破坏）。
function Invoke-MysqlFile([string]$Database, [string]$SqlFile) {
    $outFile = Join-Path $Root 'mysql-out.log'
    $errFile = Join-Path $Root 'mysql-err.log'
    $dbArg = ''
    if ($Database) { $dbArg = " `"$Database`"" }
    $command = "`"$MysqlExe`" -u root --skip-password -h 127.0.0.1 -P $Port --protocol=TCP --default-character-set=utf8mb4 --binary-mode$dbArg < `"$SqlFile`" > `"$outFile`" 2> `"$errFile`""
    & $CmdExe /c $command
    if ($LASTEXITCODE -ne 0) {
        $err = Get-Content -LiteralPath $errFile -Raw -ErrorAction SilentlyContinue
        throw "mysql 执行失败（exit $LASTEXITCODE）：$SqlFile`n$err"
    }
}

function Invoke-MysqlSql([string]$Database, [string]$Sql) {
    $tmp = Join-Path $Root 'tmp-command.sql'
    [System.IO.File]::WriteAllText($tmp, $Sql, (New-Object System.Text.UTF8Encoding($false)))
    Invoke-MysqlFile $Database $tmp
}

function Invoke-MysqlScalar([string]$Sql) {
    $tmp = Join-Path $Root 'tmp-scalar.sql'
    $outFile = Join-Path $Root 'mysql-scalar.log'
    $errFile = Join-Path $Root 'mysql-err.log'
    [System.IO.File]::WriteAllText($tmp, $Sql, (New-Object System.Text.UTF8Encoding($false)))
    $command = "`"$MysqlExe`" -u root --skip-password -h 127.0.0.1 -P $Port --protocol=TCP --default-character-set=utf8mb4 --batch --skip-column-names < `"$tmp`" > `"$outFile`" 2> `"$errFile`""
    & $CmdExe /c $command
    if ($LASTEXITCODE -ne 0) {
        $err = Get-Content -LiteralPath $errFile -Raw -ErrorAction SilentlyContinue
        throw "mysql 标量查询失败（exit $LASTEXITCODE）：$Sql`n$err"
    }
    return (Get-Content -LiteralPath $outFile -Raw).Trim()
}

function Wait-Port([int]$PortNumber, [int]$TimeoutSeconds = 120) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        $client = New-Object System.Net.Sockets.TcpClient
        try {
            $client.Connect('127.0.0.1', $PortNumber)
            $client.Close()
            return $true
        } catch { Start-Sleep -Milliseconds 500 } finally { $client.Dispose() }
    }
    return $false
}

Assert-Path $MysqldExe 'mysqld.exe'
Assert-Path $MysqlExe  'mysql.exe'
Assert-Path (Join-Path $RepoRoot 'database\schema\01_create_tables.sql') '表结构 SQL'
Assert-Path (Join-Path $RepoRoot 'database\indexes\02_create_indexes.sql') '索引 SQL'
Assert-Path (Join-Path $RepoRoot 'database\constraints\03_data_constraints.sql') '约束 SQL'

# 0. 端口占用检查（不得覆盖既有实例）
$existing = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $Port }
if ($existing) { throw "端口 $Port 已被占用（PID $($existing.OwningProcess -join ',')），拒绝覆盖既有实例。" }

# 1. 临时目录
if (Test-Path -LiteralPath $Root) {
    $marker = Join-Path $Root 'setup.log'
    if (-not (Test-Path -LiteralPath $marker)) {
        throw "临时目录 $Root 已存在且不是本脚本创建的（无 setup.log），请人工确认后再处理。"
    }
    throw "临时目录 $Root 已存在，说明上一轮未收尾；请先执行 stop-mysql-3319.ps1 清理后再试。"
}
New-Item -ItemType Directory -Force -Path $Root, $DataDir | Out-Null
Write-Log "临时根目录：$Root"

# 2. 初始化数据目录（空密码 root，仅监听 127.0.0.1）
$initArgs = @('--no-defaults', "--basedir=`"$BaseDir`"", "--datadir=`"$DataDir`"",
              '--initialize-insecure', '--console')
$init = Start-Process -FilePath $MysqldExe -ArgumentList $initArgs -NoNewWindow -Wait -PassThru `
    -RedirectStandardOutput (Join-Path $Root 'mysql-initialize.log') `
    -RedirectStandardError (Join-Path $Root 'mysql-initialize.err.log')
if ($init.ExitCode -ne 0) { throw "mysqld --initialize-insecure 失败（exit $($init.ExitCode)）" }
Write-Log "数据目录初始化完成"

# 3. 启动临时实例
$serverArgs = @('--no-defaults', "--basedir=`"$BaseDir`"", "--datadir=`"$DataDir`"",
                "--port=$Port", '--bind-address=127.0.0.1', '--mysqlx=OFF', '--skip-log-bin',
                '--character-set-server=utf8mb4', "--collation-server=$Collation", '--console')
$server = Start-Process -FilePath $MysqldExe -ArgumentList $serverArgs -NoNewWindow -PassThru `
    -RedirectStandardOutput (Join-Path $Root 'mysql-console.log') `
    -RedirectStandardError (Join-Path $Root 'mysql-console.err.log')
Write-Log "mysqld 启动中，PID=$($server.Id)"
if (-not (Wait-Port $Port 120)) { throw "MySQL 实例 120 秒内未在 127.0.0.1:$Port 就绪" }
$realPid = (Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $Port } | Select-Object -First 1).OwningProcess
if (-not $realPid) { $realPid = $server.Id }
Set-Content -LiteralPath (Join-Path $Root 'server.pid') -Value $realPid -Encoding ASCII
Write-Log "MySQL 实例已就绪：127.0.0.1:$Port（监听 PID $realPid）"

# 4. 会话/全局时区
Invoke-MysqlSql '' "SET GLOBAL time_zone='+08:00';"
Write-Log "全局 time_zone 设置为 +08:00"

# 5. 创建三个临时库
foreach ($db in $Dbs) {
    Invoke-MysqlSql '' "CREATE DATABASE IF NOT EXISTS ``$db`` CHARACTER SET utf8mb4 COLLATE $Collation;"
}
Write-Log "已创建三个临时库：$($Dbs -join ', ')"

# 6. 按原 SQL 初始化六表（仅内存替换 collation 占位符，原文件不变）
$ddlFiles = @('database\schema\01_create_tables.sql',
              'database\indexes\02_create_indexes.sql',
              'database\constraints\03_data_constraints.sql')
foreach ($db in $Dbs) {
    foreach ($rel in $ddlFiles) {
        $source = Join-Path $RepoRoot $rel
        $text = [System.IO.File]::ReadAllText($source, [System.Text.Encoding]::UTF8)
        if ($text.Contains('__CAKE_DB_COLLATION__')) { $text = $text.Replace('__CAKE_DB_COLLATION__', $Collation) }
        $tmp = Join-Path $Root 'tmp-ddl.sql'
        [System.IO.File]::WriteAllText($tmp, $text, (New-Object System.Text.UTF8Encoding($false)))
        Invoke-MysqlFile $db $tmp
    }
    Write-Log "库 $db 六表初始化完成"
}

# 7. 应用账号（随机强口令，仅授予三个临时库；凭据只写入 TEMP env.ps1）
$alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%^*-_'
$rng = New-Object System.Security.Cryptography.RNGCryptoServiceProvider
$bytes = New-Object byte[] 24
$rng.GetBytes($bytes)
$password = -join ($bytes | ForEach-Object { $alphabet[$_ % $alphabet.Length] })
$jwtBytes = New-Object byte[] 48
$rng.GetBytes($jwtBytes)
$jwtSecret = [Convert]::ToBase64String($jwtBytes)
$appUser = 'cake131'
$grantLines = @()
$grantLines += "CREATE USER '$appUser'@'localhost' IDENTIFIED BY '$password';"
$grantLines += "CREATE USER '$appUser'@'%' IDENTIFIED BY '$password';"
foreach ($db in $Dbs) {
    $grantLines += "GRANT ALL PRIVILEGES ON ``$db``.* TO '$appUser'@'localhost';"
    $grantLines += "GRANT ALL PRIVILEGES ON ``$db``.* TO '$appUser'@'%';"
}
$grantLines += 'FLUSH PRIVILEGES;'
Invoke-MysqlSql '' ($grantLines -join "`r`n")
Write-Log "应用账号 $appUser 创建完成（仅三库权限）"

# 8. 功能库种子：奶油星球（1 商家/4 分类/8 商品）+ ADMIN/MERCHANT 已知测试账号（BCrypt 散列）
$demoSeed = Join-Path $RepoRoot 'database\seed\05_demo_seed.sql'
Invoke-MysqlFile $Dbs[0] $demoSeed
$adminHash    = '$2a$10$.9LmkQn/UProiAHWnoa56O3nz/8Z/LBSfbBRmBylsjs4oM7CL36F2'
$merchantHash = '$2a$10$6EhCtLSraG1lrqTm2CrvE..DW940lWSkEoE05FRzP4OVurri9BNYu'
$accountsSql = @"
SET NAMES utf8mb4;
START TRANSACTION;
INSERT INTO sys_user (username, password, nickname, phone, role, status, token_version, login_fail_count)
VALUES ('13800000000', '$adminHash', '平台管理员', '13800000000', 'ADMIN', 1, 0, 0);
UPDATE sys_user SET password = '$merchantHash', nickname = '奶油星球店主'
WHERE username = '13900000001' AND role = 'MERCHANT';
COMMIT;
"@
Invoke-MysqlSql $Dbs[0] $accountsSql
Write-Log "功能库种子数据完成（演示种子 + ADMIN/MERCHANT 隔离测试账号）"

# 9. 六表基线校验
$counts = @{}
foreach ($table in @('sys_user','cake_merchant','cake_category','cake_product','cake_order','cake_order_item')) {
    $v = Invoke-MysqlScalar "SELECT COUNT(*) FROM $($Dbs[0]).$table;"
    $counts[$table] = [int]$v
}
$baseline = ($counts['sys_user'] -eq 2 -and $counts['cake_merchant'] -eq 1 -and $counts['cake_category'] -eq 4 -and
             $counts['cake_product'] -eq 8 -and $counts['cake_order'] -eq 0 -and $counts['cake_order_item'] -eq 0)
if (-not $baseline) { throw "功能库基线不符合 2/1/4/8/0/0，实际：$($counts | ConvertTo-Json -Compress)" }
Write-Log "功能库六表基线校验通过：2/1/4/8/0/0"

$version = Invoke-MysqlScalar "SELECT VERSION();"
Write-Log "MySQL 版本：$version"

# 10. 写入 TEMP env.ps1（凭据仅存在临时目录）
$envFile = Join-Path $Root 'env.ps1'
$envContent = @"
`$env:DB_HOST = '127.0.0.1'
`$env:DB_PORT = '$Port'
`$env:DB_NAME = '$($Dbs[0])'
`$env:DB_TEST_NAME = '$($Dbs[1])'
`$env:DB_PERF_NAME = '$($Dbs[2])'
`$env:DB_USERNAME = '$appUser'
`$env:DB_PASSWORD = '$password'
`$env:CAKE_MYSQL_TEST_ENABLED = 'true'
`$env:JWT_SECRET_BASE64 = '$jwtSecret'
`$env:MYSQL_EXE = '$MysqlExe'
`$env:MYSQL_PORT = '$Port'
`$env:CAKE_PHASE13_1_ROOT = '$Root'
"@
[System.IO.File]::WriteAllText($envFile, $envContent, (New-Object System.Text.UTF8Encoding($false)))
Write-Log "环境变量文件已写入：$envFile"

# 11. 输出摘要
$summary = [ordered]@{
    timestamp    = (Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK')
    baseDir      = $BaseDir
    root         = $Root
    dataDir      = $DataDir
    serverPid    = $realPid
    endpoint     = "127.0.0.1:$Port"
    version      = $version
    collation    = $Collation
    databases    = $Dbs
    appUser      = $appUser
    counts       = $counts
    envFile      = $envFile
    devDbTouched = $false
}
$summary | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $Root 'instance.json') -Encoding UTF8
Write-Log "初始化完成。实例摘要：$($summary | ConvertTo-Json -Compress -Depth 5)"
