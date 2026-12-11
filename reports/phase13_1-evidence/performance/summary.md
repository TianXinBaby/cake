# Phase 13.1 NFR-01 万单性能测试总结（最终 JAR 回归）

> 任务：共享任务板 task-5（1 万订单性能测试，隔离 perf 库 + 独立 8082 后端，被测对象为**重新打包的最终 JAR**）。
> 结论先行：**原需求"各常规分页与筛选响应 ≤2 秒"（NFR-01 / TC-34）在本轮 1 万订单隔离环境中达成。**
> 26 个固定场景、每场景 5 个计时轮次（共 130 次计时请求）全部满足：每个轮次客户端总耗时 ≤2000 ms，
> 且每轮响应结构/数量断言全部通过；观测到的单轮最大值为 **162.869 ms**，约为 2000 ms 阈值的 8.1%；
> 全部 130 轮的整体 **P50 = 29.658 ms、P95 = 120.314 ms、P99 = 153.191 ms**。

## 1. 结论与判定

| 判定项 | 结果 | 依据 |
| --- | --- | --- |
| 原需求 2 秒指标是否达成 | **达成（是）** | 130/130 计时轮次 ≤2000 ms 且断言通过；最大 162.869 ms；P50/P95/P99 = 29.658/120.314/153.191 ms；见 [`raw-results.json`](raw-results.json) / [`raw-results.md`](raw-results.md) / [`data/percentile-summary.json`](data/percentile-summary.json) |
| 被测对象是否为最终 JAR | **是** | JAR 41,085,067 B，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`，构建时间 2026-12-11 22:38:43；启动前连续两次校验一致；`logs/8082-start-info.txt` 记录同一 SHA-256 |
| 是否只给主观判断 | 否 | 每轮原始毫秒、最小/中位/最大/P95、每轮断言、测量起止时间与 DB 快照均落盘；测量前后 DB 快照逐项一致 |
| 数据规模是否满足 TC-34 | 是 | 10000 订单 / 25000 明细 / 2 商家 / 8 种状态 / 361 天时间跨度，见 [`dataset.md`](dataset.md) |
| 是否修改后端/SQL/DDL/索引 | 否 | 仅只读测量；EXPLAIN 也只读，见 [`query-plans.md`](query-plans.md) |
| 是否清理并归零六表 | 是 | 25000/10000/32/8/2/6 行已按批次删除，六表 0 行，见 [`cleanup.md`](cleanup.md) |
| 被测 8082 是否已关闭 | 是 | `scripts/stop-backend-8082.ps1` 校验 PID/命令行/端口归属后停止 PID 34228，`127.0.0.1:8082` 不再监听 |
| 8080/5173/3319 是否受影响 | 否 | 仅使用未停止；停止 8082 后复核 8080/5173/3319 仍在监听 |

测量窗口：2026-12-11 22:44:10.072 ～ 22:44:25.811（+08:00，15.739 s，含 52 次 warmup 与 130 次计时请求）。
测量口径：单客户端（Node.js 24.20.0 fetch）串行；`performance.now()` 自发起请求到响应体完整读取结束。
每场景先 2 轮 warmup（不计入判定）+ 5 轮计时；**判定标准 = 每一轮 ≤2000 ms 且响应断言通过**。
被测后端：本任务独立启动的 127.0.0.1:8082（PID 34228，dev profile，perf 库，JDK 18 默认 JVM 参数），
启动日志 `Started CakeOrderPlatformApplication in 4.558 seconds`，HTTP 就绪 5.7 s（完整环境见 [`environment.md`](environment.md)）。

## 2. 测量项覆盖（任务要求逐项）

| 任务要求测量项 | 对应场景 | 最差单轮 (ms) | 判定 |
| --- | --- | --- | --- |
| API-07 商家订单分页 | `07-page1-default`、`07-status3-filtered`、`07-create-range-status3`、`07-page-deep` | 60.318 | ≤2000 达成 |
| API-42 平台订单分页 | `42-page1-default`、`42-merchant-filtered`、`42-create-range-status3`、`42-page-deep` | 81.419 | ≤2000 达成 |
| API-23 我的订单分页 | `23-page1-default`、`23-status3-filtered`、`23-page-deep` | 49.107 | ≤2000 达成 |
| API-09 商家销售统计（日） | `09-sales-day-361`（361 个日桶） | 30.817 | ≤2000 达成 |
| API-09 商家销售统计（月） | `09-sales-month-12`（12 个月桶） | 29.987 | ≤2000 达成 |
| API-44 平台销售统计（全平台） | `44-sales-all-day-361`、`44-sales-all-month-12` | 34.427 | ≤2000 达成 |
| API-44 平台销售统计（指定商家） | `44-sales-merchant-month-12` | 32.934 | ≤2000 达成 |
| API-32 商家热销排行 | `32-hot-full-361`、`32-hot-recent` | 145.388 | ≤2000 达成 |
| API-45 平台热销排行 | `45-hot-all-full-361`、`45-hot-merchant-full-361` | **162.869** | ≤2000 达成 |
| 辅助：订单详情 | `27-merchant-detail`、`43-admin-detail`、`24-customer-detail` | 26.099 | ≤2000 达成 |
| 辅助：分类/商品列表 | `04-merchant-products`、`02-public-products`、`16-public-merchants` | 24.862 | ≤2000 达成 |

固定查询条件（完整 URL 见 [`raw-results.md`](raw-results.md) 第 1 节）：
- 分页统一 `page/size`；深度页固定 `page=100&size=20`（offset 1980）；时间筛选固定创建时间半开区间
  `startTime=2026-01-01T00:00:00+08:00, endTime=2026-12-11T00:00:00+08:00`。
- 统计固定北京日期半开区间：日粒度 `2025-12-15..2026-12-11`（361 天）→ 361 个日桶；月粒度
  `2026-01-01..2027-01-01`（12 个月）→ 12 个月桶；热销排行 `2025-12-15..2026-12-11` 与近两月
  `2026-11-01..2027-01-01`。
- 角色固定：商家 A（13950000002）本店 6000 单；顾客 1（13950000004）本人 5000 单；ADMIN（13950000001）全平台；
  公开接口匿名。每轮断言响应 total/记录数/状态过滤/totals.orderCount/series 桶数/items=10/订单号/金额等，防止把错误响应当成计时样本。

## 3. 结果总表（每场景 5 轮原始客户端总耗时）

| 场景 | API | 角色 | 最小 ms | 中位 ms | 最大 ms | 5 轮原始值（ms） | 每轮≤2000 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 07-page1-default | API-07 | merchant | 9.828 | 26.455 | 28.333 | 26.455 / 26.464 / 28.333 / 9.828 / 24.995 | PASS |
| 07-status3-filtered | API-07 | merchant | 22.763 | 25.263 | 27.383 | 26.218 / 27.383 / 24.415 / 25.263 / 22.763 | PASS |
| 07-create-range-status3 | API-07 | merchant | 28.029 | 29.621 | 33.449 | 33.449 / 31.418 / 29.054 / 29.621 / 28.029 | PASS |
| 07-page-deep | API-07 | merchant | 25.750 | 28.671 | 60.318 | 28.671 / 29.658 / 60.318 / 27.778 / 25.750 | PASS |
| 42-page1-default | API-42 | admin | 63.536 | 64.427 | 66.167 | 66.167 / 64.427 / 64.170 / 66.035 / 63.536 | PASS |
| 42-merchant-filtered | API-42 | admin | 24.927 | 25.597 | 26.800 | 25.665 / 25.307 / 25.597 / 26.800 / 24.927 | PASS |
| 42-create-range-status3 | API-42 | admin | 33.812 | 49.891 | 59.024 | 33.812 / 59.024 / 50.058 / 45.942 / 49.891 | PASS |
| 42-page-deep | API-42 | admin | 65.401 | 79.395 | 81.419 | 65.666 / 81.419 / 79.913 / 65.401 / 79.395 | PASS |
| 23-page1-default | API-23 | customer | 43.173 | 45.248 | 48.723 | 48.723 / 44.126 / 45.651 / 43.173 / 45.248 | PASS |
| 23-status3-filtered | API-23 | customer | 26.139 | 38.864 | 44.102 | 39.698 / 44.102 / 26.139 / 38.005 / 38.864 | PASS |
| 23-page-deep | API-23 | customer | 46.405 | 47.237 | 49.107 | 49.107 / 46.405 / 47.237 / 47.390 / 46.605 | PASS |
| 09-sales-day-361 | API-09 | merchant | 14.969 | 29.859 | 30.817 | 30.360 / 30.817 / 29.859 / 14.969 / 28.953 | PASS |
| 09-sales-month-12 | API-09 | merchant | 26.767 | 27.897 | 29.987 | 28.989 / 27.897 / 29.987 / 27.694 / 26.767 | PASS |
| 44-sales-all-day-361 | API-44 | admin | 29.342 | 31.698 | 34.427 | 34.427 / 31.762 / 31.698 / 30.647 / 29.342 | PASS |
| 44-sales-all-month-12 | API-44 | admin | 28.749 | 30.384 | 31.414 | 31.414 / 28.749 / 29.769 / 30.490 / 30.384 | PASS |
| 44-sales-merchant-month-12 | API-44 | admin | 27.472 | 28.208 | 32.934 | 28.208 / 29.431 / 32.934 / 27.472 / 27.497 | PASS |
| 32-hot-full-361 | API-32 | merchant | 96.213 | 111.814 | 145.388 | 102.137 / 145.388 / 111.814 / 96.213 / 123.424 | PASS |
| 32-hot-recent | API-32 | merchant | 40.894 | 41.607 | 49.598 | 42.532 / 49.598 / 40.894 / 41.134 / 41.607 | PASS |
| 45-hot-all-full-361 | API-45 | admin | 115.245 | 138.702 | **162.869** | 162.869 / 130.086 / 115.245 / 138.702 / 153.191 | PASS |
| 45-hot-merchant-full-361 | API-45 | admin | 84.772 | 106.321 | 120.314 | 120.314 / 84.772 / 106.321 / 112.162 / 92.856 | PASS |
| 27-merchant-detail | API-27 | merchant | 21.741 | 23.266 | 25.640 | 25.640 / 22.624 / 23.508 / 21.741 / 23.266 | PASS |
| 43-admin-detail | API-43 | admin | 21.433 | 22.626 | 25.588 | 22.991 / 25.588 / 22.155 / 22.626 / 21.433 | PASS |
| 24-customer-detail | API-24 | customer | 21.758 | 24.049 | 26.099 | 24.049 / 26.099 / 23.253 / 24.057 / 21.758 | PASS |
| 04-merchant-products | API-04 | merchant | 23.127 | 23.352 | 24.862 | 24.862 / 23.127 / 23.348 / 23.352 / 23.545 | PASS |
| 02-public-products | API-02 | anonymous | 20.033 | 21.858 | 22.753 | 22.753 / 22.652 / 20.338 / 21.858 / 20.033 | PASS |
| 16-public-merchants | API-16 | anonymous | 4.468 | 20.653 | 21.266 | 21.266 / 20.737 / 20.392 / 4.468 / 20.653 | PASS |

- 全部 26 场景 × 5 轮 = **130/130 轮 ≤2000 ms**；**130/130 轮响应断言通过**（HTTP 200、api code 200、数据数量与固定条件一致）；
  `allScenariosMeet2000msEveryRound=true`、`failedScenarios=[]`。
- 整体分位（130 个计时轮次）：**P50 = 29.658 ms、P95 = 120.314 ms、P99 = 153.191 ms、均值 = 43.734 ms、最小 = 4.468 ms、最大 = 162.869 ms**；
  118/130 轮 ≤100 ms，130/130 轮 ≤200 ms。TTFB 分位：P50 = 29.405 ms、P95 = 120.113 ms。
- 各场景中位耗时区间：**20.7～138.7 ms**；最慢中位为 `45-hot-all-full-361`（138.702 ms）。
- 最大值 162.869 ms 出现在 `45-hot-all-full-361` 第 1 轮（该场景 5 轮为 162.869 / 130.086 / 115.245 / 138.702 / 153.191），
  为热销排行类查询固有计算量 + 同机并行验收负载下的波动；即使该轮也仅为阈值的 8.1%。

## 4. 数据与环境（摘要，详见 dataset.md / environment.md）

- 数据：`cake_order=10000`、`cake_order_item=25000`、2 商家（6000/4000）、3 顾客（5000/3000/2000）、
  8 种状态（0/1/2/3/4/5/6/7，其中完成 6000）、361 天创建范围、完成时间覆盖 13 个自然月并含日/月半开区间边界样本。
- 数据一致性：订单总额与明细合计不一致 0 行（合计 `3424723.50 = 3424723.50`）；完成订单无明细 0；商家名快照不一致 0；
  中文 UTF-8 抽样通过；导入 0 约束报错；测量前后 DB 快照逐项一致（`unchanged=true`）。
- 环境：JDK 18.0.2.1；Spring Boot 3.5.16 / MyBatis-Plus 3.5.18 / mysql-connector-j 8.4.0 / Tomcat 10.1.55，
  **本轮依赖变更新增 Knife4j 4.5.0 + springdoc 2.9.1**；MySQL 8.0.19 @127.0.0.1:3319；
  后端独立实例 127.0.0.1:8082（dev profile、Hikari 池 5、JDK 默认 JVM 参数、启动日志 4.558 s、HTTP 就绪 5.7 s）。
- 同机并行负载（如实记录）：测量时 8080（acceptance-runner 真实 HTTP 验收）、5173（Vite）、3319（共享 MySQL 实例）
  均在运行，另有 knife4j 浏览器验收 Node 驱动（node PID 34192）在测量窗口内运行；CPU 负载 23%→26%。
  在此背景下 130/130 仍 ≤2000 ms、最大 162.869 ms，无 FAIL；数据未被并行任务改写。
- 后台订单超时扫描已用 Spring 命令行属性临时关闭（未改代码），避免合成待付款订单被改写。

## 5. 与上一轮 final-acceptance 性能验证的对比

| 指标 | 上一轮（Phase 13） | 本轮（Phase 13.1 最终 JAR） | 说明 |
| --- | --- | --- | --- |
| 场景 × 轮次 | 26 × 5 = 130 | 26 × 5 = 130（另有 52 warmup） | 相同脚本与固定条件 |
| ≤2000 ms 轮次 | 130/130 | **130/130** | 均达成 |
| 单轮最大 | 147.507 ms（32-hot-recent） | **162.869 ms（45-hot-all-full-361）** | 差 15.4 ms，量级一致；本轮并行浏览器验收 + 依赖变更新 JAR |
| 整体 P50 / P95 | 未单独统计（中位区间 20.5～117.2） | **29.658 / 120.314 ms** | 本轮补齐整体分位 |
| 后端启动 | 4.099 s（上一轮 JAR） | 4.558 s（最终 JAR，含新增文档依赖） | 记录差异，不影响 2 秒指标 |
| 数据与查询计划 | 10000/25000 | 一致 | 数据生成规则未变，可复现 |

## 6. 瓶颈与限制（基于 EXPLAIN + 实测，详见 query-plans.md）

1. **热销排行（API-32/45）是本轮最慢接口**：执行计划为明细表全扫描 + 两次窗口排序（`Using temporary; Using filesort`），
   实测中位 106.3～138.7 ms、最大 162.9 ms，随完成明细总量增长最快。
2. **API-42 全平台无筛选分页**：`cake_order` 全表扫描 + `create_time,id` filesort（连接顺序无法消除排序），
   实测中位 64.4～79.4 ms；带 `merchantId` 筛选后能走商家索引，中位约 25.6 ms。
3. **销售统计（API-09/44）**：优化器选择 `status`+`create_time` 组合索引前缀，仍需对约 4810 行完成订单
   `Using temporary; Using filesort`，实测中位 27.9～31.7 ms；规划中已有的 `complete_time` 组合索引未被 8.0.19 选中，属优化器选择而非索引缺失。
4. **抖动与共享负载**：同机另有功能验收/浏览器任务，个别轮次出现抖动（如 162.9 ms，为该场景其余轮的 1.1～1.4 倍），仍远低于阈值；
   本结论不是并发压测结论，也不代表生产机器/更大数据量下的容量上限。
5. **测量口径限制**：单客户端串行、客户端 wall clock（含回环网络、JSON 序列化、dev profile SQL 事件日志）；
   未做并发、长时间稳定性、内存/GC、连接池打满、更大数据量（>1 万单）或真实网络时延测试；这些不属本轮 NFR-01 范围。
6. **数据合成说明**：status=0 订单创建时间取生成时刻前 20 分钟内（符合 30 分钟支付截止口径）；其余状态按月/日均匀合成，
   非真实业务流量分布；统计口径、状态流转与快照约束均按六表 DDL 与 03 约束填写。

## 7. 发现的问题/风险（只记录，未修改后端/SQL/DDL）

1. 性能层面**未发现超过 2 秒的接口或慢查询**，未发现会导致本轮固定场景不可用的索引缺失；无 FAIL、无断言失败。
2. 建议后续若扩大数据量/上线容量评估时，重点关注上述热销排行（最慢）与平台全平台无筛选分页（全表扫描）两项，
   以及统计查询对 `complete_time` 组合索引的利用；本轮按授权不新增/不修改索引。
3. 本轮最大值 162.869 ms 高于上一轮 147.507 ms，属同机并行验收负载 + 最终 JAR 依赖变化下的正常波动，
   距离 2000 ms 阈值仍有 12.3 倍余量；如需更严格基准，应在无并行负载时复测或提高轮次。

## 8. 合规与清理

- 未新增业务 API/核心表/索引，未修改后端源码、SQL、Mapper、历史报告；未连接 3306 开发库，未对 8080 功能验收库做数据操作；
  未停止/重启 8080、5173、3319；未执行 Git 写操作。
- 测试账号与数据仅存在于隔离库 `cake_order_system_phase13_1_perf`，测量完成后已按批次 ID/前缀清理：
  明细 25000 → 订单 10000 → 商品 32 → 分类 8 → 商家 2 → 账号 6，六表复核全部 0 行；8082 后端已关闭（端口不再监听）。
- 明文密码、JWT 密钥、数据库凭据未写入任何交付物；证据目录关键字扫描 0 命中。

## 9. 证据与复现索引

| 证据 | 路径 |
| --- | --- |
| 数据说明 | [`dataset.md`](dataset.md) |
| 原始逐轮计时（JSON） | [`raw-results.json`](raw-results.json) |
| 原始逐轮计时（Markdown） | [`raw-results.md`](raw-results.md) |
| 整体/分场景 P50/P95/P99 | [`data/percentile-summary.json`](data/percentile-summary.json)、[`scripts/compute-percentiles.mjs`](scripts/compute-percentiles.mjs) |
| 环境与并行负载 | [`environment.md`](environment.md) |
| 只读查询计划 | [`query-plans.md`](query-plans.md) |
| 清理记录 | [`cleanup.md`](cleanup.md) |
| 数据清单/ID | [`data/manifest.json`](data/manifest.json)、[`data/order-ids.csv`](data/order-ids.csv)、[`data/item-ids.csv`](data/item-ids.csv)、[`data/verification.json`](data/verification.json) |
| 数据构造/导入/校验/测量/清理脚本 | [`scripts/`](scripts/)（`generate-perf-data.mjs`、`import-perf-data.ps1`、`verify-dataset.ps1`、`start-backend-8082.ps1`、`run-measurement.ps1`、`measure-api.mjs`、`run-query-plans.ps1`、`query-plans.sql`、`stop-backend-8082.ps1`、`cleanup-perf-data.ps1`、`compute-percentiles.mjs`） |
| 脚本适配说明与 diff | [`scripts/ADAPTATION.md`](scripts/ADAPTATION.md)、[`scripts/original-vs-adapted.diff`](scripts/original-vs-adapted.diff) |
| 运行日志 | [`logs/`](logs/)（8082 启动日志与启动摘要、测量前后环境快照、DB 快照对比、数据生成/导入/校验/测量/查询计划/清理/停止日志） |
