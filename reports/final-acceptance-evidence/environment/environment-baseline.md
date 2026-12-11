# 本轮验收环境基线（2026-12-11，Asia/Shanghai）

本文件由 Lead 在 Phase 13 完整验收开始时记录，作为本轮测试结果的环境与数据基线。所有结论只代表本轮 2026-12-11 实际环境。

## 1. 代码基线

| 项目 | 值 |
| --- | --- |
| 工作目录 | `D:\study\cake` |
| 分支 | `main` |
| HEAD | `b2c12304b7a890b06e22268f1cddd738fd73c218`（merge: integrate Phase 12 and Phase 13） |
| 远端 | `origin/main`，工作区入场干净（`## main...origin/main`） |
| Git 写操作 | 本轮全程未执行 add/commit/push/merge/reset/rebase/checkout |

## 2. 运行时版本

| 组件 | 实际值 |
| --- | --- |
| Node.js | v24.20.0（ENV-01 基线） |
| npm | 11.19.0 |
| JDK | 18.0.2.1（`D:\study\jdk18`，JAVA_HOME 进程内设置，未改系统环境变量） |
| MySQL | 8.0.19（隔离临时实例，`127.0.0.1:3319`；开发库 3306 的 `cake_order_system` 本轮未连接、未修改） |
| Spring Boot | 3.5.16（后端 JAR `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，34,035,932 字节） |
| Chrome | 158.0.8127.108 |
| Edge | 158.0.4370.61 |

## 3. 前端依赖恢复

`npm.cmd test` / `npm.cmd run build` 曾报 `vitest/vite 不是内部或外部命令`。原因：入场时 `frontend/node_modules` 不完整（缺少可执行 `.bin` 入口）。处理：在 `frontend` 目录执行 `npm.cmd ci`（按 `package-lock.json` 恢复，未升级依赖），随后：

- `npm.cmd test`：36 文件、662 项全部通过；
- `npm.cmd run build`：成功（保留既有 >500 kB chunk 提示）。

## 4. 隔离 MySQL 实例（本机临时，非开发库）

为避免触碰负责人开发数据，本轮未连接 3306 开发库，改用独立临时 MySQL 实例：

| 项目 | 值 |
| --- | --- |
| 安装来源 | 本机既有 MySQL Server 8.0.19（`C:\Program Files\MySQL\MySQL Server 8.0`） |
| 启动方式 | `mysqld --no-defaults --basedir=... --datadir=<临时目录> --port=3319 --bind-address=127.0.0.1 --mysqlx=OFF --skip-log-bin` |
| 数据目录 | `%TEMP%\cake-phase13-acceptance\data`（本轮结束后按收尾记录停止并清理） |
| root | 仅本机 127.0.0.1:3319，空密码（临时实例，仅供本轮测试） |
| 应用账号 | `cake13`@`localhost`/`127.0.0.1`，随机强密码，仅授予三个临时测试库权限；凭据只存在于临时 env 文件，不进入仓库/报告/截图 |
| 会话时区 | `SET GLOBAL time_zone='+08:00'`，数据库工具与连接均使用 +08:00 |
| lower_case_table_names | 1（Windows 默认） |
| collation | `utf8mb4_0900_as_cs`（用户 2026-11-25 确认） |

创建出的三个临时库（均由项目 `database/schema/01_create_tables.sql`、`indexes/02_create_indexes.sql`、`constraints/03_data_constraints.sql` 初始化，DDL 文件中 `__CAKE_DB_COLLATION__` 由初始化脚本在内存替换，**原始 SQL 文件未修改**）：

| 库名 | 用途 | 初始化后数据 |
| --- | --- | --- |
| `cake_order_system_phase13_test` | TC-01～46 真实 HTTP、浏览器验收、手工冒烟 | 六表；演示种子「奶油星球」1 商家/4 分类/8 商品 + 管理员账号（2 用户/1 商家/4 分类/8 商品/0 订单/0 明细） |
| `cake_order_system_phase13_mysql_test` | 后端 JUnit 真实 MySQL 套件 | 六表空库 |
| `cake_order_system_phase13_perf` | 1 万订单性能测试（独立 8082 后端） | 六表空库 |

六表 74 列校验通过（`information_schema`：6 表 / 74 列）。

## 5. 本轮测试账号（仅隔离库）

| 角色 | 账号（手机号） | 密码 | 说明 |
| --- | --- | --- | --- |
| ADMIN | 13800000000 | （本地临时密码，不写入仓库/报告；隔离实例收尾已销毁） | 直接写入隔离库（项目无 ADMIN 创建 API；BCrypt cost 10） |
| MERCHANT | 13900000001 | （本地临时密码，不写入仓库/报告；隔离实例收尾已销毁） | 演示种子「奶油星球」店主，本轮在隔离库内重置为已知 BCrypt 散列 |

CUSTOMER 账号由各成员通过真实注册接口创建，使用本轮唯一手机号段（1391/1392/1393/1394/1395 段），测试结束按记录 ID 清理。密码、JWT、数据库凭据不写入报告、源码或证据文件。

## 6. 运行中的共享服务（Lead 管理）

| 服务 | 地址 | 启动方式 | 说明 |
| --- | --- | --- | --- |
| 后端真实 JAR | `http://127.0.0.1:8080` | `java -jar ...SNAPSHOT.jar`，dev profile，DB 指向 3319 的 `cake_order_system_phase13_test`，JWT 密钥进程内随机生成 | 真实 HTTP/数据库，无 Mock |
| Vite 前端 | `http://127.0.0.1:5173` | `npm.cmd run dev`，`/api` 代理 8080 | 浏览器验收用 |
| 隔离 MySQL | `127.0.0.1:3319` | 独立 mysqld 实例 | 见上 |

## 7. 受保护文件 SHA-256 基线（本轮开始）

| 文件 | SHA-256 |
| --- | --- |
| `第5组+肖琳+蛋糕店订单管理系统需求说明书.docx` | `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7` |
| `database/schema/01_create_tables.sql` | `CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902` |
| `database/indexes/02_create_indexes.sql` | `0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667` |
| `database/constraints/03_data_constraints.sql` | `5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4` |
| `frontend/package-lock.json` | `AF9803E0FB863C0599367E905B701615F8C3E1641BA2B786F53E9B29EFEFABB0` |
| `backend/pom.xml` | `371E047F0B7856996C05A5F871CA60ECDC26F77B60D5FC637E92419EE1C6AF93` |

收尾时将复核以上哈希不变（本轮允许新增/修改业务源码、文档与测试证据，但不改原始 DOCX、DDL、依赖锁与 pom）。

## 8. 数据库基线（功能测试库，本轮开始）

| sys_user | cake_merchant | cake_category | cake_product | cake_order | cake_order_item |
| --- | --- | --- | --- | --- | --- |
| 2 | 1 | 4 | 8 | 0 | 0 |

最终清理与六表核对结果见 Phase 13 最终验收报告与各证据目录 cleanup 记录。
