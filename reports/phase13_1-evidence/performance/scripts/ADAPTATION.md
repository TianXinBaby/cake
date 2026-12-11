# Phase 13.1 性能脚本适配说明（相对上一轮 final-acceptance 脚本）

> 本目录脚本由 `reports/final-acceptance-evidence/performance/scripts/` 复制后**最小适配**而来；
> 上一轮原目录脚本**未做任何修改**（只读复用）。逐文件 unified diff 见
> [`original-vs-adapted.diff`](original-vs-adapted.diff)。
> 数据生成规则、数据规模（10000 订单/25000 明细/2 商家/6 账号）与测量场景（26 场景 × 5 轮 + 2 warmup）均未改变。

## 1. 适配目标

1. 目标库改为本轮隔离空库 `cake_order_system_phase13_1_perf`。
2. DB 连接参数与凭据来源改为 Lead 本轮环境文件 `%TEMP%\cake-phase13_1-acceptance\env.ps1`
   （`DB_HOST/DB_PORT/DB_USERNAME/DB_PASSWORD/DB_PERF_NAME/MYSQL_EXE`；凭据只进入进程环境，不写入任何文件）。
3. 证据输出目录改为 `reports/phase13_1-evidence/performance/`（脚本按自身位置推导，无需硬编码）。
4. 被测对象改为重新打包的最终 JAR，并在启动记录中留存 JAR 身份（字节数/SHA-256/构建时间）。
5. 两个 BCrypt 散列常量替换为本轮隔离库真实可登录散列（仅保留不可逆散列；明文密码不落入交付物）。
6. 停止脚本增加 PID/命令行/端口归属校验，只停本任务自建的 8082 进程。

## 2. 逐文件变更

| 文件 | 变更 |
| --- | --- |
| `generate-perf-data.mjs` | 库名/Phase 标签改为 Phase 13.1；`HASH_MERCHANT`/`HASH_ADMIN` 替换为本轮隔离库真实散列（对应任务给定 ADMIN、MERCHANT/CUSTOMER 测试账号，明文不落盘）；manifest `targetDatabase` 更新。数据规模/分布/ID 段/时间边界**不变**。 |
| `import-perf-data.ps1` | 新增 `-EnvFile` 参数（默认 `%TEMP%\cake-phase13_1-acceptance\env.ps1`），dot-source 后使用 `DB_USERNAME/DB_PASSWORD`（经 `MYSQL_PWD` 进程环境传入 mysql 客户端，不再硬编码 root 空密码）；库名由 `DB_PERF_NAME`（回退字面量）提供；空库前置校验保留。 |
| `verify-dataset.ps1` | 同上改为 env-file 连接与动态库名；`verification.json` 的 `database/mysqlEndpoint` 改为动态值；其余校验项与导出期望值逻辑不变。 |
| `start-backend-8082.ps1` | EnvFile 默认路径更新；`DB_NAME/DB_TEST_NAME` 取 `DB_PERF_NAME`；**新增** JAR 字节数、SHA-256、最后写入时间写入 `logs/8082-start-info.txt`（证明被测对象为最终 JAR）；dev profile、超时扫描关闭参数、随机进程内 JWT 密钥等保持不变。 |
| `run-measurement.ps1` | 同上改为 env-file 连接与动态库名；测量前后环境/DB 快照与 `unchanged` 校验逻辑不变。 |
| `measure-api.mjs` | 仅 Phase 标签与输出路径注释更新；26 场景、断言、2 warmup + 5 计时轮、2000 ms 判定逻辑**完全不变**。 |
| `query-plans.sql` | 库名/Phase 标签更新；EXPLAIN 查询与只读性质不变。 |
| `stop-backend-8082.ps1` | **新增**安全校验：读取 `logs/8082.pid` 后校验进程为 `java`、命令行包含被测 JAR、且 127.0.0.1:8082 监听属主为该 PID，校验失败拒绝停止；通过后才停止并复核端口。 |
| `cleanup-perf-data.ps1` | 同上改为 env-file 连接与动态库名；按固定 ID 段 + `P13B1` 前缀删除六表并复核归零的逻辑不变。 |
| `run-query-plans.ps1`（新增） | 用 mysql 客户端 `source query-plans.sql` 采集只读 EXPLAIN 原始输出到 `logs/query-plans-raw.txt` / `logs/query-plans.stderr.log`，便于复现。 |
| `compute-percentiles.mjs`（新增） | 从 `raw-results.json` 计算整体 P50/P95/P99、TTFB 分位与各场景 P95，输出 `data/percentile-summary.json`（summary.md 的 P50/P95 数据来源）。 |

## 3. 关键差异（相对上一轮的 5 处实质变化）

| # | 差异 | 影响 |
| --- | --- | --- |
| 1 | 目标库 `cake_order_system_phase13_1_perf`（本轮重建的空库） | 数据完全重建；六表导入后 6/2/8/32/10000/25000，与上一轮一致 |
| 2 | BCrypt 散列常量替换为本轮真实可用散列 | 登录成功（测量前 3 角色登录均 HTTP 200），数据规模/分布不变 |
| 3 | DB 连接改为 Lead env 文件的专用账号（不再使用 root 空密码） | 凭据不落盘；`MYSQL_PWD` 仅存在于脚本进程环境 |
| 4 | 启动记录新增 JAR SHA-256/字节数/构建时间 | 证据可证明测量对象为最终 JAR（`99B0211C…EA349A`，41,085,067 B，2026-12-11 22:38:43） |
| 5 | 停止脚本新增 PID/命令行/端口归属校验 | 只停自建的 8082 java 进程，不误停其他成员服务 |

## 4. 复现命令（PowerShell 5.1，工作目录 `reports/phase13_1-evidence/performance`）

```powershell
node scripts/generate-perf-data.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/import-perf-data.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/verify-dataset.ps1

# 需先等待/确认最终 JAR 构建完成：
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start-backend-8082.ps1
$env:PERF_ADMIN_PASS='<ADMIN 密码>'; $env:PERF_MERCHANT_PASS='<MERCHANT 密码>'; $env:PERF_CUSTOMER_PASS='<CUSTOMER 密码>'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/run-measurement.ps1
node scripts/compute-percentiles.mjs raw-results.json data/percentile-summary.json
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/run-query-plans.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/cleanup-perf-data.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/stop-backend-8082.ps1
```

> 说明：真实密码只通过 `PERF_*_PASS` 进程环境变量传入，不写入脚本/证据；env 文件位于 `%TEMP%` 临时目录，
> 不复制进仓库。隔离临时实例本身另允许 root 空密码（非秘密，仅用于临时排障），本轮脚本统一使用 env 文件账号。

## 5. 未改动项（合规）

- 未修改 `reports/final-acceptance-evidence/performance/` 下任何上一轮脚本/证据。
- 未修改产品源码、SQL、Mapper、DDL、索引、后端配置、前端代码；未执行 Git 写操作。
- 未修改 26 个测量场景、断言、阈值（2000 ms）与轮次配置（2 warmup + 5 计时）。
