# Phase 13.1 性能测试执行环境记录

> 本文件记录本轮 1 万订单性能测试运行时的软硬件、最终 JAR、服务实例、数据量、同机并行负载与测量客户端环境。
> 原始采集文件：`logs/environment-before-measurement.txt`、`logs/environment-after-measurement.txt`、
> `logs/8082-start-info.txt`、`logs/8082-start-summary.txt`、`logs/db-snapshot-before.json`、`logs/db-snapshot-after.json`。
> 未记录任何明文密码、JWT 密钥或数据库凭据。

## 1. 主机与系统

| 项目 | 值 |
| --- | --- |
| 操作系统 | Microsoft Windows 11 专业工作站版 10.0.26200（AMD Ryzen 9 7945HX，16 物理核 / 32 逻辑核） |
| 内存 | 总 16,450,076 KB（≈15.7 GiB）；测量前空闲 6,489,068 KB，测量后空闲 6,385,752 KB |
| CPU 负载 | 采集时 `Win32_Processor.LoadPercentage`：测量前 23%，测量后 26%（同机并行验收任务导致 CPU 持续占用） |
| 时间基准 | 亚洲/上海 +08:00；MySQL 全局/会话时区均为 `+08:00` |

## 2. 软件版本（最终 JAR 为后端依赖变更后重新打包版本）

| 组件 | 版本 / 路径 |
| --- | --- |
| JDK | `D:\study\jdk18`，`java version "18.0.2.1" 2022-08-18`，HotSpot 64-Bit Server VM 18.0.2.1+1-1 |
| 后端最终 JAR | `D:\study\cake\backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar`，**41,085,067 字节**，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`，构建/写入时间 2026-12-11 22:38:43；启动前连续两次 SHA-256 校验一致，与本轮 Lead 通知的最终构建一致 |
| 后端框架 | Spring Boot 3.5.16（`backend/pom.xml` parent）；MyBatis-Plus 3.5.18；mysql-connector-j 8.4.0；内嵌 Tomcat 10.1.55；**Knife4j 4.5.0 + springdoc 2.9.1（本轮依赖变更新增）** |
| Node.js | 24.20.0（项目 ENV-01 指定版本，用于数据生成与 HTTP 测时客户端） |
| MySQL 服务端 | 8.0.19，隔离临时实例 `127.0.0.1:3319`（全局 `time_zone=+08:00`，严格 SQL 模式） |
| MySQL 客户端 | `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe`（`8.0.19`，`--default-character-set=utf8mb4`） |
| 数据仓库 | `cake_order_system_phase13_1_perf`（本轮独占）；六表 10000/25000 等见 [`dataset.md`](dataset.md) |
| Git 基线 | `main` @ `b2c12304b7a890b06e22268f1cddd738fd73c218`（只读记录，本轮未执行任何 Git 写操作） |

## 3. 被测后端实例（本任务自行启动的第二实例）

| 项目 | 值 |
| --- | --- |
| 监听 | `127.0.0.1:8082`（`SERVER_ADDRESS=127.0.0.1`，`SERVER_PORT=8082`） |
| 进程 | `java.exe` PID **34228**（`logs/8082.pid`），测量后由 `scripts/stop-backend-8082.ps1` 停止 |
| 启动方式 | `scripts/start-backend-8082.ps1`：dot-source Lead 提供的 `%TEMP%\cake-phase13_1-acceptance\env.ps1` 获取隔离实例连接参数（凭据仅在进程环境使用，不写入任何文件/报告），覆盖 `DB_NAME=DB_TEST_NAME=cake_order_system_phase13_1_perf`、`SPRING_PROFILES_ACTIVE=dev`、`JAVA_HOME=D:\study\jdk18`，随机 32 字节 Base64 JWT 密钥仅进程内存、不落盘 |
| 启动时间 | `startedAt=2026-12-11 22:40:35.407 +08:00`；日志 `Started CakeOrderPlatformApplication in 4.558 seconds`；HTTP 就绪（GET `/api/merchants` 200）用时 **5.7 s** |
| 连接池 | Hikari `maximum-pool-size=5`、`minimum-idle=1`（`application-dev.yml`，未改动） |
| JVM 参数 | JDK 18 默认参数（未设置 -Xmx 等）；单实例、单客户端测量 |
| 超时扫描 | 通过 Spring 命令行属性覆盖 `--cake.order.timeout-initial-delay-ms=3600000 --cake.order.timeout-scan-ms=3600000` 关闭后台订单超时扫描，避免合成的 status=0 订单在测量期间被后台任务改写。**未修改后端源码/配置**；测量前后 DB 快照逐项一致（`logs/db-during-measurement-verification.json`） |
| SQL 事件日志 | dev profile 启用 `com.cake.platform.sql.events` DEBUG 日志（`SqlEventLog`），console 重定向到 `logs/8082-backend.out.log`；该日志开销包含在每次请求的客户端计时内，对所有场景一致 |
| JAR 身份留证 | `logs/8082-start-info.txt` 记录 `JAR_BYTES/JAR_SHA256/JAR_LAST_WRITE_TIME`，与 Lead 通知的最终 JAR 完全一致，证明测量对象为重新打包的最终 JAR |

## 4. 同机并行负载（如实记录）

测量窗口为 2026-12-11 22:44:10.072 ～ 22:44:25.811（+08:00，约 15.7 s，130 次计时请求）。该时段同机同时运行：

| 端口 | 进程（快照时 PID） | 用途（其他验收任务共享资源，不是本任务启动） |
| --- | --- | --- |
| 8080 | java.exe PID 24668（启动 22:38:46） | 功能验收用后端实例（最终 JAR，dev profile，隔离库 3319）；acceptance-runner 当时正在做 TC 真实 HTTP |
| 5173 | node.exe PID 20204（Vite dev） | 前端开发/验收服务（本任务未使用） |
| 3319 | mysqld PID 3056（RSS 约 279 MB） | 隔离临时 MySQL 实例，同时承载其他 Phase 13.1 验收库（本任务仅访问 `cake_order_system_phase13_1_perf`） |
| — | node.exe PID 34192（启动 22:42:55） | knife4j-evidence 的浏览器验收 Node 驱动（测量窗口内正在运行，占用 CPU/内存；本任务未调用） |
| 8082 | java.exe PID 34228 | **本任务被测实例** |

- 采集时另有 node.exe PID 19728/29524、mysqld 进程 5364/6080/17780（其他服务/UService），未确认归属；
  按"同机并行负载"如实记录，未干预其他成员进程。
- 影响：CPU 负载 23%→26%，且测量期间 acceptance-runner（8080 真实 HTTP）与 knife4j 浏览器验收同时运行。
  即便如此，130 轮计时请求全部 ≤2000 ms，最大 162.869 ms（为阈值的 8.1%），无 FAIL。
  与上一轮（最大 147.507 ms）相比最大轮次高约 15 ms，量级一致，属同机并行负载下的正常抖动；结论不受影响。
- 数据稳定性：测量前后对 `cake_order`/`cake_order_item` 行数、状态分布、金额合计、完成/待付款计数逐项快照比对，
  **完全一致**，说明测量期间本数据集未被同机任务改动（`logs/db-during-measurement-verification.json` 中 `unchanged=true`）。

## 5. 测量客户端与口径

| 项目 | 值 |
| --- | --- |
| 客户端 | Node.js 24.20.0 内置 `fetch`（undici），本机回环 `http://127.0.0.1:8082`，单连接、串行 |
| 并发度 | 1（同一时刻最多 1 个在途请求），无压测并发；目标是"常规分页/统计响应"的单请求时延 |
| 计时口径 | `performance.now()` 自 fetch 发起到响应体**完整读取**结束（客户端感知总耗时 totalMs，含网络回环、JSON 序列化与反序列化）；另记录 TTFB（收到响应头）供分析 |
| 预热 | 每场景先跑 2 轮 warmup（同 URL、同条件），不计入判定；之后每个场景连续 5 个测量轮次 |
| 判定阈值 | 每场景**每一轮** totalMs ≤ 2000 ms 且响应断言全部通过，才记该场景达标（对应原需求 NFR-01/TC-34 的"常规分页与筛选响应 ≤2 秒"） |
| 轮次总量 | 26 个固定场景 × (2 warmup + 5 计时) = 52 warmup + 130 计时请求 |
| 原始数据 | [`raw-results.json`](raw-results.json)（逐轮原始值/断言/时间戳）、[`raw-results.md`](raw-results.md)（同内容表格） |
| 统计补充 | [`data/percentile-summary.json`](data/percentile-summary.json)（由 [`scripts/compute-percentiles.mjs`](scripts/compute-percentiles.mjs) 从 raw-results.json 计算：整体 P50/P95/P99 与各场景 P95） |

## 6. 未使用/未触碰的资源（合规声明）

- 未连接、未操作 **3306** 开发库；未使用 8080 功能验收库 `cake_order_system_phase13_1_test` 做性能数据构造或测量。
- 未停止/重启 8080、5173、3319（Lead 管理）；本任务只启动/停止了 8082 一个后端实例。
- 未新增业务 API/核心表/索引或字段；未修改后端源码、SQL、Mapper、历史报告；未执行任何 Git 写操作。
- 数据库只写 `cake_order_system_phase13_1_perf`，清理后六表归零（见 [`cleanup.md`](cleanup.md)）。
- 明文密码、JWT 密钥、数据库凭据未写入任何交付物（证据目录已做关键字扫描，0 命中）。
