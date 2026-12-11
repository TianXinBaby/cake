# Phase 13.1 后端接口文档（Knife4j/OpenAPI）证据目录

本目录只存放 Phase 13.1 后端接口文档改造的本地验证日志与快照，不包含密钥、数据库凭据或业务数据。
验证工作目录为 `backend`，JDK 为 `D:\study\jdk18`（18.0.2.1），Spring Boot 3.5.16。

## 证据文件

| 文件 | 内容 |
| --- | --- |
| `dependency-tree.log` | `.\mvnw.cmd -B dependency:tree` 完整日志；springdoc 仅 2.9.1（webmvc-ui/webmvc-api/common）、knife4j 4.5.0（starter/core/ui）在树中，无 springfox、无 javax.servlet |
| `mvn-test-local.log` | 未设置 `CAKE_MYSQL_TEST_ENABLED` 的 `.\mvnw.cmd -B test`：Tests run 537 / Failures 0 / Errors 0 / Skipped 176，BUILD SUCCESS；`DocProductionClosureTests` 2/2 通过，`OpenApiDocumentationTests` 9 项按环境变量注解跳过 |
| `mvn-package-local.log` | `.\mvnw.cmd -B -DskipTests package`：BUILD SUCCESS，生成可执行 JAR |
| `mvn-test-openapi-mysql-local.log` | 在自建隔离临时 MySQL 8.0.19（127.0.0.1:18100，空库 `cake_docs_smoke_test`）上运行 `-Dtest=OpenApiDocumentationTests`：Tests run 9 / Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS（该实例验证后已停止并删除，未连接 3306 开发库、未使用 3319） |
| `smoke-docs.log` | 最终 JAR 在 `dev` profile、18080 端口的冒烟命令与结果：`/doc.html` 200（text/html，含 knife4j 标识）、`/v3/api-docs` 200 且 operationId 恰为 API-01…API-45、`/v3/api-docs/swagger-config` 200；含临时 MySQL 偏差说明、进程停止与清理记录 |
| `openapi-final.json` | 最终 JAR 冒烟时 `/v3/api-docs` 原始快照（45 个 operation，Info/tags/bearerAuth/请求体/查询参数/错误响应） |
| `swagger-config-final.json` | 冒烟时 `/v3/api-docs/swagger-config` 原始快照 |
| `doc-html-probe.html` | 冒烟时 `/doc.html` 原始 HTML（Knife4j 前端页面） |
| `smoke-app.out.log` / `smoke-app.err.log` | 最终 JAR 冒烟启动、就绪与停止的应用日志 |

## 关键说明

1. **依赖兼容性偏差（已解决）**：任务给出的"knife4j 4.5.0 只引用 springdoc 稳定 API"经实测不完全成立。
   `Knife4jOpenApiCustomizer` 编译时依赖 springdoc 2.3.0 的
   `SpringDocConfigProperties#getGroupConfigs()Ljava/util/List;`，而 springdoc 2.9.1 返回 `java.util.Set`，
   开启 `knife4j.enable=true` 时 `GET /v3/api-docs` 会因 `NoSuchMethodError` 返回 500。
   解决方式：新增 `com.cake.platform.docs.Knife4jCompatibilityConfiguration`，注册同类型的兼容替换 Bean
   （`@ConditionalOnMissingBean` 使 knife4j 自动配置跳过二进制不兼容的 Bean），保留 knife4j 其余自动配置与
   `/doc.html` 前端；兼容实现为空实现（Knife4j 前端调试不依赖该 hook 的 `x-openapi` 分组扩展元数据）。
   该偏差不改变依赖坐标与版本：仍为 knife4j 4.5.0 + springdoc 2.9.1。
2. **冒烟数据库偏差**：项目 `DatabaseConnectionConfiguration` 的 `ApplicationRunner` 会在启动时校验数据库连接，
   因此"注入不存在的 DB 变量 + Hikari 懒连接"无法启动应用。冒烟改用自建临时 MySQL 实例（127.0.0.1:18100，
   仅空库），验证后停止并删除；未连接 3306 开发库，未使用或停止他人 3319 实例，未修改 `database/**` 或执行源 SQL。
3. **测试门禁**：`OpenApiDocumentationTests` 与既有真实 MySQL 套件一致，使用
   `@EnabledIfEnvironmentVariable(named = "CAKE_MYSQL_TEST_ENABLED", matches = "true")`；未开启环境变量时按项目惯例跳过，
   本地非 DB 回归不含该项。真实 MySQL 上已单独运行通过 9/9（见上表）。

> 证据脱敏说明：openapi-final.json 为冒烟时真实保存的 OpenAPI 响应副本；其中接口文档描述里的隔离测试夹具占位口令字面量已替换为 `***REDACTED***`（文档结构与内容未手工构造；该占位口令只用于本机隔离测试环境，非真实生产凭据）。
