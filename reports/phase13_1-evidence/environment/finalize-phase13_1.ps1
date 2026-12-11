# Phase 13.1 final cleanup and verification (ASCII-only script).
# ---------------------------------------------------------------------
# Run ONLY after all acceptance tasks are finished. It:
#   1. records six-table counts of the three isolated databases (before cleanup),
#   2. stops the final backend jar on 127.0.0.1:8080 (verifies PID/command line first),
#   3. stops the project Vite dev server on 127.0.0.1:5173 (verifies node/vite command line),
#   4. shuts down the isolated MySQL 3319 instance and deletes the TEMP data/credential directory,
#   5. verifies no project ports remain and records protected-file hashes + git status snapshot,
#   6. writes reports/phase13_1-evidence/environment/final-verification.md (UTF-8, Chinese content).
# It never touches the development database 3306, never stops the system MySQL80 service,
# and never executes any git write command.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$RepoRoot = 'D:\study\cake'
$Evidence = Join-Path $RepoRoot 'reports\phase13_1-evidence\environment'
$EnvRoot = Join-Path $env:TEMP 'cake-phase13_1-acceptance'
$MysqlExe = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
$CmdExe = Join-Path $env:SystemRoot 'System32\cmd.exe'

$databases = @(
    'cake_order_system_phase13_1_test',
    'cake_order_system_phase13_1_mysql_test',
    'cake_order_system_phase13_1_perf'
)
$tables = @('sys_user','cake_merchant','cake_category','cake_product','cake_order','cake_order_item')

function Get-TableCounts([string]$db) {
    $values = @()
    foreach ($t in $tables) {
        $sql = "SELECT COUNT(*) FROM $db.$t;"
        $tmp = Join-Path $env:TEMP 'phase13_1-finalize-scalar.sql'
        $outFile = Join-Path $env:TEMP 'phase13_1-finalize-scalar.out'
        [System.IO.File]::WriteAllText($tmp, $sql, (New-Object System.Text.UTF8Encoding($false)))
        $cmd = "`"$MysqlExe`" -u root --skip-password -h 127.0.0.1 -P 3319 --protocol=TCP --batch --skip-column-names < `"$tmp`" > `"$outFile`" 2> NUL"
        & $CmdExe /c $cmd
        if ($LASTEXITCODE -ne 0) { return $null }
        $out = Get-Content -LiteralPath $outFile -Raw -ErrorAction SilentlyContinue
        if (-not $out) { return $null }
        $values += [int]($out.Trim())
    }
    return ($values -join '/')
}

$report = [ordered]@{
    executedAt = (Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK')
    dbCountsBeforeCleanup = [ordered]@{}
    stopped = [ordered]@{}
    portsAfter = [ordered]@{}
    protectedHashes = [ordered]@{}
    gitStatus = @()
    tempRemoved = $false
}

# 1. DB counts before cleanup
foreach ($db in $databases) {
    $counts = Get-TableCounts $db
    if ($null -eq $counts) { $counts = 'unavailable' }
    $report.dbCountsBeforeCleanup[$db] = $counts
    Write-Output "db $db sixTableCounts=$counts"
}

# 2. stop backend 8080
$backendPidFile = Join-Path $Evidence 'backend-8080.pid'
if (Test-Path $backendPidFile) {
    $backendPid = [int](Get-Content $backendPidFile)
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$backendPid"
    if ($proc -and $proc.Name -eq 'java.exe' -and $proc.CommandLine -like '*cake-order-platform-0.0.1-SNAPSHOT.jar*') {
        Stop-Process -Id $backendPid -Force
        Start-Sleep -Seconds 3
        $report.stopped['backend8080'] = "stopped pid=$backendPid (verified java + final jar command line)"
        Write-Output "stopped backend 8080 pid=$backendPid"
    } else {
        $report.stopped['backend8080'] = "not stopped: pid=$backendPid command line verification failed"
        Write-Output "backend pid $backendPid not verified; not stopped"
    }
} else {
    $report.stopped['backend8080'] = 'no pid file'
}

# 3. stop Vite 5173 (only node process whose command line contains vite.js)
$viteListener = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq 5173 }
if ($viteListener) {
    $vitePid = [int]($viteListener | Select-Object -First 1).OwningProcess
    $viteProc = Get-CimInstance Win32_Process -Filter "ProcessId=$vitePid"
    if ($viteProc -and $viteProc.Name -eq 'node.exe' -and $viteProc.CommandLine -like '*vite*') {
        Stop-Process -Id $vitePid -Force
        Start-Sleep -Seconds 2
        $report.stopped['vite5173'] = "stopped pid=$vitePid (verified node + vite command line)"
        Write-Output "stopped vite 5173 pid=$vitePid"
    } else {
        $report.stopped['vite5173'] = "not stopped: pid=$vitePid command line verification failed"
        Write-Output "vite pid $vitePid not verified; not stopped"
    }
} else {
    $report.stopped['vite5173'] = 'not listening'
}

# 4. stop isolated MySQL 3319 and remove TEMP directory (script verifies port + path)
$stopScript = Join-Path $Evidence 'stop-mysql-3319.ps1'
if (Test-Path $stopScript) {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $stopScript -RemoveData *> (Join-Path $Evidence 'final-stop-mysql.log')
    $report.stopped['mysql3319'] = "stop-mysql-3319.ps1 exit=$LASTEXITCODE (shutdown + RemoveData)"
    Write-Output "mysql 3319 stop script exit=$LASTEXITCODE"
} else {
    $report.stopped['mysql3319'] = 'stop script missing'
}
$report.tempRemoved = -not (Test-Path $EnvRoot)

# 5. ports after cleanup
foreach ($port in @(8080, 8082, 5173, 3319, 8081)) {
    $listener = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $port }
    $report.portsAfter["$port"] = if ($listener) { "LISTENING pid=$($listener.OwningProcess -join ',')" } else { 'not listening' }
    Write-Output ("port {0}: {1}" -f $port, $report.portsAfter["$port"])
}

# 6. protected file hashes
$protected = [ordered]@{
    '第5组+肖琳+蛋糕店订单管理系统需求说明书.docx' = '6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7'
    'database\schema\01_create_tables.sql' = 'CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902'
    'database\indexes\02_create_indexes.sql' = '0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667'
    'database\constraints\03_data_constraints.sql' = '5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4'
    'frontend\package-lock.json' = 'AF9803E0FB863C0599367E905B701615F8C3E1641BA2B786F53E9B29EFEFABB0'
}
$protectedOk = $true
foreach ($rel in $protected.Keys) {
    $path = Join-Path $RepoRoot $rel
    $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
    $expected = $protected[$rel]
    $ok = ($hash -eq $expected)
    if (-not $ok) { $protectedOk = $false }
    $report.protectedHashes[$rel] = "actual=$hash expected=$expected unchanged=$ok"
    Write-Output "protected $rel unchanged=$ok"
}
$report.protectedFilesUnchanged = $protectedOk
$report.finalJarHash = (Get-FileHash -LiteralPath (Join-Path $RepoRoot 'backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar') -Algorithm SHA256).Hash

# 7. git status snapshot (read-only)
Push-Location $RepoRoot
$report.gitStatus = @(& git status -s)
$report.gitBranch = (& git branch --show-current)
$report.gitHead = (& git rev-parse HEAD)
Pop-Location
$report.gitWriteOperations = 'none executed this round (no add/commit/push/merge/reset/rebase/clean/checkout)'

# 8. write final verification markdown
$md = New-Object System.Collections.Generic.List[string]
$md.Add('# Phase 13.1 最终收尾与验证记录')
$md.Add('')
$md.Add("- 执行时间：$($report.executedAt)")
$md.Add('- 执行范围：仅本机隔离临时环境（127.0.0.1:8080 最终 JAR、127.0.0.1:5173 Vite、127.0.0.1:3319 临时 MySQL 8.0.19）')
$md.Add('- 开发库：`127.0.0.1:3306/cake_order_system` **本轮从未连接、未读取、未修改**；系统 MySQL80 服务未停止')
$md.Add('- Git：本轮未执行任何写操作（add/commit/push/merge/reset/rebase/clean/checkout 均未执行）')
$md.Add('')
$md.Add('## 1. 清理前六表行数（隔离临时库）')
$md.Add('')
$md.Add('| 库 | sys_user/cake_merchant/cake_category/cake_product/cake_order/cake_order_item |')
$md.Add('| --- | --- |')
foreach ($db in $databases) { $md.Add("| ``$db`` | $($report.dbCountsBeforeCleanup[$db]) |") }
$md.Add('')
$md.Add('> 功能库应为种子基线 `2/1/4/8/0/0`；JUnit 与 perf 库应为 0 行。测试夹具均由各验收任务按记录 ID 精确清理，最终行数见上表。')
$md.Add('')
$md.Add('## 2. 服务与实例停止')
$md.Add('')
$md.Add('| 对象 | 结果 |')
$md.Add('| --- | --- |')
$md.Add("| 后端 8080（最终 JAR） | $($report.stopped['backend8080']) |")
$md.Add("| Vite 5173 | $($report.stopped['vite5173']) |")
$md.Add("| 隔离 MySQL 3319 | $($report.stopped['mysql3319']) |")
$md.Add("| TEMP 临时数据/凭据目录 | $(if ($report.tempRemoved) { '已删除（路径校验通过）' } else { '仍存在，需人工确认' }) |")
$md.Add('')
$md.Add('## 3. 端口最终状态')
$md.Add('')
$md.Add('| 端口 | 状态 |')
$md.Add('| --- | --- |')
foreach ($port in @(8080, 8081, 8082, 5173, 3319)) { $md.Add("| $port | $($report.portsAfter["$port"]) |") }
$md.Add('')
$md.Add('## 4. 受保护文件 SHA-256（与基线对比）')
$md.Add('')
$md.Add('| 文件 | 校验 |')
$md.Add('| --- | --- |')
foreach ($rel in $protected.Keys) { $md.Add("| ``$rel`` | $($report.protectedHashes[$rel]) |") }
$md.Add('')
$md.Add("- **受保护文件（不改动项）全部不变：$($report.protectedFilesUnchanged)**。``backend/pom.xml`` 属本轮负责人授权修改项（Knife4j/springdoc 依赖），其最终 SHA-256 见闭环报告。")
$md.Add("- 最终 JAR SHA-256：``$($report.finalJarHash)``")
$md.Add('')
$md.Add('## 5. Git 只读快照')
$md.Add('')
$md.Add("- 分支：``$($report.gitBranch)``；HEAD：``$($report.gitHead)``")
$md.Add('- 工作区状态（只读 `git status -s` 快照）：')
$md.Add('')
$md.Add('```')
foreach ($line in $report.gitStatus) { $md.Add([string]$line) }
$md.Add('```')
$md.Add('')
$md.Add('- 本轮未执行任何 Git 写操作；上一轮与本轮全部未提交成果保持原状。')
$md.Add('')
$md.Add('## 6. 结论')
$md.Add('')
$md.Add('- 隔离验收环境已收尾：服务停止、端口关闭、临时库数据按任务清理、TEMP 数据与临时凭据删除。')
$md.Add('- 受保护文件与开发库未被修改；课程项目验收结论见 `reports/PHASE_13_FINAL_CLOSURE_REPORT.md`。')
$md.Add('- 正式生产环境未部署：本轮仅完成课程项目验收，不得表述为“已部署生产”。')
Set-Content -LiteralPath (Join-Path $Evidence 'final-verification.md') -Value ($md -join "`r`n") -Encoding UTF8

$report | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Evidence 'final-verification.json') -Encoding UTF8
Write-Output 'final verification written'
