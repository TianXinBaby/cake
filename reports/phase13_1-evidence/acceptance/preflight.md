# Phase 13.1 TC-01～46 真实 HTTP 验收 — 环境预检记录

- 任务：task-3（acceptance-runner）Phase 13.1 最终 JAR 验收重跑的准备阶段
- 预检时间：2026-12-11 22:36:58（Asia/Shanghai）
- 执行方式：仅 `--dry-run`（脚本自身只做环境探测与计划打印，不创建夹具、不执行业务写请求）
- 证据文件：`preflight-console.log`（dry-run 原始控制台输出）、本文件

## 1. 预检命令

```powershell
node frontend/src/shop/phase13-acceptance.mjs --dry-run `
  --out=reports/phase13_1-evidence/acceptance `
  --db-name=cake_order_system_phase13_1_test
```

退出码：`0`。

## 2. 环境可达性与事实核对（全部实查）

| 项目 | 实测值 | 结论 |
| --- | --- | --- |
| 后端真实 JAR | `http://127.0.0.1:8080`（dev profile） | 可达 |
| 后端预检请求 | `GET /api/merchants?page=1&size=1` → HTTP 200，业务码 200，`total=1`（奶油星球） | 通过 |
| 后端进程 | PID `2432`，`java.exe -jar D:\study\cake\backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar` | 与 `environment/backend-8080-info.txt` 一致 |
| 最终 JAR | `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,040 字节，构建时间 2026-12-11 22:23:56 | 存在 |
| 最终 JAR SHA-256 | `2A4AA64383382E39D11DFAE77C8EBDAF7E5928F981B0A43CEDA781EEEC3E1307` | 与 `backend-8080-info.txt` 记录的 `JAR_SHA256` 完全一致 |
| 监听端口 | 8080（PID 2432）、5173（PID 20204）、3319（PID 3056）均 `Listen` | 通过 |
| Vite 前端 | `http://127.0.0.1:5173` → HTTP 200 | 通过 |
| 隔离 MySQL | `127.0.0.1:3319`，数据库 `cake_order_system_phase13_1_test` | 连接成功 |
| MySQL 版本/属性 | 8.0.19；`time_zone=+08:00`（全局/会话）；`utf8mb4` / `utf8mb4_0900_as_cs`；`lower_case_table_names=1` | 与 Lead 环境基线一致 |
| Node.js | v24.20.0（ENV-01） | 通过 |
| mysql.exe | `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe` 存在 | 通过 |
| 开发库 3306 | 本轮**未连接、未读取、未修改** | 符合红线 |

## 3. 功能库六表基线（预检前后各查一次）

| 表 | 预检前 | 预检后 | 脚本内置基线 `BASELINE` |
| --- | --- | --- | --- |
| `sys_user` | 2 | 2 | 2 |
| `cake_merchant` | 1 | 1 | 1 |
| `cake_category` | 4 | 4 | 4 |
| `cake_product` | 8 | 8 | 8 |
| `cake_order` | 0 | 0 | 0 |
| `cake_order_item` | 0 | 0 | 0 |

结论：预检前后完全一致，且与脚本内置种子基线 `2/1/4/8/0/0` 一致；`--dry-run` 未写入任何业务数据。

## 4. dry-run 计划核对

- 计划执行：TC-01～TC-46，共 **46 项**（无 `--only` 过滤）。
- API 路由表：**45 项**（API-01～API-45）齐全。
- 证据目录解析为绝对路径：`D:\study\cake\reports\phase13_1-evidence\acceptance`。
- 数据库解析为：`127.0.0.1:3319/cake_order_system_phase13_1_test`（已通过 `--db-name` 覆盖脚本默认库名）。

## 5. 脚本与代码基线（只读核对）

| 项目 | 值 |
| --- | --- |
| 验收脚本 | `frontend/src/shop/phase13-acceptance.mjs` |
| 脚本 SHA-256 | `DFE9A0B8FF747ED44BC08142B69F7CB76471199D22F643FB34DECC99506F1E6A` |
| 脚本是否修改 | **未修改**（本轮仅运行既有脚本；预检、正式执行均使用该哈希对应内容） |
| Git HEAD（只读） | `b2c12304b7a890b06e22268f1cddd738fd73c218`（`main`，与 Lead 入场基线一致） |
| Git 写操作 | 未执行任何 add/commit/push/merge/reset/rebase/checkout |

## 6. 预检结论

**READY。** 环境满足正式验收条件：

1. 8080 上运行的确为重新打包的最终 JAR（路径、时间、SHA-256 与 Lead 环境记录一致）；
2. 隔离 MySQL 3319 / 功能库 `cake_order_system_phase13_1_test` 可达，六表为干净种子基线 2/1/4/8/0/0；
3. Vite 5173 可达；
4. 脚本参数、证据输出目录与 46 项 TC / 45 项 API 计划均正确。

按任务约定，**在收到 Lead 明确“final JAR ready on 8080”指令前不启动完整执行**。正式执行命令（待 Lead 确认后使用）：

```powershell
node frontend/src/shop/phase13-acceptance.mjs --out=reports/phase13_1-evidence/acceptance --db-name=cake_order_system_phase13_1_test
```

正式执行将：Tee 控制台到 `run-console.log`；脚本写出 `run-summary.md`、`tc-matrix.json`、`api-coverage.json`、`http-log.jsonl`、`sql-ops.jsonl`、`fixtures.json`、`cleanup-report.json`、`defects.json`、`raw-run.log`；执行前后各查一次六表行数并核对按记录 ID 清理与残留。

## 7. 正式执行前二次核对（Lead 确认“final JAR ready”后，2026-12-11 22:39:39）

Lead 于 22:39 左右通知：8080 已用重新打包的最终 JAR 重启。二次核对结果：

| 项目 | 实测值 |
| --- | --- |
| 后端 PID | 24668（java.exe -jar D:\study\cake\backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar） |
| 后端启动时间 | 2026-12-11 22:38:52（readyAfterSeconds=5.4） |
| 最终 JAR | 41,085,067 字节，构建时间 2026-12-11 22:38:43 |
| 最终 JAR SHA-256 | 99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A（与更新后的 environment/backend-8080-info.txt 一致） |
| 端口监听 | 8080→24668、5173→20204、3319→3056 |
| 后端探测 | GET /api/merchants?page=1&size=1 → HTTP 200 / code 200 |
| 六表（执行前） | 2/1/4/8/0/0，与种子基线一致 |

> 说明：§2～§5 记录的是 22:36:58 首次预检（当时 8080 上为上一版 JAR，SHA-256 2A4AA643…E1307，用于证明环境链路可用）。22:39 起正式验收全部针对上表最终 JAR（SHA-256 99B0211C…349A）执行，未发生运行时重启/替换（执行后复核 PID 与 SHA-256 均未变）。
