# Phase 13 性能测试执行环境记录

> 本文件记录本轮 1 万订单性能测试运行时的软硬件、服务实例、数据量、同机并行负载与测量客户端环境。
> 原始采集文件：`logs/environment-before-measurement.txt`、`logs/environment-after-measurement.txt`、
> `logs/8082-start-info.txt`、`logs/db-snapshot-before.json`、`logs/db-snapshot-after.json`。
> 未记录任何明文密码、JWT 密钥或数据库凭据。

## 1. 主机与系统

| 项目 | 值 |
| --- | --- |
| 操作系统 | Microsoft Windows 11 专业工作站版 10.0.26200（AMD Ryzen 9 7945HX，16 物理核 / 32 逻辑核） |
| 内存 | 总 16,450,076 KB（≈15.7 GiB）；测量前空闲 6,922,156 KB，测量后空闲 5,841,724 KB |
| CPU 负载 | 采集时 `Win32_Processor.LoadPercentage`：测量前 34%，测量后 40%（同机并行验收任务导致 CPU 持续占用） |
| 时间基准 | 亚洲/上海 +08:00；MySQL 会话与全局时区均为 `+08:00` |

## 2. 软件版本

| 组件 | 版本 / 路径 |
| --- | --- |
| JDK | `D:\study\jdk18`，`java version "18.0.2.1" 2022-08-18`，HotSpot 64-Bit Server VM 18.0.2.1+1-1 |
| 后端 | `D:\study\cake\backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar`，34,035,932 字节，SHA-256 `F4E9FFE7E168489531BA1435FAC6D73C7CE53A21DA4581A2C797D767345B2ABD` |
| 后端框架 | Spring Boot 3.5.16（`backend/pom.xml` parent）；MyBatis-Plus 3.5.18；mysql-connector-j 8.4.0；内嵌 Tomcat 10.1.55 |
| Node.js | 24.20.0（项目 ENV-01 指定版本，用于数据生成与 HTTP 测时客户端） |
| MySQL 服务端 | 8.0.19，隔离临时实例 `127.0.0.1:3319`（全局 `time_zone=+08:00`，严格 SQL 模式） |
| MySQL 客户端 | `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe`（`8.0.19`，`--default-character-set=utf8mb4`） |
| 数据仓库 | `cake_order_system_phase13_perf`（本轮独占）；六表 10000/25000 等见 [`dataset.md`](dataset.md) |

## 3. 被测后端实例（本任务自行启动的第二实例）

| 项目 | 值 |
| --- | --- |
| 监听 | `127.0.0.1:8082`（`SERVER_ADDRESS=127.0.0.1`，`SERVER_PORT=8082`） |
| 进程 | `java.exe` PID **30000**（`logs/8082.pid`），测量后由 `scripts/stop-backend-8082.ps1` 停止 |
| 启动方式 | `scripts/start-backend-8082.ps1`：dot-source Lead 提供的 `%TEMP%\cake-phase13-acceptance\db.env.ps1` 获取隔离实例连接参数（凭据仅在进程环境使用，不写入任何文件/报告），覆盖 `DB_NAME=DB_TEST_NAME=cake_order_system_phase13_perf`、`SPRING_PROFILES_ACTIVE=dev`、`JAVA_HOME=D:\study\jdk18`，随机 32 字节 Base64 JWT 密钥仅进程内存、不落盘 |
| 启动耗时 | 日志 `Started CakeOrderPlatformApplication in 4.099 seconds`；HTTP 就绪（GET `/api/merchants` 200）用时 5.4 s |
| 连接池 | Hikari `maximum-pool-size=5`、`minimum-idle=1`（`application-dev.yml`，未改动） |
| JVM 参数 | JDK 18 默认参数（未设置 -Xmx 等）；单实例、单客户端测量 |
| 超时扫描 | 通过 Spring 命令行属性覆盖 `--cake.order.timeout-initial-delay-ms=3600000 --cake.order.timeout-scan-ms=3600000` 关闭后台订单超时扫描，避免合成的 status=0 订单在测量期间被后台任务改写。**未修改后端源码/配置**；测量前后 DB 快照逐项一致（`logs/db-during-measurement-verification.json`） |
| SQL 事件日志 | dev profile 启用 `com.cake.platform.sql.events` DEBUG 日志（`SqlEventLog`），console 重定向到 `logs/8082-backend.out.log`；该日志开销包含在每次请求的客户端计时内，对所有场景一致 |

## 4. 同机并行负载（如实记录）

测量窗口为 2026-12-11 20:46:47.989 ～ 20:47:03.469（+08:00，约 15.5 s，130 次计时请求）。该时段同机同时运行：

| 端口 | 进程 | 用途（其他验收任务共享资源，不是本任务启动） |
| --- | --- | --- |
| 8080 | java.exe PID 18448（启动 20:36:24） | 功能验收用后端实例（本任务未调用、未修改） |
| 5173 | node.exe PID 4208（启动 20:42:43） | 前端开发/验收服务（本任务未使用） |
| 3319 | mysqld PID 24936（启动 20:35:01，RSS 约 182 MB） | 隔离临时 MySQL 实例，同时承载其他 Phase 13 验收库（本任务仅访问 `cake_order_system_phase13_perf`） |
| 8082 | java.exe PID 30000 | **本任务被测实例** |

- 采集时另有 node.exe PID 19728/20684、mysqld 进程 5364/6080/10672（其他服务/UService），未确认归属；
  按"同机并行负载"如实记录，未干预其他成员进程。
- 影响：CPU 负载 34%→40%，且测量期间其他验收任务仍可能读写 3319 的其他库。该背景解释了
  `32-hot-recent` 单轮 147.507 ms 的抖动（其余 4 轮 37.9～41.1 ms）；即使该抖动轮次也远低于 2000 ms。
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

## 6. 未使用/未触碰的资源（合规声明）

- 未连接、未操作 **3306** 开发库；未使用 8080 功能验收库 `cake_order_system_phase13_test` 做性能数据构造或测量。
- 未修改 8080/5173 上的其他服务；未新增业务 API、核心表、索引或字段；未修改后端源码、SQL、Mapper、历史报告。
- 本任务只启动/停止了 8082 一个后端实例；数据库只写 `cake_order_system_phase13_perf`，清理后六表归零（见 [`cleanup.md`](cleanup.md)）。
- 未执行任何 Git 写操作。
