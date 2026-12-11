# Phase 13.1 本轮验收环境基线（2026-12-11，Asia/Shanghai）

本文件由 Lead 在 Phase 13.1（Knife4j/OpenAPI 集成与最终验收闭环）开始时记录。只描述本轮真实环境与基线；不冒充任何历史结果。

## 1. 代码与工作区基线（入场，只读检查）

| 项目 | 值 |
| --- | --- |
| 工作目录 | `D:\study\cake` |
| 分支 / HEAD | `main` / `b2c12304b7a890b06e22268f1cddd738fd73c218` |
| 远端 | `origin/main`（`## main...origin/main`） |
| 入场工作区 | 含上一轮 Phase 13 未提交成果（首页 HomeView、综合验收报告、final-acceptance-evidence 等）与本轮新增；全部保留，未清理、未回退 |
| 本轮 Git 写操作 | 全程不执行 add/commit/push/merge/reset/rebase/clean/checkout（只读 `status`/`rev-parse` 等） |

## 2. 运行时版本

| 组件 | 实际值 |
| --- | --- |
| JDK | 18.0.2.1（`JAVA_HOME=D:\study\jdk18`，进程内设置，未改系统环境变量） |
| Spring Boot | 3.5.16（`backend/pom.xml` parent） |
| Node.js / npm | v24.20.0 / 11.19.0（ENV-01） |
| MySQL | 8.0.19（本机既有安装 `C:\Program Files\MySQL\MySQL Server 8.0`，本轮新建隔离临时实例 `127.0.0.1:3319`） |
| Chrome / Edge | 本机真实安装，供 TC-37 与页面矩阵使用 |
| Maven | 项目自带 Maven Wrapper（`backend\mvnw.cmd`） |

## 3. 隔离 MySQL 临时实例（本机 3319，非开发库）

| 项目 | 值 |
| --- | --- |
| 启动方式 | `mysqld --no-defaults --basedir=... --datadir=<临时目录> --port=3319 --bind-address=127.0.0.1 --mysqlx=OFF --skip-log-bin --character-set-server=utf8mb4 --collation-server=utf8mb4_0900_as_cs` |
| 数据目录 | `%TEMP%\cake-phase13_1-acceptance\data`（临时目录；凭据文件在同一临时目录，不进入仓库） |
| root | 仅 127.0.0.1:3319 空密码（临时实例，仅供本轮隔离测试） |
| 应用账号 | `cake131`（随机强口令，仅授予三个临时库；口令只存在临时 `env.ps1`） |
| 全局时区 | `+08:00`；排序规则 `utf8mb4_0900_as_cs`；`lower_case_table_names=1` |
| 开发库 3306 | **本轮从未连接、未读取、未修改**；系统 MySQL80 服务保持原状 |

本轮三个临时库（均由 `database/schema/01_create_tables.sql`、`indexes/02_create_indexes.sql`、`constraints/03_data_constraints.sql` 初始化；初始化时仅在内存替换 `__CAKE_DB_COLLATION__`，**原始 SQL 文件未修改**）：

| 库名 | 用途 | 初始化后六表 |
| --- | --- | --- |
| `cake_order_system_phase13_1_test` | 真实 HTTP / Knife4j / 浏览器 / 手工验证 | 2 用户 / 1 商家 / 4 分类 / 8 商品 / 0 订单 / 0 明细（演示种子「奶油星球」+ ADMIN/MERCHANT 隔离测试账号） |
| `cake_order_system_phase13_1_mysql_test` | 后端 JUnit 真实 MySQL 套件 | 空库（6 表 0 行） |
| `cake_order_system_phase13_1_perf` | 1 万订单性能专项 | 空库（测后清理） |

结构校验：三库各 6 张表；功能库 8 个外键、29 个 CHECK、唯一键与需求索引与 DDL 一致（`information_schema` 实查）。

## 4. 隔离测试账号（仅临时库夹具，密码不写入仓库/报告/截图）

| 角色 | 手机号（username） | 说明 |
| --- | --- | --- |
| ADMIN | 13800000000 | 临时库直接写入的 BCrypt 散列（项目无 ADMIN 创建 API） |
| MERCHANT | 13900000001 | 演示种子店主「奶油星球」，临时库内重置为已知测试散列 |
| CUSTOMER / 第二商家 | 由各验收脚本通过真实 API 注册/创建，按记录 ID 精确清理 | 手机号段由各任务错开使用 |

## 5. 服务拓扑（本轮验收）

| 服务 | 地址 | 说明 |
| --- | --- | --- |
| 后端真实 JAR（新构建） | `http://127.0.0.1:8080` | dev profile，DB 指向 3319 功能库；JWT 密钥进程内注入 |
| Vite 前端 | `http://127.0.0.1:5173` | `/api` 代理 8080（前端本轮未改业务代码） |
| 隔离 MySQL | `127.0.0.1:3319` | 见 §3 |
| 性能后端（独立） | `http://127.0.0.1:8082` | 仅性能任务使用，指向 perf 库 |

## 6. 受保护文件 SHA-256 基线

| 文件 | 本轮开始值 | 说明 |
| --- | --- | --- |
| `第5组+肖琳+蛋糕店订单管理系统需求说明书.docx` | `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7` | 禁止修改 |
| `database/schema/01_create_tables.sql` | `CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902` | 禁止修改 |
| `database/indexes/02_create_indexes.sql` | `0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667` | 禁止修改 |
| `database/constraints/03_data_constraints.sql` | `5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4` | 禁止修改 |
| `frontend/package-lock.json` | `AF9803E0FB863C0599367E905B701615F8C3E1641BA2B786F53E9B29EFEFABB0` | 禁止修改、禁止升级依赖 |
| `backend/pom.xml` | 上一轮基线 `371E047F0B7856996C05A5F871CA60ECDC26F77B60D5FC637E92419EE1C6AF93` | **本轮经负责人授权最小修改**（Knife4j/springdoc 依赖），允许变化；最终哈希与 diff 见闭环报告 |

## 7. 本轮改动授权边界（Lead 记录）

- 允许：`backend/pom.xml`、接口文档配置、安全配置（仅文档路径的安全适配）、接口文档注解、对应测试、文档与证据。
- 禁止：六张核心表、原始 SQL/DDL、原始 DOCX、订单状态机、库存扣减/回补、支付超时规则、REQ-Q04/Q08、DEC-01、ACCEPTED-POLICY-01、3 秒自动刷新、18 页面业务逻辑；不得改前端业务代码；不得升级 Spring Boot/JDK；不得 Git 写操作。
