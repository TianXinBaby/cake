# Phase 13 性能测试清理记录

> 本文件记录 task-5 性能测试数据与自启动资源的清理结果，满足任务"按批次 ID/前缀删除、核对六表行数、
> 关闭 8082 后端、不删除其他库/其他成员数据"的要求。原始清理输出见 [`logs/cleanup-run.txt`](logs/cleanup-run.txt)，
> 清理脚本见 [`scripts/cleanup-perf-data.ps1`](scripts/cleanup-perf-data.ps1)。

## 1. 清理时间与范围

- 清理时间：2026-12-11 20:48:50（+08:00），在全部测量与证据采集完成后执行。
- 清理目标：仅隔离库 `cake_order_system_phase13_perf` 中本批次（`P13B1`）数据，位于隔离 MySQL
  `127.0.0.1:3319`；**未访问 3306 开发库、未清理其他成员的数据库/表**。
- 数据是否保留用于浏览器证据：**否**。本轮为纯 API 性能测试，无浏览器证据依赖，全部批次数据最终删除。

## 2. 删除条件（按固定 ID 段 + 批次前缀双重定位，遵守 RESTRICT 外键顺序）

| 顺序 | 表 | 删除条件 | 删除行数 |
| --- | --- | --- | --- |
| 1 | `cake_order_item` | `order_id BETWEEN 950000001 AND 950010000` | 25000 |
| 2 | `cake_order` | `id BETWEEN 950000001 AND 950010000 AND order_no LIKE 'P13B1%'` | 10000 |
| 3 | `cake_product` | `id BETWEEN 940000001 AND 940000032 AND name LIKE 'P13B1-%'` | 32 |
| 4 | `cake_category` | `id BETWEEN 930000001 AND 930000008 AND name LIKE 'P13B1-%'` | 8 |
| 5 | `cake_merchant` | `id BETWEEN 920000001 AND 920000002 AND name LIKE 'P13B1-%'` | 2 |
| 6 | `sys_user` | `id BETWEEN 910000001 AND 910000006 AND phone LIKE '1395000%'` | 6 |

## 3. 六表行数核对

| 时点 | sys_user | cake_merchant | cake_category | cake_product | cake_order | cake_order_item |
| --- | --- | --- | --- | --- | --- | --- |
| 清理前 | 6 | 2 | 8 | 32 | 10000 | 25000 |
| 清理后 | **0** | **0** | **0** | **0** | **0** | **0** |
| 期望 | 0 | 0 | 0 | 0 | 0 | 0 |

- 清理脚本内置复核：若六表未全部归零会报错退出；本次输出 `cleanup=OK all six tables are 0`。
- 清理后再次以独立 SQL 查询确认六表均为 0 行（2026-12-11 20:50 左右复核）。

## 4. 自启动资源关闭

| 资源 | 结果 |
| --- | --- |
| 8082 后端实例 | 已由 [`scripts/stop-backend-8082.ps1`](scripts/stop-backend-8082.ps1) 停止：`stopped pid 30000`；`127.0.0.1:8082 listening: False` |
| 8080 / 5173 / 3319 | 其他验收任务共享资源仍在运行（未被本任务停止/修改）；清理前后端口连通性一致 |
| 本任务数据库连接 | 仅使用 mysql 客户端短连接；清理后无后台任务/连接占用 perf 库 |
| 本任务进程 | 无遗留 node/java 进程；测量客户端进程自行退出 |

## 5. 其他清理

- 已删除导入用的临时批量 SQL 中间文件（`data/orders/*.sql`、`data/static-data.sql`，约 7.2 MB），
  这些文件可由 [`scripts/generate-perf-data.mjs`](scripts/generate-perf-data.mjs) 确定性重建；
  保留 `data/manifest.json`、`order-ids.csv`、`item-ids.csv`、`verification.json`、`expectations.json` 作为数据证据。
- 未删除、未修改任何后端源码、SQL、历史报告、其他成员未提交改动；未执行 Git 写操作。
- 明文密码、JWT 密钥、数据库账号/密码等凭据未写入任何证据文件（已按明文密码、数据库凭据变量名、
  JWT 令牌特征等关键字扫描全部证据文件，均无命中；脚本中仅保留任务提供、不可逆的本地临时账号 BCrypt 散列，
  且这些临时账号已在清理中删除）。
