# Phase 13.1 环境、构建与 TC-37 基础设施证据

本目录记录 Phase 13.1（Knife4j/OpenAPI 集成与最终验收闭环）本轮真实环境、最终构建、生产环境关闭验证与隔离数据库操作证据。所有数字均为本轮（2026-12-11，Asia/Shanghai）实际执行结果，历史 Phase 13 结果不冒充本轮结果。

## 1. 隔离 MySQL 8.0.19 临时实例（本机 3319）

| 项目 | 实际值 |
| --- | --- |
| 安装来源 | `C:\Program Files\MySQL\MySQL Server 8.0`（既有安装） |
| 启动方式 | `mysqld --no-defaults --basedir=... --datadir=<TEMP> --port=3319 --bind-address=127.0.0.1 --mysqlx=OFF --skip-log-bin --character-set-server=utf8mb4 --collation-server=utf8mb4_0900_as_cs` |
| 数据目录 | `%TEMP%\cake-phase13_1-acceptance\data`（收尾后停止并清理） |
| root | 仅 127.0.0.1:3319 空密码（临时实例） |
| 应用账号 | `cake131`（随机强口令，仅三库权限；口令只在 TEMP `env.ps1`，不入仓库/证据） |
| 全局时区 | `+08:00` |
| 版本/排序规则 | MySQL 8.0.19 / `utf8mb4_0900_as_cs` / `lower_case_table_names=1` |
| 开发库 3306 | 本轮**从未连接、未读取、未修改** |

初始化脚本与结果：

- 初始化脚本：[setup-mysql-3319.ps1](setup-mysql-3319.ps1)（UTF-8 BOM 保存，Windows PowerShell 5.1 兼容；用 `cmd /c` 文件重定向执行 mysql 客户端，避免 PS 5.1 `Start-Process -RedirectStandardInput` 挂起）
- 停止/清理脚本：[stop-mysql-3319.ps1](stop-mysql-3319.ps1)（校验 3319 端口与 TEMP 路径后正常 shutdown / 删除临时目录）
- 初始化日志：[setup.log](setup.log)、[setup-console.log](setup-console.log)、`instance.json`
- 三库均由项目 `database/schema/01_create_tables.sql`、`indexes/02_create_indexes.sql`、`constraints/03_data_constraints.sql` 初始化；初始化时仅在内存替换 `__CAKE_DB_COLLATION__`，**原始 SQL 文件 SHA-256 未变**（见 [environment-baseline.md](environment-baseline.md) §6）
- 功能库结构校验：6 表 / 8 外键 / 29 CHECK；种子基线 **2/1/4/8/0/0**

| 库 | 用途 | 本轮结束时六表 |
| --- | --- | --- |
| `cake_order_system_phase13_1_test` | 真实 HTTP、Knife4j、浏览器、手工验证 | 2/1/4/8/0/0（种子基线） |
| `cake_order_system_phase13_1_mysql_test` | 后端 JUnit 真实 MySQL 套件 | 0/0/0/0/0/0 |
| `cake_order_system_phase13_1_perf` | 1 万订单性能专项 | 由 performance 任务清理并记录 |

## 2. 最终 JAR 构建（本轮真实构建产物）

| 项目 | 实际值 |
| --- | --- |
| 构建命令 | `backend`: `$env:JAVA_HOME='D:\study\jdk18'`；`.\mvnw.cmd -B test`（`CAKE_MYSQL_TEST_ENABLED=true`、`DB_TEST_NAME=cake_order_system_phase13_1_mysql_test`）→ `.\mvnw.cmd -B -DskipTests package` |
| 测试结果 | **Tests run: 633, Failures: 0, Errors: 0, Skipped: 0，BUILD SUCCESS**（既有 622 项 + 新增 11 项，无删除/跳过/弱化） |
| 测试日志 | [mvn-test-mysql-final.log](../backend-mysql/mvn-test-mysql-final.log)（本轮最终）；首次同版本运行 [mvn-test-mysql.log](../backend-mysql/mvn-test-mysql.log) |
| 打包结果 | **BUILD SUCCESS**；[mvn-package-final.log](../backend-mysql/mvn-package-final.log) |
| 最终 JAR | `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`；41,085,067 字节；2026-12-11 22:38:43；**SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`** |
| 启动服务 | [start-backend-8080.ps1](start-backend-8080.ps1)，dev profile，127.0.0.1:8080，启动耗时 5.4 s；进程与 JAR 哈希记录见 [backend-8080-info.txt](backend-8080-info.txt) |

> 说明：打包曾在旧 8080 进程运行期间失败一次（Windows 对正在运行的 JAR 文件加锁，`spring-boot:repackage` 无法重命名）；已先停止旧进程再重新打包，最终 JAR 为上述哈希，**所有验收均针对该最终 JAR 执行**。该过程记录在 `mvn-package-final.log` 与本节。

## 3. 依赖选型与依赖树

| 依赖 | 版本 | 依据 |
| --- | --- | --- |
| `com.github.xiaoymin:knife4j-openapi3-jakarta-spring-boot-starter` | 4.5.0 | 官方最新 Jakarta starter；编译目标 Java 17，兼容 JDK 18 |
| `org.springdoc:springdoc-openapi-starter-webmvc-ui` | 2.9.1 | Spring Boot 3.5.16 / Spring Framework 6.2 支持线；knife4j 4.5.0 传递的 springdoc 2.3.0 与 Boot 3.5 不兼容，故排除后显式引入**唯一** springdoc 版本 |
| Spring Boot / JDK | 3.5.16 / 18 | 未升级（本轮禁止） |
| springfox / javax.servlet | 无 | dependency:tree 已核对 |

完整依赖树：[../backend/dependency-tree.log](../backend/dependency-tree.log)（springdoc 仅 2.9.1；knife4j-core / knife4j-openapi3-ui 4.5.0；无 springfox、无 `javax.servlet`）。

**兼容性说明（重要）**：knife4j 4.5.0 与 springdoc 2.9.1 存在一处二进制不兼容（`SpringDocConfigProperties#getGroupConfigs()` 在 2.3.0 返回 `List`、2.9.1 返回 `Set`），导致 `knife4j.enable=true` 时 `/v3/api-docs` 抛 `NoSuchMethodError`。本轮以 `com.cake.platform.docs.Knife4jCompatibilityConfiguration` 注册同名类型的兼容 Bean（knife4j 自动配置为 `@ConditionalOnMissingBean`），仅替换空实现的分组扩展 hook，不影响 Knife4j UI 在线调试、/doc.html 与 45 接口文档。详见 [../backend/README.md](../backend/README.md)。

## 4. 接口文档端点验证（dev，最终 JAR）

| 检查 | 结果 |
| --- | --- |
| `GET /doc.html` | **200**，`text/html`，正文含 knife4j UI 资源 |
| `GET /v3/api-docs` | **200**，`application/json`，107,141 字节；`info.title=蛋糕店订单管理系统 API`、`info.version=V1.1`；**45 个 operation，operationId 恰为 API-01…API-45** |
| `GET /v3/api-docs/swagger-config` | **200**，JSON |
| 匿名公开接口 | `GET /api/merchants` → 200；`GET /api/products?...` → 200 |
| 匿名受保护接口 | `/api/users/me`、`/api/admin/**`、`/api/orders` → 401（code 40102） |

TC-37 的完整在线调试证据（Chrome/Edge 截图、页面内登录与 JWT 调试、权限拒绝记录）由 `reports/phase13_1-evidence/knife4j/` 提供。

## 5. 生产环境默认关闭接口文档（prod profile，最终 JAR 实测）

验证脚本：[verify-prod-docs-closed.ps1](verify-prod-docs-closed.ps1)（启动最终 JAR 于 127.0.0.1:8081，`spring.profiles.active=prod`；仅将 JDBC URL 的 SSL 模式覆盖为 PREFERRED 以便连接本机自签名临时 MySQL，文档开关全部来自 `application-prod.yml` 未改）。
原始结果：[prod-closure-http.json](prod-closure-http.json)、应用日志 `prod-closure-app.out.log` / `.err.log`。

| 探测（prod profile） | 结果 |
| --- | --- |
| `GET /doc.html`（匿名） | **401**（不返回任何文档内容） |
| `GET /v3/api-docs`（匿名） | **401** |
| `GET /v3/api-docs/swagger-config`（匿名） | **401** |
| `GET /swagger-ui/index.html`（匿名） | **401** |
| `GET /knife4j/config`（匿名） | **401** |
| `GET /doc.html`（已认证 ADMIN） | **403**（安全链显式 `denyAll`，非仅“未链接”） |
| `GET /v3/api-docs`（已认证 ADMIN） | **403** |
| `GET /api/merchants`、`GET /api/products`（匿名业务接口） | **200**（业务未受影响） |
| `POST /api/auth/login`（ADMIN） | **200** |
| `GET /api/admin/merchants`（ADMIN） | **200** |

配置依据：`application-prod.yml` 中 `springdoc.api-docs.enabled=false`、`springdoc.swagger-ui.enabled=false`、`knife4j.enable=false`、`knife4j.production=true`；`AuthenticationConfiguration` 仅在 dev/mysql-test 放行文档路径，prod 对文档路径 `denyAll`。开发环境默认（`spring.profiles.default=dev`）保持文档可用。

## 6. 本轮环境脚本清单

| 脚本 | 作用 |
| --- | --- |
| [setup-mysql-3319.ps1](setup-mysql-3319.ps1) | 重建隔离 MySQL 3319 与三库、种子、临时账号与 `env.ps1` |
| [stop-mysql-3319.ps1](stop-mysql-3319.ps1) | 正常 `mysqladmin shutdown` + 校验端口/路径后清理 TEMP 数据与凭据 |
| [start-backend-8080.ps1](start-backend-8080.ps1) | 用最终 JAR 启动 8080（dev profile、隔离库），记录 PID/启动耗时/JAR SHA-256 |
| [verify-prod-docs-closed.ps1](verify-prod-docs-closed.ps1) | prod profile 下文档与调试入口关闭的真实 HTTP 验证 |

## 7. 边界与后续

- 本目录所有操作只作用于本机隔离实例 `127.0.0.1:3319` 与临时 `%TEMP%` 目录；开发库 `127.0.0.1:3306/cake_order_system` 未连接、未修改。
- 临时实例、TEMP 数据目录、临时凭据与 8080 服务在最终收尾时停止/清理；收尾结果见 [final-verification.md](final-verification.md)（收尾时生成）。
- 课程项目验收通过不等于正式生产环境部署完成；本轮未部署生产环境。

> 证据脱敏说明：prod-closure-http.json 中 ADMIN 登录响应正文包含的 JWT token 值已在落盘后替换为 `***REDACTED***`（登录成功/HTTP 200 的事实不变，token 本身已随临时实例销毁而过期，不写入任何交付物）。
