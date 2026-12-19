# Phase 0 至 Phase 13 开发计划

## 实际开发成果与原计划对照（2026-12-12 文档增补）

本计划面向校园与社区的多店订购场景。顾客从一家店选购并模拟支付，商家独立处理本店的制作、配送或自提，平台统一管理店铺与顾客，只读查询订单和统计。实际交付保留五模块、20 项功能、45 个接口、六张核心表和 UI-01～17，另有独立首页，共 18 页。

**阅读顺序**　下文各阶段的“本轮”“当前”和停止点均按原日期理解。原计划的开发顺序和归属见“阶段与接口、页面归属总览”，实际 Phase 8 和 9.1 的跨阶段交付见“实际执行进度与原计划映射”。本节只增补交付差异和验收条件，历史测试均未在本次审查重跑。逐项状态见[完整性审查报告](../../reports/PROJECT_PLAN_COMPLETENESS_AUDIT.md)。

### 阶段交付与技术架构

| 原阶段 | 实际交付及追踪依据 |
| --- | --- |
| Phase 0～2 | [需求说明书](../../第5组+肖琳+蛋糕店订单管理系统需求说明书.docx)第 9.2 节登记变更，[分析设计报告](../../Web应用开发项目分析设计报告.docx)第 3～8 章说明实现。前后端分开启动，Vite 代理 `/api`，Spring MVC 控制器经服务和 Mapper 访问 InnoDB。六表、74 列及同店约束由 TC-37 重建核验，正式账号初始化另列。 |
| Phase 3～8 | 认证、店铺与顾客管理、公开目录、库存、下单、模拟支付、履约和统计按原接口表交付。实际 Phase 8 补齐商家查询和履约，9.1 补齐平台查询及统计。订单按创建时间查询，销售仅按已完成订单的完成时间统计。 |
| Phase 9～12 | 三端复用公共布局、状态、时间线及图表容器。顾客及共用 9 页、商家 4 页、平台 4 页已接入。早期 UI-06/16/17 待办由 Phase 11、12 承接。Phase 10～12 原报告保留 PARTIAL，真实接口、数据库与页面联调见后续 Phase 13。 |
| Phase 13 与 13.1 | 先交付 UI-03 补充和独立首页，再完成系统联调。Knife4j 原属 Phase 1 技术准备和 Phase 13 验收，实际由 13.1 补齐。首页和订单提醒扩展交互，不增设 API 或编号页面。 |

[验收环境记录](../../reports/phase13_1-evidence/environment/environment-baseline.md)对应 JDK 18.0.2.1、Node.js 24.20.0（ENV-01）、npm 11.19.0、MySQL 8.0.19。前端以 [package.json](../../frontend/package.json) 和 [application.js](../../frontend/src/application.js) 为准，Vue 3、Vite、Vue Router、Pinia、Element Plus 与 Axios 支撑页面，[statisticsCharts.js](../../frontend/src/merchant/statisticsCharts.js) 接入 ECharts 折线图、柱状图。后端以 [pom.xml](../../backend/pom.xml) 与 Maven Wrapper 为准，Spring Boot 3.5.16、Spring MVC、Spring Security、JWT 和 MyBatis-Plus 3.5.18 承担接口、鉴权及持久化。接口文档版本见下方 Phase 13.1 执行表。

### 补充任务与验收条件

| 任务及入口 | 验收时核对的行为 | 实现与历史验收 |
| --- | --- | --- |
| Phase 13 独立首页 `/` | 品牌 Banner、顾客导航、服务介绍、店铺与页脚齐全。推荐和搜索均读 API-33 的启用店铺，能进入详情，空结果、失败、重试可区分。移动端菜单、搜索、卡片可用，保留角色入口和权限提示。 | [路由](../../frontend/src/router/index.js)、[HomeView.vue](../../frontend/src/views/shop/HomeView.vue)、[HomeView.test.js](../../frontend/src/views/shop/HomeView.test.js)；[首页专项](../../reports/HOME_PAGE_REPORT.md)与最终矩阵的首页六格。 |
| Phase 13 补充 UI-03 `/orders/mine` | 默认每 3 秒只读调用 API-23/24。顾客打开详情后，商家接单，列表、详情、状态及时间线应随下轮读取同步。同一订单同一状态转换只提醒一次，退出后停止，不覆盖筛选、分页或支付取消草稿。 | [MyOrdersView.vue](../../frontend/src/views/shop/MyOrdersView.vue)、[变化去重](../../frontend/src/shop/orderRefresh.js)、[页面测试](../../frontend/src/shop/ordersRefresh.test.js)；[顾客专项](../../reports/PHASE_13_REPORT.md)。 |
| Phase 11 UI-05 `/merchant/orders` | 默认每 3 秒刷新本店订单。独立分页读取状态 7，首轮静默，此后按订单 ID 提醒一次。提示音须主动开启，音频不可用仍显示文字。后台读取保留拒单原因和自提核对草稿。 | [OrdersView.vue](../../frontend/src/views/merchant/OrdersView.vue)、[待接单队列](../../frontend/src/merchant/orderMonitor.js)、[提示音](../../frontend/src/merchant/orderSound.js)、[刷新测试](../../frontend/src/merchant/orderRefresh.test.js)；[商家报告](../../reports/PHASE_11_REPORT.md)。 |
| Phase 8 专项及 Phase 11 UI-04 | 库存调整使用 `delta` 与 `expectedStock`。40911 后重读最新库存，读取失败不能沿用旧值重提。履约取消回补超限按 DEC-01 整笔回滚。 | [ProductsView.vue](../../frontend/src/views/merchant/ProductsView.vue)、[库存测试](../../frontend/src/merchant/merchantCatalog.test.js)；[履约验收](../../reports/PHASE_8_FINAL_ACCEPTANCE.md)、TC-11/24。 |
| Phase 12 UI-14～17 | 商家账号和店铺一起创建，店铺启停与 CUSTOMER 启停分开。平台订单列表与详情始终 `allowedActions=[]`，保留下单店名及商品快照。全平台或指定店铺可查日月销售、订单量及热销前十，停店保留历史。 | [平台页面](../../frontend/src/views/admin)、[只读封装](../../frontend/src/api/adminOrders.js)、[后端只读服务](../../backend/src/main/java/com/cake/platform/service/order/AdminOrderService.java)；[平台报告](../../reports/PHASE_12_REPORT.md)、TC-18/29～32/39～42/46。 |

两端订单页共用 [orderMonitor.js](../../frontend/src/composables/orderMonitor.js)。HTTP 只读轮询以 3 秒为默认周期，隐藏暂停，恢复可见立即刷新，离页或退出清理定时器。取消在途请求并校验响应版本，避免旧数据覆盖。轮询可能漏掉短暂状态，未提供 WebSocket/SSE 推送或跨页原子快照。

### 接口文档、验收与交付边界

- **Phase 13.1 兼容处理**　[兼容配置](../../backend/src/main/java/com/cake/platform/docs/Knife4jCompatibilityConfiguration.java)说明 Knife4j 4.5.0 期望 `getGroupConfigs()` 返回 List，springdoc 2.9.1 返回 Set。排除旧版后替换不兼容的定制钩子，跳过分组扩展元数据，避免 `NoSuchMethodError` 导致文档 500。保留标准 OpenAPI 与 JWT 在线调试。验收同时核对 [45 个操作](../../reports/phase13_1-evidence/knife4j/api-matrix.md)、[生产配置关闭记录](../../reports/phase13_1-evidence/environment/prod-closure-http.json)和[专项报告](../../reports/PHASE_13_1_KNIFE4J_REPORT.md)。升级后移除补偿仍是待办。
- **测试口径**　下表的最终数字取自 2026-12-11。由[通用场景](../../reports/phase13_1-evidence/acceptance/run-summary.md)合并 [TC-34 万单计时](../../reports/phase13_1-evidence/performance/summary.md)、[TC-36 浏览器矩阵](../../reports/phase13_1-evidence/browser/summary.md)和 TC-37 专项。三种视口为 1366×768、1920×1080、390×844。历史报告建议课程验收 PASS，待负责人审核。矩阵不能证明真机、系统切窗或逐页响应后 1 秒反馈，后者独立计时证据不足。
- **已确认口径**　按[批准记录](../../reports/PHASE_9_1_REPORT.md)与 [StatisticsMapper](../../backend/src/main/java/com/cake/platform/mapper/StatisticsMapper.java)，REQ-Q08 仅排行店名取当前值，商品名和规格取区间内最新完成明细。REQ-Q04 超时优先，DEC-01 长期容量不足为已接受边界。ACCEPTED-POLICY-01 适用于下单电话，不新增大陆手机号正则，保留数据库约束和注册规则。
- **待交付**　[TODO](../../TODO.md) 中的分包优化、分页一致性、轮询限制和 KN-04 商家账号启停决策继续保留。正式数据库、账号种子、域名、HTTPS 证书、生产密钥注入及正式部署尚无完成依据。此次仅同步文档，等待负责人审核。

## 当前执行授权与停止点：Phase 13.1 最终闭环（2026-12-11）

负责人本轮授权补齐 TC-37 的 Knife4j/OpenAPI 在线接口调试，并在最终版本上完成完整回归与文档闭环。授权范围：最小范围修改 `backend/pom.xml`（knife4j/springdoc 依赖）、接口文档配置与 45 个接口的文档注解、安全配置中的文档路径、应用配置中的文档开关及对应测试；不重新开发首页或已有业务功能，不改六表/业务规则/前端业务代码，不执行生产部署、不安装无关依赖、不执行 Git 写操作。代码基线 `main` @ `b2c12304b7a890b06e22268f1cddd738fd73c218`；本轮全程只读 Git。原计划 Phase 0～13 编号与页面归属保留。

**实际执行记录（本轮真实执行，非历史数字）**

| 交付/验证项 | 实际结果 |
| --- | --- |
| Knife4j/OpenAPI 依赖与配置 | knife4j-openapi3-jakarta-spring-boot-starter 4.5.0（排除传递 springdoc 2.3.0）+ springdoc-openapi-starter-webmvc-ui 2.9.1（唯一 springdoc）；未升级 Spring Boot 3.5.16 / JDK 18，无 springfox/javax；`Knife4jCompatibilityConfiguration` 兼容 shim 记录为文档专项补偿代码 |
| 接口文档 | 标题「蛋糕店订单管理系统 API」、版本 V1.1、10 个中文模块 tag、45 个 operation（operationId API-01…API-45）、7 个公开接口无 security、38 个 bearerAuth、27 条错误码、请求/响应/示例；`/doc.html` 200、`/v3/api-docs` 200（45 operation）、`/v3/api-docs/swagger-config` 200；45/45 接口一致性矩阵 PASS |
| 安全与环境 | dev/mysql-test 仅文档 GET 路径 `permitAll`；其他 profile（含 prod）文档路径 `denyAll`；prod 四个文档开关默认关闭，实测匿名 401、已认证 ADMIN 403、业务 API 200；原 JWT/角色/归属规则不变 |
| 后端回归 | **633 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS**（历史 622 项 + 新增 11 项：OpenApiDocumentationTests 9、DocProductionClosureTests 2） |
| 前端回归/构建 | **37 文件 681 项全部通过**；`npm run build` 成功（Vite 7.3.8，8.34s，保留既有 >500 kB chunk 提示） |
| TC-01～46 | acceptance 原始 43 PASS / 0 FAIL / 3 BLOCKED（TC-34/36/37 按设计转专项），合并后 **46/46 PASS**；步骤 125 PASS、45/45 API、593 次 HTTP、443 次 SQL、`defects=[]` |
| TC-37 专项 | **PASS**：11 项要求逐条执行、107/107 检查；Chrome/Edge 真实页面在线登录/JWT 注入/三角色 200/匿名 401/越权 403，各 12 张截图；prod 关闭实测 |
| 万单性能 | 最终 JAR、隔离 perf 库 + 独立 8082：**130/130 轮 ≤2000 ms**，最大 **162.869 ms**（P50 29.658 / P95 120.314 / P99 153.191 ms）；10,000 订单 / 25,000 明细；测后 perf 库 0 行、8082 已停止 |
| 浏览器矩阵 | 最终 JAR 上 Chrome/Edge × 3 尺寸 × 18 页面：**2 浏览器 × 3 尺寸 × 18 页面 = 108/108 格 PASS，1744 条断言 0 FAIL，218 张截图**（Chrome/Edge 各 54/54 格、872 条断言、0 SKIP；未捕获异常 0/console.error 0；执行 291.2s；首页两浏览器×3 视口 PASS；UI-03 自动刷新 Chrome 1227 ms / Edge 1229 ms；清理后功能库六表 2/1/4/8/0/0） |
| 数据收尾/受保护文件 | 开发库 3306 未连接未修改；功能库收尾 2/1/4/8/0/0，JUnit/perf 库 0 行；原始 DOCX、`database/` SQL SHA-256 未变；`backend/pom.xml` 属本轮授权修改；历史报告未改；8080/5173/3319/8082 已停止 |
| 最终 JAR | `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,067 B，2026-12-11 22:38:43，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A` |
| 文档闭环 | 新增 `reports/PHASE_13_1_KNIFE4J_REPORT.md`、`reports/PHASE_13_FINAL_CLOSURE_REPORT.md` 并同步 README、PROJECT_STATUS、TODO、TRACEABILITY_MATRIX、PHASE_PLAN；历史报告保留原文 |

**结论：Phase 13 课程项目验收 PASS（待负责人审核；生产部署/证书未执行）**——TC-37 由 BLOCKED 更新为 PASS，TC-01～46 合并 46/46 PASS。上述变化仅以本轮新增证据记录；上一轮 PARTIAL 结论原文保留。已接受政策/限制不变：ACCEPTED-POLICY-01、REQ-Q04、REQ-Q08、DEC-01、库存长期容量边界、offset 分页非原子、3 秒轮询非强实时、>500 kB chunk、无商家账号启停 API（KN-04）；**生产部署未执行，不得表述为“已部署生产”**。详见[Phase 13 最终闭环报告](../../reports/PHASE_13_FINAL_CLOSURE_REPORT.md)。

**停止点：本轮 Phase 13.1 交付后停止，不自动进入 Phase 14，不新增无关业务功能，不执行 Git 写操作；等待负责人审核。** 下方 Phase 13 综合收尾章节为其当轮历史记录（PARTIAL 结论已被本轮闭环报告更新，原文保留），更早章节的“本轮/当前/停止点”均保留历史语境。

## Phase 13 历史执行授权与停止点：Phase 13 完整验收（2026-12-11 综合收尾，其 PARTIAL 结论已由 Phase 13.1 更新，原文保留）

负责人本轮授权综合收尾：顾客端首页开发、既有页面缺陷修复、Phase 10/11/12 真实环境验收、完整 Phase 13（系统联调、测试与最终交付）及文档交付。代码基线 `main` @ `b2c12304b7a890b06e22268f1cddd738fd73c218`；本轮全程只读 Git，未执行 add/commit/push/merge/reset/rebase/checkout。

**实际执行记录（本轮真实执行，非历史数字）**

| 交付/验证项 | 实际结果 |
| --- | --- |
| 顾客端首页（新增补充页面，不占原 UI 编号） | `HomeView.vue` + `HomeView.test.js` 新增；`/` 由空白 `FoundationOutlet` 改为首页并保留 9 条 `?notice=` 权限提示；其余 22 条路由与守卫零改动；`application.test.js` 仅最小修正过期断言；`vite.config.js` 仅环境级监听忽略修复。前端全量 37 文件 681 项通过、build 成功；Chrome 三尺寸 138 项检查/16 截图 PASS |
| 后端全量回归（含真实 MySQL 套件） | `mvnw -B test`（`CAKE_MYSQL_TEST_ENABLED=true`，隔离 JUnit 库）：622 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS；后端源码本轮无最终修改 |
| TC-01～46 真实 HTTP | 真实 JAR 8080 + 隔离 MySQL 3319，无 Mock：593 次 HTTP、365 次 SQL；43 PASS / 0 FAIL / 3 BLOCKED；TC-34 由性能专项、TC-36 由浏览器专项补齐合并；TC-37 保留 Knife4j 子项 BLOCKED |
| 45 个 API | 45/45 有真实成功调用与权限/错误码断言 |
| 1 万订单性能 | 隔离 perf 库（10,000 订单/25,000 明细/2 商家）：26 场景×5 轮=130/130 轮 ≤2000 ms，最大 147.507 ms；测后六表归零、8082 已停止 |
| Chrome/Edge 页面矩阵 | 真实 Chrome 158 + Edge 158 × 1366×768/1920×1080/390×844 × 18 页面：108/108 格 PASS（Chrome 877/Edge 873 项检查）、224 张截图、0 未捕获异常/0 console.error；UI-03 自动刷新 Chrome 1216 ms / Edge 1387 ms |
| 数据库隔离与收尾 | 仅使用 3319 上三个临时库（功能/JUnit/性能）；开发库 3306 未连接未修改；功能库最终清理后六表 **2/1/4/8/0/0**（与种子基线一致），JUnit/性能库 0 行；8080/5173/3319/8082 均已停止，MySQL80（3306）保持原状 |
| 受保护文件 | 原始 DOCX、`database/**` SQL、`backend/pom.xml`、`frontend/package-lock.json` 的 SHA-256 与本轮开始基线一致；历史 `reports/PHASE_*.md` 未修改 |

**结论：PARTIAL，待负责人决策/裁定。** 阻塞点仅 TC-37 的 Knife4j/OpenAPI 在线调试：`backend/pom.xml` 无 springdoc/knife4j 依赖，`/doc.html`、`/v3/api-docs` 不可用，属原始需求交付缺口；本轮未自行修改受保护 pom，需负责人决定“补装依赖并重跑后端回归”或“接受为已知缺口”。其余 45 项 TC、45/45 API、18 页浏览器矩阵与 1 万订单性能均有本轮真实证据，无 FAIL。已接受政策/边界：ACCEPTED-POLICY-01（不做大陆手机号校验）、REQ-Q04（超时优先）、DEC-01 与长期库存容量不足、offset 分页非原子、3 秒轮询非强实时、>500 kB chunk、无商家账号启停 API；生产部署/证书未执行。详见[Phase 13 最终验收报告](../../reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)。

**停止点：本轮交付后停止，等待负责人对 PARTIAL 结论与 Knife4j 缺口作出决定；不自动进入其他阶段，不自动提交、推送或合并；不把本轮结论扩大为“生产可部署”或“全部 PASS”。** 下方 Phase 13 补充及更早章节的“本轮/当前/停止点”保留历史语境，以本节为准。

## Phase 13 补充需求历史执行授权与停止点（2026-12-11）

负责人本轮仅以“Phase 13 补充需求：顾客端我的订单实时更新”单独授权补充分项，**不构成完整 Phase 13 系统总验收授权**；Phase 10 原报告及其 PARTIAL 验收结论、Phase 11/12 历史 PARTIAL 结论均保持原文，不提前修改。原计划 Phase 0～13 编号及页面归属保留。本轮仅修改顾客端 UI-03 实时更新相关的 `frontend/src`、公共轮询调度与测试，并同步状态/追踪/阶段计划与新增 Phase 13 报告；不新增 API、不修改数据库结构、不引入 WebSocket/SSE/Redis/消息队列、不安装依赖、不执行 Git 写操作；真实联调仅使用负责人运行时提供的本机 MySQL 凭据所连接的专用测试库与既有隔离范围，不写开发库。

实现默认 3000ms 前端只读轮询（复用 API-23/24、订单详情/时间线/allowedActions、公共确认与认证 Store）：列表、当前打开详情、本次提交订单、状态与生命周期时间线自动刷新；最近刷新时间、手动刷新入口、自动刷新状态/暂停/失败行内提示；首屏建立历史基线，提醒状态名使用后端 `statusName` 真实枚举，同一订单同一状态变化只提醒一次；页面隐藏暂停、恢复立即刷新、路由/退出清理定时器；单在途轮询周期+AbortSignal+版本号防止请求重叠与旧响应覆盖；网络失败静默重试不重复弹窗；分页筛选与填写草稿保留、详情不关闭、支付/取消期间暂停；40908 只刷新服务器真实状态、不重试超时支付；不自动支付/取消/改状态，金额/快照/状态以服务器为准。

实际入场 `lihaideyonghu-dev` / `f3e679bb3781be3d7b916da8d79eacc44c74956c`，工作区已有 Phase 12 未提交成果，全部保留、未覆盖。最终前端 **36 文件、662 项测试通过**（入场 34 文件、624 项），生产 build 成功（既有大 chunk 提示保留）；真实 HTTP 69 项断言与 Chrome/Edge 各自 120 项真实浏览器检查 PASS（无 Mock adapter）。联调中发现并修复“本次提交订单旧快照覆盖列表新状态导致无状态提醒”的前端缺陷，修复后双浏览器复跑 PASS。详见[Phase 13 报告](../../reports/PHASE_13_REPORT.md)。

**本轮补充分项建议 PASS，待负责人审核；完整 Phase 13 最终验收（TC-01～46、全 17 页、1 万订单性能、生产部署）仍未执行。** 完成后停止，不自动进入其他阶段，不执行 Git 提交/推送/合并；下方 Phase 12 及更早“本轮/当前/停止点”保留历史语境。

## Phase 12 历史执行授权与停止点（2026-12-11）

负责人明确特别授权：**Phase 11 保持 PARTIAL，直接进入 Phase 12**，作为下方原 Phase 12 表中“Phase 11 通过”前置条件的本轮依赖例外；Phase 10、11 的真实联调欠项和历史报告结论不改变。原计划 0～13 编号及页面归属不变。本轮仅 UI-14～17、既有 API-35～40/42～45 前端接入、必要公共适配与测试/文档，不改后端、数据库或 SQL，不安装依赖，不执行 Git 写操作。

实际入场 `lihaideyonghu-dev` / `f3e679bb3781be3d7b916da8d79eacc44c74956c`、工作区干净；修改前 29 文件、550 项全通过。复用 UI-14/15，新增 UI-16/17，最终 34 文件、624 项前端测试通过，build 成功，双浏览器三尺寸 Mock API 证据见[Phase 12 报告](../../reports/PHASE_12_REPORT.md)。商家账号状态/启停与商家数/顾客数等现有 API 未提供能力单列，不借前端实现改变契约。

**当前建议 PARTIAL**：真实同事务创建、真实商家登录绑定、用户禁用旧 JWT、历史保护、后端越权直调和真实统计联调未执行。没有开发库写入和清理授权，本轮不连接数据库。完成后停止等待负责人审核，**不进入 Phase 13**。下方 Phase 11 及更早“本轮/当前/停止点”保留历史语境。

## Phase 11 历史执行授权与停止点（2026-12-11）

负责人特别授权：**Phase 10 维持 PARTIAL，直接进入 Phase 11**，作为本轮对“前阶段通过”顺序门禁的明确例外；不修改原 Phase 10 结论或将真实联调欠项视为已关闭。原 Phase 0～13 编号及页面归属保留。本轮只覆盖 UI-04/05/06/11、订单 3 秒只读轮询/新待接单提醒和对应验证/文档，复用已验收的后端和公共组件，不新增 API、数据库结构、第三方依赖或 Git 写操作。

实际基线为 `lihaideyonghu-dev` / `968c87b0f1283ac2cf5b9e5dd833bf45d73ac7ff`，入场有既有 Phase 11 未提交成果。修改前前端 472 项中 470 通过、2 失败；增量完成后 29 文件、550 项全部通过、build 成功。Chrome/Edge 的稳定源码检查、三种尺寸和明确的 Mock 数据边界见[Phase 11 报告](../../reports/PHASE_11_REPORT.md)。独立队列复用 API-07 的 status=7、size=100 和分页 total；首次建基线，后续按订单 ID 去重，不发送 merchantId，不把 0 待付款视为可接单。

阶段总建议 **PARTIAL**：真实数据库业务联调、真实多商家直调及数据库竞争尚未执行；本轮未获开发库测试业务数据写入/清理授权，未连接或修改数据库。**完成后停止，等待负责人审核，不进入 Phase 12。** 下方历史阶段的停止点、旧依赖和缺失状态均保留当轮语境，当前以本节为准。

## Phase 10 历史执行记录（2026-12-10）

负责人正式接受 Phase 8、Phase 9.1、文档基线同步及原计划 Phase 9 为 PASS，现授权 UI-01/02/03/07/08/09/10/12/13 审计、补齐与验收。当前基线为 `lihaideyonghu-dev` / `25b17e1a05046597e35a797788e1a8d4a6a2826b`，入场工作区干净。Phase 10 修改前测试为 19 文件、339 项通过。复用 Phase 9 视觉及已有业务成果；不改后端契约、原 SQL 或数据库结构，真实联调仅限获授权隔离环境。交付证据见 [Phase 10 报告](../../reports/PHASE_10_REPORT.md)，完成后停止等待负责人审核，不进入 Phase 11；下方既有阶段叙述保持历史语境。

实际 Phase 10：新增四页、补齐五页；最终前端 22 文件、417 项通过，build 成功；Chrome/Edge 各 122 项、30 张截图，明确使用模拟 API。正常鉴权的既有隔离数据库返回 1045，真实业务 SQL/HTTP 未执行，未用安全降级或连接 3306。因强制真实联调未执行，交付建议 PARTIAL；不把源码覆盖或模拟结果当真实验收，不启动 Phase 11。

## 原计划及 Phase 9 历史执行记录

原计划依据：Phase 0 当时记录的根目录《蛋糕店订单管理系统需求说明书_V1.1.docx》（实际修订 2026-11-24），以及用户 2026-11-24 确认的 ENV-01：Node.js 使用 24.20.0，原 DOCX 不改。当前实际原件为《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》，修订日期及历史来源差异以 [Phase 9.1 报告](../../reports/PHASE_9_1_REPORT.md)第 1 节为据；保留原计划与历史来源，不重写原始需求。

2026-12-10 负责人已正式接受 Phase 8、Phase 9.1 为 PASS，并明确授权执行原计划 Phase 9：前端视觉规范与公共组件体系。实际分支为 `lihaideyonghu-dev`，HEAD 为 `ecc526c190a884c45da4ea4973c9ada2038b7509`，既有其他成员未提交成果保持。本文保留 Phase 0～13 原规划与页面归属；公共基础交付及验证见 [Phase 9 报告](../../reports/PHASE_9_REPORT.md)。**完成后停止，等待负责人审核，不进入 Phase 10**；规划不构成后续阶段授权。

## 通用执行与验收规则

1. 严格按 0→13 顺序，每次只执行用户明确指定阶段；前一阶段通过且用户授权是下一阶段的双重前提。前置问题没有解决时，记录受影响工作，不以自行扩范围绕过。
2. 各阶段先读 AGENTS.md、当前状态、相关源文件与调用关系、需求对应条目；执行 `git branch --show-current`、`git status -sb`、`git rev-parse HEAD` 检查真实分支、HEAD 和工作区，发现已有工程先复用。Phase 0 的“无 Git 仓库”仅为历史勘察状态，项目现已进入实际 Git 协作开发；不擅自 git init 或覆盖其他成员未提交、未跟踪工作，任何阶段均不自动 commit/push/merge。本轮仅允许只读 Git 命令。
3. 下列允许目录保留各阶段原计划含义，只约束该阶段**明确授权后的**修改范围，不构成本轮开发授权。实际包名前缀、文件名、依赖精确补丁原定在 Phase 1 确定，已有工程按实际成果复用；不得利用占位路径授权修改无关模块。
4. 每阶段可同步 PROJECT_STATUS.md、TODO.md 和本阶段 Markdown 报告；需求追踪文档仅更新实现/验证状态和证据，不擅改原始需求。README 只在启动、验证或交付方式实际变化时更新。原 DOCX 始终保护。
5. 新功能配套有意义的单测及权限/归属/异常集成测试，事务功能必须用真实 MySQL/InnoDB 测试并发与回滚。测试数据隔离，不能污染用户已有数据库；测试库创建/写入在相应阶段获授权后才进行。
6. 后续阶段后端计划使用 `mvn.cmd test` / `mvn.cmd verify`，前端计划使用 `npm.cmd run test` / `npm.cmd run build`；以实际已配置脚本为准，缺命令须先记录，不能声称已跑。集成测试纳入 verify 后才能用该命令作证据。Phase 0 不安装依赖、不跑构建。
7. 每份 reports/PHASE_N_REPORT.md 记录范围、实际文件、命令/版本/结果、需求编号、证据、失败/未执行原因、风险和验收结论；技术构建、真实接口、视觉验收、并发和整体验收分别记录，不能互相替代。
8. 总验收固定 20 功能、45 API、17 页面、46 场景、6 核心表。低优先级仍须交付。所有阶段必须遵守三角色权限、同店隔离、快照、时间、金额与状态字典，不擅增业务表或更改接口。

## 实际执行进度与原计划映射（2026-12-10）

本节记录实际交付，不重编号原计划、不覆盖历史报告名称。负责人本轮已接受 Phase 8、Phase 9.1 为 PASS；两份报告的“建议/待审核”是各自历史交付状态，不回写原件。下列原始总览、Phase 0～13 规划正文及页面归属均保留；其中 Phase 0 的“本轮”“当前”和九份 Markdown 限制属于当时阶段语境。其他成员成果以 [PROJECT_STATUS](../../PROJECT_STATUS.md)和[追踪矩阵](../requirements/TRACEABILITY_MATRIX.md)为准，先复用，不重复开发。

| 实际执行名称（保留历史） | 已完成的实际交付 | 对应原计划 |
| --- | --- | --- |
| Phase 8 商家订单管理与履约专项 | API-07/27 商家订单查询；API-08/28/41 履约、取消/拒单、接单；UI-05；获批 UI-04 及库存补充修复 | API-07/27 对应原 Phase 6；API-08/28/41 对应原 Phase 7；UI-05 与 UI-04 对应原 Phase 11。原计划 Phase 8 仍为销售统计，不改写历史名称 |
| Phase 9.1 统计与平台订单查询补充后端工作包 | API-09、API-32、API-42、API-43、API-44、API-45 六个后端接口已完成 | API-09/32/44/45 对应原 Phase 8；API-42/43 对应原 Phase 6。实际 Phase 9.1 不能覆盖原计划 Phase 9 |
| 原计划 Phase 9 前端公共基础 | Tokens、三角色布局/导航/退出、12 个 UI 与 8 个业务基础组件、规范、前端测试/构建及双浏览器检查 | 对应下方 Phase 9 原规划；不新增编号页面，不覆盖 Phase 10～12 的页面工作 |

Phase 8 商家订单接口和 UI-05 已完成，负责人已在本轮正式接受 PASS；[最终验收报告](../../reports/PHASE_8_FINAL_ACCEPTANCE.md)保留当时 **PASS 建议，待负责人最终确认** 的原文。保留 [Phase 8 原始交付](../../reports/PHASE_8_REPORT.md)、[8.1 提案](../../reports/PHASE_8_1_PROPOSAL.md)、[8.2 技术交付](../../reports/PHASE_8_2_REPORT.md)、[8.2.1 偏差审计](../../reports/PHASE_8_2_1_DEVIATION_AUDIT.md)、[8.2.3 决策归档](../../reports/PHASE_8_2_3_DECISION_ARCHIVE.md)及 [8.3 分析提案](../../reports/PHASE_8_3_PROPOSAL.md)。Phase 8.2.2 负责人决定由既有决策归档承接，没有独立报告，不补造文件或追溯改写历史 PARTIAL。

Phase 9.1 六接口已交付，负责人已在本轮正式接受 PASS；[后端专项报告](../../reports/PHASE_9_1_REPORT.md)保留当时 **PASS 建议，等待负责人审核** 的原文。历史验证为新增测试 119 项通过、全量后端测试 622 项通过、其中真实 MySQL 测试 263 项通过、独立 JAR HTTP 验证 32 次请求通过、Maven package 成功。263 项为 622 项的子集；test 与 package 不累加，32 次 HTTP 请求另列。**这些是历史后端验证证据，本轮未重跑后端测试/构建或数据库；本轮前端结果单列于 Phase 9 报告。**

当前待开发页面仍为 UI-06 商家数据统计（原 Phase 11）、UI-16 平台订单查看和 UI-17 平台数据统计（原 Phase 12）；前端统计 API 封装、ECharts 图表、页面权限和交互测试仍待完成，不因后端交付标为完成。

原计划 Phase 9 保留前端视觉规范与公共组件；Phase 10 保留用户端 9 页；Phase 11 保留商家端 4 页；Phase 12 保留平台端 4 页；Phase 13 保留系统总验收。本轮 Phase 9 已交付：19 文件 339 项前端测试通过，生产 build 成功，Chrome/Edge 各 182 项检查通过，PASS 建议等待负责人审核；后续页面仍须另行明确授权。

## 阶段与接口、页面归属总览

| 阶段 | 编号接口/页面的主要交付 | 依赖 |
| --- | --- | --- |
| Phase 0 | 九份 Markdown，0 个实现 API/页面 | 原始需求与只读勘察 |
| Phase 1 | 无编号业务接口/页面；前后端基础工程与公共能力 | Phase 0 审核、工具链确认 |
| Phase 2 | 六表初始化与约束，无业务接口/页面 | Phase 1 |
| Phase 3 | API-01、10～14 | Phase 2 |
| Phase 4 | API-33～40 | Phase 3 |
| Phase 5 | API-02～05、15～22、29～31 | Phase 4 |
| Phase 6 | API-06、07、23、24、27、42、43 | Phase 5 |
| Phase 7 | API-08、25、26、28、41；超时任务 | Phase 6 |
| Phase 8 | API-09、32、44、45 | Phase 7 |
| Phase 9 | 视觉规范与公共组件，无新增编号页面 | Phase 8 |
| Phase 10 | UI-01、02、03、07、08、09、10、12、13 | Phase 9 |
| Phase 11 | UI-04、05、06、11 | Phase 10 |
| Phase 12 | UI-14～17 | Phase 11 |
| Phase 13 | 全 45 接口、17 页面、TC-01～46 总验收 | Phase 12 |

API-11 的退出入口由所有已登录页面共用，实际页面接入随 Phase 10～12 完成；ORDER-06 无独立前台接口，在 Phase 7 完成服务端规则。后端接口在 Phase 3～8 完成，页面在 Phase 10～12 接入；不会为先演示接口而额外建立未编号业务页面。

## Phase 0：项目初始化与需求分析

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 调查已有项目与环境，完整建立 V1.1 需求、规范、追踪、架构及阶段基线。 |
| 前置依赖 | 原始 DOCX 在当前工作区且可完整读取；当前用户仅授权本阶段；先检查已有文件和规则。 |
| 实施范围 | 目录/工程/Git/版本只读勘察，完整核对正文与全部表格，整理 20 功能/45 API/17 页面/46 场景、六表、权限和规则；叠加 ENV-01，不改 DOCX。 |
| 允许修改的目录 | 只允许本轮指定九份 Markdown 及父目录：根目录四文档、docs/requirements 两文档、docs/architecture、docs/plan 各一文档、reports/PHASE_0_REPORT.md。 |
| 预期新增或更新文件 | AGENTS.md、README.md、PROJECT_STATUS.md、TODO.md、docs/requirements/REQUIREMENTS_BASELINE.md、docs/requirements/TRACEABILITY_MATRIX.md、docs/architecture/ARCHITECTURE_PLAN.md、docs/plan/PHASE_PLAN.md、reports/PHASE_0_REPORT.md。 |
| 预期 API 或页面 | 不实现任何 API/页面；仅建立编号和对应关系。 |
| 单元测试要求 | 无业务单元测试；文档编号计数/唯一性/引用/映射及阶段字段完整性检查，保护已有文件。 |
| 集成测试要求 | 环境和 Git 只读命令、原始文件保护、文档链接和互相一致性；无工程时明确构建未执行。 |
| 手动验收方法 | 用户核对报告、环境差异、来源表格、权限/状态/事务、追踪和阶段边界；逐项审阅待确认问题。 |
| 验收通过条件 | 九文档齐全，全部原文条目可追溯且无虚构实现；变更限允许输出，DOCX 不变；环境问题如实记录，Phase 1 未开始。 |
| 下一阶段依赖 | 用户审核 Phase 0 并明确授权 Phase 1；确认 JDK 17/Maven 可用方式、Git 是否初始化等事项；Node 已采用用户确认的 24.20.0。 |

## Phase 1：前后端基础架构

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 建立可启动、可构建的前后端基础工程与统一公共约定。 |
| 前置依赖 | Phase 0 通过和用户明确授权；JDK 17 与 Maven 执行方式已确认，Node 24.20.0 可用；先核对工作区是否已有工程。 |
| 实施范围 | Boot/MVC/Validation/Security/MyBatis-Plus/OpenAPI 基础配置，统一响应/异常/ID金额时间序列化骨架；Vue/Vite/Router/Pinia/Axios/Element Plus 基础入口；外置配置模板、测试/构建脚本。仅启动壳，不开发编号业务。 |
| 允许修改的目录 | backend/ 的构建、应用入口、common/config/exception 与基础测试；frontend/ 的构建配置、src 基础入口/api/http/router/stores；仅实际需要的根构建忽略配置及通用状态/报告文档。 |
| 预期新增或更新文件 | backend/pom.xml、应用入口、application.yml 和无秘密示例配置、公共响应/异常/配置类与测试；frontend/package.json、锁文件、vite.config.js、index.html、src/main.js、App.vue 和基础模块；reports/PHASE_1_REPORT.md。 |
| 预期 API 或页面 | 无 API-01～45 / UI-01～17 业务实现；可用基础占位入口不计入 17 页面，不增加业务路径。 |
| 单元测试要求 | 响应包装、错误映射、字段校验、ID字符串/金额/时间序列化、Axios错误解析；前端基础入口与 Store 测试，避免镜像实现的无意义断言。 |
| 集成测试要求 | 依赖树无重复 MyBatis/Boot2 javax；真实目标工具链构建；Knife4j `/doc.html`、OpenAPI 分组/鉴权配置、校验和异常启动兼容核验；数据库未初始化前不强依赖业务表。 |
| 手动验收方法 | 前后端分别启动，浏览基础入口与文档入口；核查配置只含占位值、PowerShell 使用 npm.cmd、版本及日志无秘密。 |
| 验收通过条件 | 官方候选版本已完成真实依赖解析/构建/启动，锁文件可复现；无业务表/API/页面提前开发；记录实际命令和路径。 |
| 下一阶段依赖 | 基础构建通过且用户审核后授权 Phase 2；明确测试数据库、连接方式和排序规则，不在本阶段擅自建库。 |

## Phase 2：数据库设计与初始化

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 按 V1.1 原字典建立可重建、受约束的六表和多商家演示数据。 |
| 前置依赖 | Phase 1 通过、用户明确授权；指定隔离数据库及连接方式；排序规则、BIGINT UNSIGNED 映射和秘密注入方式已明确。 |
| 实施范围 | 严格六表字段/默认/NULL/唯一键/普通索引/复合外键/RESTRICT/CHECK；初始化必要 ADMIN、至少两家演示商家与商品；六实体映射和数据访问基础验证，不开发业务接口。 |
| 允许修改的目录 | database/ 初始化与测试数据；backend/src/main 下 entity/mapper 及资源映射、数据库配置；backend/src/test 数据层；数据库说明、README 和状态/追踪/报告文档。 |
| 预期新增或更新文件 | database/ 下六表初始化与演示数据脚本、数据库说明；六个 Entity 与 Mapper、数据约束/时间/映射测试；reports/PHASE_2_REPORT.md。这些文件本轮不创建。 |
| 预期 API 或页面 | 无编号接口/页面；建立后续 45 API 的数据基础。 |
| 单元测试要求 | 枚举/金额/数量和 ID 范围、实体映射与时间格式边界验证；不把单列校验当作跨表一致性证明。 |
| 集成测试要求 | 在获授权测试库实际运行初始化和重建，验证全部约束/索引、CHECK 执行、复合归属、唯一冲突、RESTRICT、DATETIME(3)、BCrypt散列；不使用明文凭据提交。 |
| 手动验收方法 | 对照需求4.3～4.5逐字段检查结构；查看两店分类商品和账号角色；按文档重建隔离测试库，核对六表数量和外键索引。 |
| 验收通过条件 | 六表与基线无擅改、无新增核心表；初始化可复现，历史保护和同店约束有实际证据，测试秘密外置；构建和相关集成通过。 |
| 下一阶段依赖 | 数据与初始化审核通过、用户授权 Phase 3；认证所需状态/版本/锁定字段正确可用。 |

## Phase 3：用户认证与权限系统

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 实现三角色认证、本人资料及密码、令牌失效与后端权限基础。 |
| 前置依赖 | Phase 2 通过且用户授权；账号字典、BCrypt、JWT外置密钥和算法白名单约定可用。 |
| 实施范围 | CUSTOMER注册、三角色登录、退出、本人读取/改昵称/改密；5次失败锁10分钟、2小时JWT、数据库当前角色/状态/版本/绑定检查；权限不足与非归属错误规则；前端认证基础 Store 与请求守卫支持，不开发正式页面。 |
| 允许修改的目录 | backend/ 的 auth/user controller/service/dto/vo、security、相关 Mapper 与测试；frontend/src/api/auth/users、stores/auth、router守卫及其测试；认证接口说明和状态/追踪/报告。 |
| 预期新增或更新文件 | AuthController、UserController、认证/本人服务、JWT组件、密码与登录控制DTO/VO、权限过滤器；对应客户端API/Store/守卫单测；reports/PHASE_3_REPORT.md。 |
| 预期 API 或页面 | API-01、API-10～14；UI-01/07/08 在 Phase 10 正式实现，当前仅接口和基础状态能力。 |
| 单元测试要求 | 密码/手机号/昵称、敏感字段拒绝、JWT算法/到期/版本、allowed角色映射、锁定周期；不输出密码/令牌。 |
| 集成测试要求 | TC-01～06；同时登录/退出/改密使全部旧令牌失效；并发失败计数；禁用保护接口拒绝、商家绑定不能伪造、响应字段屏蔽；后端构建与受影响前端测试/构建。 |
| 手动验收方法 | 用 Knife4j 分别以三角色登录，测试注册提权拒绝、资料只改本人、退出/改密重用旧JWT失败；记录真实状态码。 |
| 验收通过条件 | 六接口按原路径/字段/错误码工作，认证与角色/状态/版本检查后端独立有效，TC-01～06通过且无正式页面提前开发。 |
| 下一阶段依赖 | 权限和令牌行为审核通过，用户授权 Phase 4；平台管理可基于已验证 ADMIN 身份。 |

## Phase 4：平台商家与用户管理

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 实现平台账号店铺管理及公开店铺浏览，固定店铺数据边界。 |
| 前置依赖 | Phase 3 通过且用户授权；ADMIN角色、CUSTOMER目标过滤和MERCHANT唯一绑定可用。 |
| 实施范围 | 公开启用店铺分页/详情；平台店铺分页、同事务创建商家账号店铺、编辑信息和启停；仅CUSTOMER账号查询启停与token_version递增；历史快照不改、不物理删除。 |
| 允许修改的目录 | backend/ 的 merchant/admin/publicapi controller、merchant/user service、相关dto/vo/mapper与测试；接口说明和状态/追踪/报告。 |
| 预期新增或更新文件 | PublicMerchantController、AdminMerchantController、AdminUserController、商家管理与用户状态服务、DTO/VO、同事务和权限测试；reports/PHASE_4_REPORT.md。 |
| 预期 API 或页面 | API-33～40；UI-12/13 等 Phase10、UI-14/15 等 Phase12，本阶段不建管理页面。 |
| 单元测试要求 | 创建字段白名单、账号电话与店铺电话区分、店铺字段长度/启停、CUSTOMER限定；新账号固定MERCHANT、拒绝换绑/提权。 |
| 集成测试要求 | TC-39/40及TC-41店铺可见性部分；重复账号/第二步故障全回滚，一店一号；禁用后旧JWT失败、恢复需重登；非ADMIN拒绝；相关后端测试与构建。 |
| 手动验收方法 | 平台创建A/B店铺与商家，编辑/停用B并匿名直接查询，检验公开不可见；启停顾客账号及旧JWT，确认未删除历史。 |
| 验收通过条件 | 八接口符合原文，账号/店铺创建原子性与用户版本更新有证据；停店不禁用商家账号、不批改历史订单；未增加商家账号禁用入口。 |
| 下一阶段依赖 | 两店账号与公开归属基础审核通过，用户授权 Phase 5。 |

## Phase 5：商品、分类与库存管理

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 实现本店商品/分类经营、公开浏览和安全库存调整。 |
| 前置依赖 | Phase 4 通过且用户授权；商家绑定与可用店铺判定已验证，六表归属/外键可用。 |
| 实施范围 | 商品列表/详情/新增编辑删除、独立规格、默认下架；分类名称排序启停删除；公开所选店铺过滤；delta+expectedStock条件调整；上架/禁用分类同锁、历史引用保护。 |
| 允许修改的目录 | backend/ 的 product/category publicapi/merchant controller、service、dto/vo、mapper/XML及测试；接口说明和状态/追踪/报告；不修改订单生命周期。 |
| 预期新增或更新文件 | PublicProduct/CategoryController、MerchantProduct/CategoryController、商品分类服务、库存DTO、公开/经营VO、约束及并发测试；reports/PHASE_5_REPORT.md。 |
| 预期 API 或页面 | API-02～05、15～22、29～31（共15项）；UI-02/10在Phase10、UI-04/11在Phase11。 |
| 单元测试要求 | 价格精度/上限、库存范围/非零delta、规格必填、普通编辑排除stock/status/merchantId、同店分类与字面关键字转义。 |
| 集成测试要求 | TC-07～11、35的商品安全部分、38的商品金额部分、41商品筛选部分、42商品分类部分；双窗口expectedStock竞争、分类启停/上架竞争、引用删除外键保护；相关测试与构建。 |
| 手动验收方法 | A/B商家同分类名，创建6寸/8寸独立商品，上下架/售罄/停店浏览；篡改他店ID和merchantId；重复库存旧值调整被拒。 |
| 验收通过条件 | 15接口与规则一致，所有经营强制本店，不能覆盖库存或跨店换分类；原有快照不重写，合法历史商品只能下架。 |
| 下一阶段依赖 | 同店商品、价格和安全库存基础通过，用户授权 Phase 6。 |

## Phase 6：订单创建与查询

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 完成一店一单、数据库计价/扣库/快照、请求号幂等和三角色订单查询。 |
| 前置依赖 | Phase 5 通过且用户授权；本店商品/分类/商家锁序和库存条件更新已验证；订单请求规范化及BIGINT金额方案已审阅。 |
| 实施范围 | OCreate白名单、重复商品合并、混店拒绝、商家→分类→商品锁、事务扣库和主明细；UK(user_id,request_id)及request_hash重放/处理中；创建/截止时间；顾客/商家/平台分页与详情，平台allowedActions=[]；不开发支付/取消/履约。 |
| 允许修改的目录 | backend/ order controller/service/dto/vo、订单与商品相关mapper/XML、幂等/事务/查询测试；接口说明和状态/追踪/报告；不得更改六表设计。 |
| 预期新增或更新文件 | CustomerOrderController、MerchantOrderQueryController、AdminOrderQueryController、OrderCreate/QueryService、请求规范化/哈希与VO组装、并发/故障测试；reports/PHASE_6_REPORT.md。 |
| 预期 API 或页面 | API-06、07、23、24、27、42、43；UI-03/09在Phase10、UI-05在Phase11、UI-16在Phase12。 |
| 单元测试要求 | 合并排序哈希、换店哈希变化、数量/20项/地址规则、价格与总额界限、快照/字符串ID/时间、查询排序与范围、allowedActions角色计算。 |
| 集成测试要求 | TC-12～18、29、38订单金额部分、42订单查询部分、43；真实MySQL库存1竞争、末商品不足整单回滚、第二明细故障、同号并发/新事务重读；后端构建。 |
| 手动验收方法 | A店下单并核对主明细和库存，修改商品店名后查历史快照；同号同内容重试和换内容/店重试；三角色访问本人/本店/全平台及跨界资源。 |
| 验收通过条件 | 七接口正确；首次201、重放200且原单当前状态；至多一单一扣，无混店/超卖/半笔订单，失败全回滚；平台查询无写动作。 |
| 下一阶段依赖 | 创建、查询、幂等和回滚审核通过，用户授权 Phase 7；超时/停店同时成立的原因和错误优先级、REQ-Q05库存上限后的全量回补边界应先确认。 |

## Phase 7：订单生命周期与模拟支付

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 实现模拟支付、商家接单、配送/自提履约和一次取消回补闭环。 |
| 前置依赖 | Phase 6 通过且用户授权；状态白名单、锁序和异常提交边界已审阅，超时与停店并存语义、REQ-Q05库存上限回补处理边界已确认。 |
| 实施范围 | 0→7支付、7→1专用接单，1→5→2/6→3；顾客仅0取消，商家0/7/1取消/拒单；全部原明细一次回补；30分钟截止/每60秒扫描/停机补扫；支付发现到期或不可用先提交取消再返回409；停店后已支付仍可经营。 |
| 允许修改的目录 | backend/ order动作controller/service、scheduled、相关dto/vo/mapper/XML、事务并发故障测试；接口说明和状态/追踪/报告；不新增支付/退款/流水表或任意调度API。 |
| 预期新增或更新文件 | 支付/接单/状态/取消DTO、OrderLifecycleService与独立事务边界、OrderTimeoutTask、allowedActions完善、各竞争与故障测试；reports/PHASE_7_REPORT.md。 |
| 预期 API 或页面 | API-08、25、26、28、41；ORDER-06后台规则无独立前台接口；页面仍按Phase10～12接入。 |
| 单元测试要求 | 完整合法/非法状态矩阵、错误配送分支、终态、事件先后/保留、到期等于边界、模拟fail、可用店铺及允许动作。 |
| 集成测试要求 | TC-19～28、44、45；支付vs超时、接单vs拒单、制作vs取消、重复回补、第二商品回补故障；验证40908/40915响应后数据库已取消已回补，数据库提交失败不能假报业务成功；扫描/重启补扫实测。 |
| 手动验收方法 | Knife4j演示配送/自提两条完整路径、模拟失败再重试、待接单拒单、制作前取消；到期和停店订单支付后核对状态库存；已支付停店继续履约。 |
| 验收通过条件 | 五接口及任务符合白名单和BR/PAY/DATA；事件只写一次，取消保留已发生支付/接单时间，无超卖/重复回补/终态改写；正常扫描延后≤60秒有证据。 |
| 下一阶段依赖 | 全生命周期及关键并发审核通过，用户授权 Phase 8；统计使用完成数据而非伪造已通过记录；REQ-Q08排行商家名快照选择口径已确认。 |

## Phase 8：销售统计模块

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 完成商家本店和平台全量/按店的只读销售统计与热销排行。 |
| 前置依赖 | Phase 7 通过且用户授权；complete_time和订单/明细快照可靠，至少两店可复现完成/取消数据；REQ-Q08排行商家名快照口径已确认。 |
| 实施范围 | 仅status=3按complete_time半开区间，主表金额/计数、日月范围、补零；明细销量前10稳定排序与范围最新快照；各请求只读一致性快照，本店强制隔离、平台保留停用店历史。 |
| 允许修改的目录 | backend/ stats merchant/admin controller、service/dto/vo、只读聚合mapper/XML与测试；接口说明和状态/追踪/报告；不修改订单/引入报表表。 |
| 预期新增或更新文件 | MerchantStatsController、AdminStatsController、StatisticsService、日期范围与补零组件、Sales/HotProducts VO、聚合查询与测试；reports/PHASE_8_REPORT.md。 |
| 预期 API 或页面 | API-09、32、44、45；至此45接口后端交付范围齐全；UI-06在Phase11、UI-17在Phase12。 |
| 单元测试要求 | 日/月端点、最多366天/12个月、闰日跨年、补零、同销量/金额/ID排序和最新快照标签、空数组。 |
| 集成测试要求 | TC-30～32、33统计参数部分、42统计隔离部分、46统计与平台只读部分；多明细不重复计数、三类时间跨日/月、并发完成时totals/series同快照；后端测试/构建。 |
| 手动验收方法 | 对照两店已完成订单人工汇总核对日/月/全平台/指定店/停店历史；全无数据、中间空桶、下架改名商品排行；越权传merchantId被拒。 |
| 验收通过条件 | 四接口符合STAT-R01～07，金额/数量可核算、稳定前10、口径只读且隔离；无表或历史订单被统计请求修改。 |
| 下一阶段依赖 | 45后端接口及统计审核通过，用户授权 Phase 9；前端视觉阶段可使用稳定契约和有证据的示例数据。 |

## Phase 9：前端视觉规范与组件体系

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 建立一致、可访问且适配三类角色的视觉与交互基础。 |
| 前置依赖 | Phase 8 通过且用户授权；API/错误码/对象字典稳定，Node24.20.0的前端基础工程可构建。 |
| 实施范围 | 色彩/字号/间距/表单/表格/弹窗/状态等规范；三类布局与导航、公共退出、权限守卫；订单状态标签/详情时间线、店铺卡、统计范围、确认/加载/空/错误态组件；不新增业务页面。 |
| 允许修改的目录 | frontend/src/styles、components、layouts、router、composables/utils和相关测试；视觉规范文档、状态/追踪/报告；不重做后端业务或改API。 |
| 预期新增或更新文件 | 三种布局、公共导航/确认/反馈/分页/状态/店铺/订单/图表容器组件、样式tokens、前端规范与组件测试；reports/PHASE_9_REPORT.md。 |
| 预期 API 或页面 | 无新增编号API/页面；为UI-01～17复用组件；API-11公共退出能力准备，不以组件展示替代页面实现。 |
| 单元测试要求 | 路由守卫与三角色菜单、状态映射、确认取消、fieldErrors、空/加载/错误反馈、图片占位、图表生命周期。 |
| 集成测试要求 | 组件联动请求/错误与公共退出；401/403/404/409/423/500反馈；前端测试与build；TC-36先验证公共布局和状态，不宣称全17页面通过。 |
| 手动验收方法 | Chrome/Edge、1366×768和手机尺寸查看公共组件及三布局；键盘焦点、长店名/商品名、空列表、失败及确认交互审阅。 |
| 验收通过条件 | 公共视觉/组件经审阅、三端布局清楚、反馈规范成立，未提前计为业务页面完成；测试/build和视觉证据齐全。 |
| 下一阶段依赖 | 用户审核视觉与组件并授权 Phase 10，接受的规范在后续复用，不擅改已审核布局。 |

## Phase 10：用户端页面

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 完成共用认证/个人中心及用户选店、选购、下单、模拟支付和本人订单界面。 |
| 前置依赖 | Phase 9 通过且用户授权；相关后端接口和公共组件已通过，至少两商家数据可用于端到端。 |
| 实施范围 | 登录/注册/个人中心；商家列表/详情、本店商品/商品详情、订单确认和本人订单；切店确认清空、稳定requestId、后端金额/actions、模拟支付提示、截止倒计时与错误刷新；共用认证页面支持三角色但不代替其管理页。 |
| 允许修改的目录 | frontend/src/views/auth、customer、profile，及其api/stores/router与必要公共组件和测试；状态/追踪/报告；不修改已验证后端契约。 |
| 预期新增或更新文件 | Login/Register/Profile、MerchantList/Detail、ShopProducts/ProductDetail、Checkout/MyOrders对应页面与测试；reports/PHASE_10_REPORT.md。 |
| 预期 API 或页面 | UI-01、02、03、07、08、09、10、12、13共9页，保持原路由；调用API-01/02/06/10～16/23～26/33/34，API-11所有已登录页退出共用。 |
| 单元测试要求 | 表单密码确认/配送自提地址、敏感字段不发送、切店取消/确认、请求号内容变更/网络重试、金额不由前端裁定、allowedActions与过期状态。 |
| 集成测试要求 | 真实API走匿名浏览→注册登录→选店→配送/自提下单→模拟成功/失败→查看/取消；覆盖相关TC-01～07、12/13、16、18～23、29、41/43/45的用户界面部分；前端测试/build。 |
| 手动验收方法 | Chrome/Edge实际点击9页；篡改URL访问他人订单、掉线/401/409/500恢复、店铺停用仍查历史、两个窗口并发和超时重试；截图和操作结果留证。 |
| 验收通过条件 | 九页与UI清单一一对应，登录跳转正确；无角色选择提权、混店、客户端改价或用户已支付取消入口；反馈及时、保留输入、构建与相关E2E通过。 |
| 下一阶段依赖 | 用户端和共用页面审核通过，用户授权 Phase 11；三端共用认证与组件保持。 |

## Phase 11：商家管理端

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 完成本店商品分类库存、接单履约和统计四个管理页面。 |
| 前置依赖 | Phase 10 通过且用户授权；商家登录/绑定、15商品分类接口、订单动作与统计已验证。 |
| 实施范围 | 商品分页/编辑回显/上下架/库存增减；分类名称排序启停删除；订单筛选详情、接单/拒单/制作/配送/备妥/完成、取消原因与自提核对；本店日/月统计与前10；不提供他店切换或平台用户管理。 |
| 允许修改的目录 | frontend/src/views/merchant、对应api/router及必要商家布局/公共组件与测试；状态/追踪/报告；后端仅确有缺陷且在当前授权范围才另行处理。 |
| 预期新增或更新文件 | MerchantProducts、MerchantCategories、MerchantOrders、MerchantDashboard页面及表单/详情/图表适配测试；reports/PHASE_11_REPORT.md。 |
| 预期 API 或页面 | UI-04、05、06、11共4页；调用API-03～05/07～09/17～22/27～32/41，保留精确路由。 |
| 单元测试要求 | 本店归属只读、商品普通编辑不传库存、expectedStock旧值刷新、取消原因、状态分支/actions、确认行为、统计区间与空图。 |
| 集成测试要求 | 真API完整配送/自提接单链及拒单/取消；TC-08～11、18、23～28、30～32、42、44/45的商家界面部分；三角色直达路由/直调接口对照，前端测试/build。 |
| 手动验收方法 | A/B商家分别登录检查商品分类订单统计不混店；双窗口库存/状态冲突反馈、商品历史引用保护、店铺停用后继续处理已支付订单。 |
| 验收通过条件 | 四页功能完整、仅本店经营、平台/顾客无法进入经营流程；动作二次确认、拒单原因和自提核对齐备，相关E2E/视觉/build通过。 |
| 下一阶段依赖 | 商家端审核通过，用户授权 Phase 12；已审核用户端及公共组件不被回归破坏。 |

## Phase 12：平台管理端

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 完成平台商家/用户管理与全平台订单/统计只读页面。 |
| 前置依赖 | Phase 11 通过且用户授权；ADMIN管理与只读查询接口、商家/用户状态规则已经验证。 |
| 实施范围 | 商家账号店铺同事务创建界面、编辑/启停；仅CUSTOMER查询/启停；全平台或按店订单/统计和只读详情；区分账号手机号与业务电话，保留停店历史。 |
| 允许修改的目录 | frontend/src/views/admin、对应api/router、AdminLayout及必要公共组件和测试；状态/追踪/报告；不新增经营写动作/角色修改/账号删除功能。 |
| 预期新增或更新文件 | AdminMerchants、AdminUsers、AdminOrders、AdminDashboard页面与相应表单/筛选/只读详情测试；reports/PHASE_12_REPORT.md。 |
| 预期 API 或页面 | UI-14、15、16、17共4页，调用API-35～40/42～45；至此17页面交付范围齐全。 |
| 单元测试要求 | 管理表单字段白名单、启停确认、用户角色不可改、平台订单actions为空、按店过滤/半开日期区间、无敏感信息显示。 |
| 集成测试要求 | TC-39/40/46及TC-18平台只读、29快照部分；平台创建后真实商家登录、用户停用旧JWT、平台直调商家写接口40302；前端测试/build及既有页面相关回归。 |
| 手动验收方法 | ADMIN实际操作四页，确认无支付/接单/取消/商品经营按钮；按A/B店过滤订单和统计，停用店历史仍在；其他角色直达平台路由受限。 |
| 验收通过条件 | 四页与原UI精确一致，平台只读订单且不能代接单/改商品/支付，用户仅CUSTOMER可管理；17页状态可追溯，测试/build/视觉审核通过。 |
| 下一阶段依赖 | 平台端审核通过，用户授权 Phase 13；形成完整可复现测试数据、启动说明和待修缺陷清单。 |

## Phase 13：系统联调、测试与最终交付

| 项目 | 计划与验收依据 |
| --- | --- |
| 阶段目标 | 以完整需求追踪进行联调、修复、性能/安全/兼容验收和课程交付。 |
| 前置依赖 | Phase 12 通过且用户授权；20功能/45API/17页面均有实现，六表可重建，隔离多商家数据和运行环境明确。 |
| 实施范围 | 逐条TC-01～46、两条履约闭环、全部越权/混店/提权/并发/故障/超时/快照/统计；1万订单至少两商家查询计时；Chrome/Edge/手机和1366×768及以上；启动重建/Knife4j45接口核对；仅修复基线内缺陷。 |
| 允许修改的目录 | backend/frontend/database中与已记录缺陷直接相关文件及测试；docs/测试与交付说明、README、状态/追踪、reports；不改原DOCX或扩功能，跨范围修复先解释关联并依授权处理。 |
| 预期新增或更新文件 | 全场景结果、缺陷复测记录、并发/故障/性能原始记录、视觉记录、部署/启动/演示说明、最终追踪与交付清单、reports/PHASE_13_REPORT.md。 |
| 预期 API 或页面 | 全API-01～45、UI-01～17；不新增编号或自造接口；ORDER-06服务端规则单独验收。 |
| 单元测试要求 | 执行所有相关后端/前端单测，缺陷修复增加针对性回归；金额、状态、幂等、归属、统计和时间边界全覆盖。 |
| 集成测试要求 | 全TC-01～46记录实际输入/操作/期望/实际/证据；真实MySQL竞争与故障注入、隔离数据库重建、前后端分别启动、完整build/verify与浏览器E2E；1万订单保存配置/条件/原始计时，每项常规查询≤2秒。 |
| 手动验收方法 | 按README在确认环境重建并分别启动，演示平台创建商家/启停顾客、顾客选店下单支付、商家接单配送和自提、拒单取消超时、三角色统计与越权；教师/用户逐项审阅证据。 |
| 验收通过条件 | 20/45/17覆盖100%，TC-01～46全部通过且可追溯；角色/混店/超卖/重复回补关键问题为零；性能/兼容/启动重建/接口文档通过，无敏感秘密提交；用户最终审核。 |
| 下一阶段依赖 | 无 Phase 14 自动授权；完成后停止，交付结果与已知限制。发布、commit、push或新需求必须单独由用户明确授权。 |

## 当前停止点（Phase 13.1 最终闭环，2026-12-11）

2026-12-11 Phase 13.1 最终闭环已执行完毕：TC-37 Knife4j/OpenAPI 补齐并 **PASS**（107/107），TC-01～46 合并 **46/46 PASS**，后端 633 项、前端 37 文件 681 项与生产构建通过，最终 JAR 上 18 页面浏览器矩阵、万单 130/130 轮 ≤2000 ms（最大 162.869 ms）均有本轮真实证据；**Phase 13 结论由 PARTIAL 更新为 PASS（课程项目验收口径，待负责人审核；生产部署未执行）**。隔离测试数据已收尾（功能库六表恢复种子基线 2/1/4/8/0/0，JUnit/perf 库 0 行，开发库 3306 未连接未修改），8080/5173/3319/8082 已停止；本轮无 Git 写操作。**本轮完成后停止，不进入 Phase 14，不执行 Git 提交/推送/合并；等待负责人审核。** 详见[Phase 13 最终闭环报告](../../reports/PHASE_13_FINAL_CLOSURE_REPORT.md)。

## Phase 13 历史停止点

2026-12-11 Phase 13 完整验收（综合收尾）已执行完毕：TC 合并口径 45 PASS / 0 FAIL / 1 BLOCKED（TC-37 Knife4j 在线调试，需负责人决定补装或接受缺口），首页、45/45 API、Chrome/Edge 108/108 格页面矩阵与 1 万订单性能均有本轮真实证据。**结论 PARTIAL，等待负责人对 Knife4j 缺口与最终交付作出决定；不自动进入其他阶段。** 隔离测试数据已收尾（功能库六表恢复 2/1/4/8/0/0 种子基线，JUnit/性能库 0 行，开发库 3306 未连接未修改），8080/5173/3319/8082 已停止；未执行 Git 写操作。详见[Phase 13 最终验收报告](../../reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)。

## Phase 12 历史停止点

Phase 0 当时“只允许九份 Markdown”、[文档同步](../../reports/PHASE_9_BASELINE_SYNC_REPORT.md)及 Phase 9～11 当轮停止点保留历史来源。Phase 12 前端交付已完成，历史结论为**建议 PARTIAL，等待负责人审核，不进入 Phase 13，不执行 Git 写操作**；该历史停止点不改变 Phase 13 补充分项的新授权，也不解除 Phase 10、11 真实联调欠项。详细证据见[Phase 12 报告](../../reports/PHASE_12_REPORT.md)。
