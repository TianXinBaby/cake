# Phase 13.1 Knife4j/OpenAPI 集成与 TC-37 专项验收报告

- 阶段：Phase 13.1（TC-37 Knife4j/OpenAPI 在线接口调试补齐）
- 日期：2026-12-11（Asia/Shanghai）
- 项目目录：`D:\study\cake`
- 代码基线：`main` @ `b2c12304b7a890b06e22268f1cddd738fd73c218`（本轮未执行任何 Git 写操作）
- 本轮授权：负责人明确授权补齐 TC-37 的 Knife4j/OpenAPI 在线接口调试，允许对 `backend/pom.xml`、接口文档配置、安全配置、接口文档注解及对应测试进行最小范围修改；不重新开发首页与已有业务功能
- 最终 JAR：`backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,067 B，2026-12-11 22:38:43 构建，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`
- **结论：TC-37 PASS；Phase 13.1 专项 PASS（待负责人审核）。** 本报告所有数字均为本轮真实执行结果，不冒充历史结果。

## 1. 背景与目标

上一轮 [Phase 13 最终验收报告](PHASE_13_FINAL_ACCEPTANCE_REPORT.md)（保留原文）结论为 PARTIAL：TC-01～46 合并口径 45 PASS / 0 FAIL / 1 BLOCKED，唯一阻塞为 **TC-37 的 Knife4j/OpenAPI 在线调试子项**（当时 `backend/pom.xml` 无 springdoc/knife4j 依赖，`/doc.html`、`/v3/api-docs` 不可用）。本轮按负责人授权补齐该功能，并完成 TC-37 全部要求与最终版本的回归验收。

原始需求对应条款：

- 2.3 技术选型“其他：JWT、Knife4j、ECharts”；
- 5 章“接口文档须包含每个端点的示例、鉴权、枚举及错误码”；
- NFR“接口文档可在 Knife4j 在线调试”；
- 8.1(4)“前后端分别启动，数据库初始化可重建，测试数据可复现，**Knife4j 可调试授权接口**”；
- 9 章交付“45 项 Knife4j 接口说明”；
- TC-37“按 README 重建数据库、分别启动前后端并核对 Knife4j；六张表及商家归属约束、索引完整；45 项接口与实现一致，测试记录可追溯”。

## 2. 依赖集成（选型、依据、依赖树）

### 2.1 最终依赖

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| `com.github.xiaoymin:knife4j-openapi3-jakarta-spring-boot-starter` | **4.5.0** | 官方 Knife4j OpenAPI3 Jakarta Starter（最新发布版本，编译目标 Java 17，兼容 JDK 18 / Jakarta Servlet） |
| `org.springdoc:springdoc-openapi-starter-webmvc-ui` | **2.9.1** | 显式引入的**唯一** springdoc 版本；适配 Spring Boot 3.5.16 / Spring Framework 6.2 支持线 |

`backend/pom.xml` 新增 properties：`knife4j.version=4.5.0`、`springdoc.version=2.9.1`；引入 knife4j starter 时用 `<exclusions>` 排除其传递的 `springdoc-openapi-starter-webmvc-ui`（该传递版本为 2.3.0，与 Boot 3.5 不兼容），改为显式引用 2.9.1。未升级 Spring Boot（3.5.16）与 JDK（18），未新增其他无关依赖。

### 2.2 依赖树核对（`.\mvnw.cmd -B dependency:tree`，完整日志 `reports/phase13_1-evidence/backend/dependency-tree.log`）

```
+- org.springdoc:springdoc-openapi-starter-webmvc-ui:jar:2.9.1:compile
|  +- org.springdoc:springdoc-openapi-starter-webmvc-api:jar:2.9.1:compile
|  |  \- org.springdoc:springdoc-openapi-starter-common:jar:2.9.1:compile
+- com.github.xiaoymin:knife4j-openapi3-jakarta-spring-boot-starter:jar:4.5.0:compile
|  +- com.github.xiaoymin:knife4j-core:jar:4.5.0:compile
|  \- com.github.xiaoymin:knife4j-openapi3-ui:jar:4.5.0:compile
```

核对结论：springdoc 仅出现 2.9.1 单一版本（无重复/冲突版本）；无 Springfox；无 `javax.servlet` 组件；knife4j 4.5.0 相关 artifact 齐全。

### 2.3 已发现并处理的二进制兼容问题（重要偏差，如实记录）

任务假设“knife4j 4.5.0 与 springdoc 2.9.1 兼容”，**实测不成立**：knife4j 4.5.0 编译期调用 `SpringDocConfigProperties#getGroupConfigs()` 返回 `List`，springdoc 2.9.1 返回 `Set`；`knife4j.enable=true` 时 `GET /v3/api-docs` 抛 `NoSuchMethodError`（500，已复现）。

处理方式（最小补偿，不改变依赖坐标与版本）：新增 `com.cake.platform.docs.Knife4jCompatibilityConfiguration`，以同类型 Bean 注册 `CompatibleKnife4jOpenApiCustomizer`（仅将不兼容的分组扩展 hook 覆盖为空实现），knife4j 自动配置为 `@ConditionalOnMissingBean` 因而跳过其不兼容 Bean。Knife4j 前端 UI、`/doc.html`、在线调试与 45 接口文档均不受影响；`/v3/api-docs` 由 500 恢复为 200。该补偿代码为接口文档专用，不含业务逻辑。

> 风险归档：该 shim 是本轮唯一“非原计划”的新增代码，已纳入代码审查范围；若后续升级 springdoc/knife4j 至匹配组合，可移除。生产环境 `knife4j.enable=false` 时该 Bean 不注册。

## 3. 接口文档配置

### 3.1 文档内容（`com.cake.platform.docs.OpenApiConfiguration`）

- 标题：`蛋糕店订单管理系统 API`；版本：`V1.1`；服务器：`http://127.0.0.1:8080`（本地开发与调试）。
- 中文说明包含：三类角色与访问范围、鉴权方式（JWT Bearer，除 7 个公开接口外均需认证，2 小时有效期、token_version 失效规则）、统一响应结构 `code/msg/data`、ID/金额/时间/枚举格式约定、**27 条实际业务错误码表**（从 `exception/*ErrorCode.java` 核实，非编造）、成功/参数错误/业务失败示例 JSON、Knife4j 在线调试步骤。
- 安全方案：`bearerAuth`（`type=http`、`scheme=bearer`、`bearerFormat=JWT`）。

### 3.2 45 个业务接口的组织（10 个中文模块）

| 序号 | Tag 名称 | 覆盖 API |
| --- | --- | --- |
| 1 | 用户认证与个人资料 | API-01、10、11、12、13、14（6） |
| 2 | 公开商家与商品浏览 | API-02、15、16、33、34（5） |
| 3 | 顾客订单及模拟支付 | API-06、23、24、25、26（5） |
| 4 | 商家商品、分类和库存 | API-03、04、05、17、18、19、20、21、22、29、30、31（12） |
| 5 | 商家订单履约 | API-07、08、27、28、41（5） |
| 6 | 商家销售统计 | API-09、32（2） |
| 7 | 平台商家管理 | API-35、36、37、38（4） |
| 8 | 平台用户管理 | API-39、40（2） |
| 9 | 平台订单查询 | API-42、43（2） |
| 10 | 平台销售统计 | API-44、45（2） |
| 合计 | — | **45** |

每个操作均标注 `operationId = API-XX`（机器可核对的 45 接口锚点）、中文 summary、中文 description（含鉴权要求、可枚举值、该接口实际业务错误码清单）；查询参数用 `@Parameter` 逐项声明（名称/说明/示例/枚举/边界，与后端请求白名单一致）；请求体用文档专用 schema（18 个纯文档类，字段名/类型/必填/示例与 DTO 白名单一致）；成功响应由真实 `ApiResponse<XxxView>` 返回类型生成，公共错误响应统一为 `ErrorResponse`（code/msg/data.fieldErrors），并为每个操作补齐 400/401/403/404/409/423/500 文档项。**文档由实际 Controller 通过 springdoc 生成，不是静态伪造文档**；公开接口（API-01/02/10/15/16/33/34）在 OpenAPI 中无 security 要求，其余 38 个继承 `bearerAuth`。

### 3.3 安全配置（仅文档路径的最小适配）

- dev / mysql-test：仅对文档 GET 资源（`/doc.html`、`/webjars/**`、`/v3/api-docs`、`/v3/api-docs/**`、`/swagger-ui/**`、`/knife4j/**` 等）追加 `permitAll`。
- 其他任意 profile（含 prod）：对同一批文档路径 `denyAll`（所有调用者，包括已认证管理员）。
- 原有 JWT 认证、`/api/admin/**`→ADMIN、`/api/merchant/**`→MERCHANT、`/api/orders*`→CUSTOMER、公开 GET 白名单与各 Service 的 DB 身份/角色/归属/账号状态校验**全部保持不变**；未对 `/api/**` 设置 permitAll，未关闭 JWT。
- prod `application-prod.yml`：`springdoc.api-docs.enabled=false`、`springdoc.swagger-ui.enabled=false`、`knife4j.enable=false`、`knife4j.production=true`。

## 4. 45 业务接口与 OpenAPI 一致性核对

依据原始 API-01～45 清单，逐项核对 HTTP Method、路径、operationId、tag、鉴权要求、是否存在于真实 OpenAPI、控制器源码真实路由与操作数（不是只数 URL）。完整逐项矩阵见 [api-matrix.md](phase13_1-evidence/knife4j/api-matrix.md) 与 [api-matrix.json](phase13_1-evidence/knife4j/api-matrix.json)。

| 核对项 | 结果 |
| --- | --- |
| 期望 API 数 / 实际矩阵数 | 45 / 45 |
| 45 个 method+path 去重后的业务路径数 | 37（**按实际操作数统计为 45**，未以 URL 数冒充接口数） |
| OpenAPI 业务 path / operation | 37 / **45** |
| 文档端点 operation（已排除出业务统计） | 0 |
| operationId 完全匹配 | 45/45（无缺失、无重复、无多出） |
| tag 数 / 与任务书 10 模块一致 | 10 / 一致（实际 tag 带 `1.`～`10.` 序号前缀，比较时归一化） |
| 控制器源码路由缺失 | 0 |
| 公开接口 security 为空 / 其余为 bearerAuth | 7/7、38/38 |
| 矩阵总结论 | **PASS** |

## 5. TC-37 专项验收（逐条真实执行）

| # | 要求 | 实际执行与结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 启动最终 JAR | 最终 JAR 于 127.0.0.1:8080 启动（dev profile、隔离 MySQL 3319），启动 5.4 s | `reports/phase13_1-evidence/environment/backend-8080-info.txt` |
| 2 | 检查 /doc.html | **200**，`text/html`，正文含 Knife4j UI（webjars 资源、app 挂载点） | `knife4j/summary.md`、`knife4j/openapi-info.json` |
| 3 | 检查 /v3/api-docs | **200** `application/json`，107,141 字节；title/version 正确；业务 operation=45 | `knife4j/openapi.json`（原始响应保存）、`knife4j/openapi-info.json` |
| 4 | 核对 45 个业务接口 | 45/45 矩阵 PASS（method/path/operationId/tag/鉴权/操作数） | `knife4j/api-matrix.md`、`api-matrix.json` |
| 5 | 使用真实 Chrome 和 Edge 打开 Knife4j | 真实 Chrome 158.0.8127.108 + Edge 158.0.4370.61（headless=new，CDP 驱动）；各 12 张截图 | `knife4j/browser/chrome/`、`knife4j/browser/edge/` |
| 6 | 在线执行登录接口 | 在 Chrome 与 Edge 页面 UI 中打开 API-01 → 调试 → 填写请求体 → 发送；**页面响应面板显示真实 HTTP 200 + JWT 响应正文**；CDP Network 证明请求由页面真实发出 | `browser/*/05-api-01-login-response-200.png`、`browser/*/*-network-debug.json` |
| 7 | 配置 JWT | 通过 Knife4j 全局参数/Authorize 能力注入 `Authorization: Bearer <token>`；CDP 证明页面后续请求头携带 Bearer | `browser/*/06-auth-config.png`、`06b-authorize-page.png`、`browser/*/*-network-debug.json` |
| 8 | 在线调试三种角色代表性接口 | 页面 UI 内：ADMIN `GET /api/admin/orders` → 200；MERCHANT `GET /api/merchant/orders` → 200；CUSTOMER `GET /api/orders` → 200（状态码与响应正文均来自页面响应面板） | `browser/*/07/09/10-*.png`、`browser/*/*-evidence.json` |
| 9 | 验证匿名和越权拒绝 | 页面 UI：匿名 `GET /api/users/me` → 401；CUSTOMER 调 `GET /api/merchant/products` → 403。另有真实 HTTP 权限矩阵 8/8 PASS | `browser/*/08/11-*.png`、`knife4j/permission-records.md` |
| 10 | 验证真实 HTTP 响应 | 文档页调试响应显示真实 HTTP 状态码与响应正文；全部截图/日志来自真实 JAR + 隔离 MySQL，无 Mock | `knife4j/http-log.jsonl`、`knife4j/browser/` |
| 11 | 验证生产环境默认关闭接口文档 | prod profile 实测：匿名 `/doc.html`、`/v3/api-docs`、`/v3/api-docs/swagger-config`、`/swagger-ui/**`、`/knife4j/config` 全部 **401**；已认证 ADMIN 访问 `/doc.html`、`/v3/api-docs` 为 **403**（安全链显式 denyAll）；业务 API 与登录仍 200 | `reports/phase13_1-evidence/environment/prod-closure-http.json` |

**TC-37 判定：PASS。** 专项脚本 `frontend/src/shop/knife4j-acceptance.mjs` 退出码 0；检查统计：HTTP 16 PASS、矩阵 8 PASS、Chrome 40 PASS、Edge 40 PASS、浏览器公共 2 PASS、清理 1 PASS，**合计 107 PASS / 0 FAIL / 0 BLOCKED**。

## 6. 权限与安全（§7 八条逐项）

| # | 验证点 | 结果 | 实际表现 |
| --- | --- | --- | --- |
| 1 | 匿名访问公开商家接口 | PASS | `GET /api/merchants` 200（code 200）；OpenAPI 中 API-02/15/16/33/34 无 security |
| 2 | CUSTOMER 查询本人订单 | PASS | 真实 HTTP 与页面 UI 均 200（API-23） |
| 3 | MERCHANT 查询本店订单 | PASS | 真实 HTTP 与页面 UI 均 200（API-07） |
| 4 | ADMIN 查询平台订单 | PASS | 真实 HTTP 与页面 UI 均 200（API-42） |
| 5 | 未认证访问受保护接口被拒绝 | PASS | `GET /api/users/me`、`GET /api/admin/orders` → 401（code 40102） |
| 6 | CUSTOMER 越权访问商家接口被拒绝 | PASS | `GET /api/merchant/orders` → 403（code 40302） |
| 7 | MERCHANT 越权访问平台接口被拒绝 | PASS | `GET /api/admin/orders` → 403（code 40302） |
| 8 | ADMIN 不得执行商家履约操作 | PASS | `POST /api/merchant/orders/{id}/accept` → 403（code 40302） |

逐条证据见 [permission-records.md](phase13_1-evidence/knife4j/permission-records.md)。全部手机号打码、Authorization/JWT/密码不入证据。

## 7. 后端回归与重新打包

| 检查 | 命令/环境 | 结果 |
| --- | --- | --- |
| 依赖树 | `backend`: `.\mvnw.cmd -B dependency:tree` | 见 §2.2，唯一 springdoc 2.9.1 |
| 全量测试（真实 MySQL） | `CAKE_MYSQL_TEST_ENABLED=true`、`DB_TEST_NAME=cake_order_system_phase13_1_mysql_test`、隔离 MySQL 8.0.19@3319、JDK 18：`.\mvnw.cmd -B test` | **Tests run: 633, Failures: 0, Errors: 0, Skipped: 0，BUILD SUCCESS**（历史 622 项全部保留 + 新增 11 项：OpenApiDocumentationTests 9 项、DocProductionClosureTests 2 项） |
| 打包 | `.\mvnw.cmd -B -DskipTests package` | **BUILD SUCCESS**，最终 JAR 41,085,067 B / SHA-256 `99B0211C…349A` |
| 测试日志 | — | `reports/phase13_1-evidence/backend-mysql/mvn-test-mysql-final.log`、`mvn-package-final.log` |
| 新增测试内容 | `OpenApiDocumentationTests`（MockMvc 真实请求 /v3/api-docs、/doc.html、swagger-config；45 operationId 与 method+path 硬编码期望表全等；tag/security/requestBody/参数/响应断言） | 9/9 PASS（含在 633 项内） |
| 配置闭包测试 | `DocProductionClosureTests`（YamlPropertiesFactoryBean 断言 prod 三开关关闭、dev 开启） | 2/2 PASS |
| 测试保护 | 未删除、未跳过、未弱化既有测试；历史 622 项全部执行且通过 | 通过 |

## 8. 生产环境关闭验证（真实 HTTP）

详见 [环境证据 README](phase13_1-evidence/environment/README.md) §5 与原始结果 [prod-closure-http.json](phase13_1-evidence/environment/prod-closure-http.json)。要点：prod profile 下文档/调试入口对匿名 401、对已认证管理员 403；业务接口与登录 200，证明关闭文档未影响业务。生产部署/证书仍未执行（本轮无部署授权），不得写成“已部署生产”。

## 9. 变更文件清单

| 类别 | 文件 |
| --- | --- |
| 依赖 | `backend/pom.xml`（新增 2 条依赖、2 个 version properties） |
| 文档配置（新增） | `backend/src/main/java/com/cake/platform/docs/OpenApiConfiguration.java`、`OpenApiOperationCatalog.java`、`Knife4jCompatibilityConfiguration.java`、`schemas/` 18 个纯文档请求体类 |
| 控制器注解 | 12 个 Controller（仅新增 swagger 注解/import 与签名换行，无业务逻辑改动） |
| 安全配置 | `backend/src/main/java/com/cake/platform/config/AuthenticationConfiguration.java`（文档路径 dev/mysql-test permitAll、其余 profile denyAll；既有规则不变） |
| 应用配置 | `application.yml`、`application-dev.yml`、`application-prod.yml`（文档开关与中文语言） |
| 测试（新增） | `backend/src/test/java/com/cake/platform/docs/OpenApiDocumentationTests.java`、`DocProductionClosureTests.java` |
| 验收工具/证据 | `frontend/src/shop/knife4j-acceptance.mjs`（新增，TC-37 专项脚本）、`reports/phase13_1-evidence/backend/`、`reports/phase13_1-evidence/environment/`、`reports/phase13_1-evidence/knife4j/` |

未修改：`database/**` 与任何 SQL/DDL、原始 DOCX、`frontend/**` 业务代码、既有测试、DTO/VO/service/mapper/entity 业务逻辑、订单状态机/库存/支付/统计规则。

## 10. 遗留风险与已知限制

1. **knife4j 4.5.0 ↔ springdoc 2.9.1 二进制兼容 shim**：为接口文档专项补偿代码，需保持关注；如未来升级到官方匹配版本可移除。生产 `knife4j.enable=false` 不注册该 Bean。
2. **prod 关闭验证方式**：为连接本机自签名临时 MySQL，仅将 JDBC URL 的 SSL 模式覆盖为 PREFERRED；文档关闭开关全部来自 `application-prod.yml` 未改。生产环境未部署，未做真实生产证书/域名验证。
3. **TC-37 在 acceptance 脚本中的历史硬编码**：`phase13-acceptance.mjs` 的 TC-37 第 3 步仍按历史原因硬编码 BLOCKED（脚本未改）；该子项已由本报告 §5 的专项真实证据补齐并合并判定为 PASS，本报告如实区分“脚本文本”与“实际证据”。
4. **tag 名称带序号前缀**：实际 tag 为 `1. 用户认证与个人资料`…`10. 平台销售统计`，在矩阵比较时归一化前缀；与任务书 10 模块语义一致。
5. 课程项目验收通过不等于正式生产部署完成；本轮未部署生产环境。

## 11. 结论

- **TC-37：PASS**（11 项要求逐条真实执行，107/107 专项检查通过）。
- **Phase 13.1（Knife4j/OpenAPI 集成）：PASS（待负责人审核）**。
- 45/45 业务 API 与实际 OpenAPI 文档一致；JWT Bearer 可在 Knife4j 页面真实调试；三角色权限边界无退化；生产环境默认关闭接口文档与调试入口已实测。
- 最终 JAR 已重新构建（SHA-256 `99B0211C…349A`），后端 633 项回归通过；最终版本的完整 TC-01～46、前端、浏览器矩阵与万单性能回归见 [Phase 13 最终闭环报告](PHASE_13_FINAL_CLOSURE_REPORT.md)。

## 12. 证据索引

| 证据 | 路径 |
| --- | --- |
| 依赖树 | `reports/phase13_1-evidence/backend/dependency-tree.log` |
| 后端测试/构建 | `reports/phase13_1-evidence/backend-mysql/mvn-test-mysql-final.log`、`mvn-package-final.log` |
| 环境与最终 JAR | `reports/phase13_1-evidence/environment/`（README、instance、backend-8080-info、prod-closure-http.json） |
| OpenAPI 原始 JSON / 摘要 | `reports/phase13_1-evidence/knife4j/openapi.json`、`openapi-info.json`、`openapi-swagger-config.json` |
| 45 API 矩阵 | `reports/phase13_1-evidence/knife4j/api-matrix.md`、`api-matrix.json` |
| 真实 HTTP 日志（脱敏） | `reports/phase13_1-evidence/knife4j/http-log.jsonl`、`http-checks.json` |
| Chrome/Edge 截图与在线调试 | `reports/phase13_1-evidence/knife4j/browser/chrome/`、`browser/edge/`（各 12 张） |
| 权限验证记录 | `reports/phase13_1-evidence/knife4j/permission-records.md` |
| 专项总结 | `reports/phase13_1-evidence/knife4j/summary.md` |
