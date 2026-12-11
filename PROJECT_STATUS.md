# 项目当前状态

## Phase 13.1 最终闭环（2026-12-11，本轮）

负责人本轮授权补齐 TC-37 的 Knife4j/OpenAPI 在线接口调试，并在最终版本上完成完整回归与文档闭环；允许最小范围修改 `backend/pom.xml`、接口文档配置/注解、安全配置及对应测试，不重新开发首页或已有业务功能，不执行生产部署与 Git 写操作。入场分支 `main`、HEAD `b2c12304b7a890b06e22268f1cddd738fd73c218`；本轮全程只读 Git。**最终结论：PASS（课程项目验收口径，待负责人审核；生产部署/证书未执行）——TC-37 由 BLOCKED 更新为 PASS，Phase 13 总体结论由 PARTIAL 更新为 PASS。** 完整记录见[Phase 13 最终闭环报告](reports/PHASE_13_FINAL_CLOSURE_REPORT.md)与[Phase 13.1 Knife4j 专项报告](reports/PHASE_13_1_KNIFE4J_REPORT.md)。

**本轮交付与验证（真实执行，非历史数字）**

| 范围 | 本轮结果 | 证据 |
| --- | --- | --- |
| Knife4j/OpenAPI 集成 | `knife4j-openapi3-jakarta-spring-boot-starter 4.5.0`（排除传递 springdoc 2.3.0）+ `springdoc-openapi-starter-webmvc-ui 2.9.1`（唯一 springdoc）；未升级 Spring Boot 3.5.16 / JDK 18；无 springfox/javax；兼容 shim `Knife4jCompatibilityConfiguration` 已记录为补偿代码 | `reports/phase13_1-evidence/backend/dependency-tree.log`；专项报告 §2 |
| 接口文档内容 | 标题「蛋糕店订单管理系统 API」、版本 V1.1、10 个中文模块 tag、45 个 operation（operationId 严格 API-01…API-45）、7 个公开接口无 security、38 个 bearerAuth、27 条错误码表、请求/响应/示例；`/doc.html` 200、`/v3/api-docs` 200（45 operation）、`/v3/api-docs/swagger-config` 200 | `reports/phase13_1-evidence/knife4j/` |
| 安全与环境配置 | dev/mysql-test 匿名放行文档 GET 路径；prod 默认关闭 4 个开关且文档路径 `denyAll`（实测匿名 401、已认证 ADMIN 403；业务 API 200）；原有 JWT/角色/归属/账号状态规则不变 | `reports/phase13_1-evidence/environment/prod-closure-http.json` |
| 最终 JAR | `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,067 B，2026-12-11 22:38:43 构建，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A` | `reports/phase13_1-evidence/environment/` |
| 后端完整回归 | **633 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS**（历史 622 项全部保留 + 新增 11 项：OpenApiDocumentationTests 9、DocProductionClosureTests 2） | `reports/phase13_1-evidence/backend-mysql/mvn-test-mysql-final.log` |
| 前端完整回归 / 生产构建 | **37 文件 681 项全部通过**；`npm run build` 成功（Vite 7.3.8，built in 8.34s，保留既有 >500 kB chunk 提示） | `reports/phase13_1-evidence/frontend/` |
| TC-01～46 真实 HTTP | acceptance 原始 **43 PASS / 0 FAIL / 3 BLOCKED**（TC-34/36/37 按设计转专项），三项专项补齐后 **46/46 PASS**；步骤 125 PASS、45/45 API、593 次 HTTP、443 次 SQL、`defects=[]`；TC-37 专项 **PASS**（107/107 检查，Chrome/Edge 各 12 张截图） | `reports/phase13_1-evidence/acceptance/`、`reports/phase13_1-evidence/knife4j/` |
| 万单性能（最终 JAR） | **130/130 轮 ≤2000 ms 且断言通过**，最大 **162.869 ms**（P50 29.658 / P95 120.314 / P99 153.191 ms）；10,000 订单 / 25,000 明细；测后 perf 库 0 行、8082 已停止 | `reports/phase13_1-evidence/performance/` |
| Chrome/Edge 18 页面矩阵（最终 JAR） | **2 浏览器 × 3 尺寸 × 18 页面 = 108/108 格 PASS，1744 条断言 0 FAIL，218 张截图**（Chrome/Edge 各 54/54 格、872 条断言、0 SKIP；未捕获异常 0/console.error 0；执行 291.2s；首页两浏览器×3 视口 PASS；UI-03 自动刷新 Chrome 1227 ms / Edge 1229 ms；清理后功能库六表 2/1/4/8/0/0） | `reports/phase13_1-evidence/browser/` |
| 数据与文件保护 | 开发库 3306 未连接未修改；功能库收尾 **2/1/4/8/0/0**、JUnit/perf 库 0 行；原始 DOCX、`database/` SQL SHA-256 未变；`backend/pom.xml` 属本轮授权修改；历史 `reports/PHASE_*.md` 未修改 | `reports/phase13_1-evidence/environment/final-verification.md` |

**历史 PARTIAL 说明（保留原文）**：下方「Phase 13 完整验收」章节记录的 45 PASS / 1 BLOCKED（TC-37 Knife4j 在线调试）是其当轮真实结果，保持原文与数字不回写；本轮仅以新增证据把 TC-37 更新为 PASS，并据此把总体结论更新为 PASS。已接受政策/限制保持不变：`ACCEPTED-POLICY-01`、REQ-Q04、REQ-Q08、DEC-01、库存长期容量边界、offset 分页非原子、3 秒轮询非强实时、>500 kB chunk、无商家账号启停 API（KN-04）；**生产部署/证书未执行**，不得表述为“已部署生产”。本轮无 Git 写操作。

## Phase 13 完整验收（2026-12-11，当轮综合收尾，历史结论保持原文）

负责人本轮授权综合收尾：顾客端首页开发、既有页面缺陷排查、Phase 10/11/12 真实验收、完整 Phase 13、文档与最终交付。入场分支 `main`、HEAD `b2c12304b7a890b06e22268f1cddd738fd73c218`；本轮全程只读 Git，未执行 add/commit/push/merge/reset/rebase/checkout。**最终结论：PARTIAL——TC-01～46 中 45 项 PASS、1 项 BLOCKED（仅 TC-37 的 Knife4j/OpenAPI 在线调试子项），其余功能、权限、性能与 Chrome/Edge 三尺寸页面均有本轮真实证据。** 完整记录见[Phase 13 最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)。

**交付与验证（本轮真实执行，非历史数字）**

| 范围 | 本轮结果 | 证据 |
| --- | --- | --- |
| 顾客端首页（新增补充页面，不占原 UI 编号） | 新增 `frontend/src/views/shop/HomeView.vue` + `HomeView.test.js`；`/` 由空白 `FoundationOutlet` 改为首页，保留 9 条 `?notice=` 权限提示；其余 22 条路由与守卫零改动；前端全量 **37 文件 681 项通过**、生产 build 成功；Chrome 三尺寸 **138 项检查、16 张截图 PASS** | [首页报告](reports/HOME_PAGE_REPORT.md)、`reports/final-acceptance-evidence/home/` |
| 后端回归（含真实 MySQL 套件） | `mvnw -B test`（`CAKE_MYSQL_TEST_ENABLED=true`，隔离 JUnit 库 `cake_order_system_phase13_mysql_test`）：**622 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS**；后端源码本轮无最终修改，phone 校验修复已按负责人决定撤销，保持原契约 | `reports/final-acceptance-evidence/backend-mysql/mvn-test-mysql.log` |
| TC-01～46 真实 HTTP | 真实 JAR 8080 + 隔离 MySQL 3319，无 Mock：**593 次 HTTP、365 次 SQL，43 PASS / 0 FAIL / 3 BLOCKED**；TC-34 由 1 万订单性能专项补齐、TC-36 由浏览器矩阵补齐（合并为 PASS）；TC-37 的六表重建与 45 路由一致性 2 步 PASS，Knife4j 在线调试 1 步 BLOCKED | `reports/final-acceptance-evidence/acceptance/` |
| 45 个 API | **45/45** 均有真实成功调用及权限/错误码断言 | `acceptance/api-coverage.json` |
| 1 万订单性能 | 隔离 perf 库（10,000 订单 / 25,000 明细 / 2 商家，8 种状态、361 天）；26 场景 × 5 轮 = **130/130 轮 ≤2000 ms，最大 147.507 ms**；测后六表归零、8082 已停止 | `reports/final-acceptance-evidence/performance/` |
| Chrome/Edge 页面矩阵 | 真实 Chrome 158 + Edge 158 × 1366×768/1920×1080/390×844 × 18 页面（17 原始页 + 首页）：**108/108 格 PASS（Chrome 877 项、Edge 873 项检查）、224 张截图、0 未捕获异常/0 console.error**；UI-03 自动刷新 Chrome 1216 ms / Edge 1387 ms | `reports/final-acceptance-evidence/browser/summary.md` |
| 数据库隔离 | 仅使用 `127.0.0.1:3319` 临时 MySQL 8.0.19 的三个临时库（功能测试 / 后端 JUnit / 性能）；**开发库 `127.0.0.1:3306/cake_order_system` 未连接、未修改**；临时库由 `database/` 下 SQL 初始化，原始 SQL 未改；验收脚本夹具按记录 ID 精确清理残留 0，Lead 最终收尾后功能库六表恢复种子基线 **2/1/4/8/0/0**，JUnit/性能库六表均 0 行；8080/5173/3319/8082 已停止 | `reports/final-acceptance-evidence/environment/final-cleanup.md`、最终验收报告 §7 |

**PARTIAL 原因（唯一阻塞点）**：TC-37 的 Knife4j/OpenAPI 在线调试无法执行——`backend/pom.xml` 未包含 springdoc/knife4j 依赖，`/doc.html`、`/v3/api-docs` 不可用；该依赖属受保护文件，本轮未自行修改 pom，需负责人决策是否补装（补装后须重跑后端回归）。其余 TC 无 FAIL。

**已确认政策与边界**：`ACCEPTED-POLICY-01`（2026-12-11）不需要大陆手机号校验，后端保持原实现，非法手机号由 DB `ck_order_phone` 拒绝并返回 HTTP 500/50001，不记缺陷；REQ-Q04 超时优先；长期库存容量不足为已接受非阻断业务边界；已知边界保留 offset 分页非原子、3 秒轮询非强实时、>500 kB chunk 提示、无商家账号启停 API（KN-04）；生产部署/HTTPS 证书本轮未执行。Phase 10/11/12 历史 PARTIAL 结论与历史报告原文保留，不回写。

## Phase 13 补充子项历史交付（2026-12-11，历史语境）

负责人以“Phase 13 补充需求：顾客端我的订单实时更新”单独授权本轮，**不构成完整 Phase 13 系统总验收授权**；Phase 10 原报告及其 PARTIAL 验收结论保持不变，不提前修改。入场分支 `lihaideyonghu-dev`、HEAD `f3e679bb3781be3d7b916da8d79eacc44c74956c`，工作区已有 Phase 12 未提交改动，全部保留、未被覆盖。本轮未改后端契约、数据库结构或依赖，未新增 API。

UI-03 `/orders/mine` 增加前端只读定时轮询（默认 3000ms，复用 API-23/24 与既有订单、详情、时间线和 allowedActions）：订单列表、当前打开的订单详情、本次提交订单、状态与生命周期时间线自动刷新；显示最近刷新时间、手动刷新入口和自动刷新状态/暂停/失败行内提示；以首屏响应建立历史基线，按订单与状态变化去重提醒，提醒中的状态名使用后端 `statusName` 真实枚举。页面隐藏暂停、恢复立即刷新，路由离开/退出登录清理定时器，任何时刻最多一个在途轮询周期，AbortSignal 与版本号防止旧响应覆盖；网络失败静默重试且不重复弹窗；自动刷新使用已应用查询参数，不重置分页/筛选、不覆盖筛选草稿或取消原因、不关闭详情；支付/取消期间暂停轮询；40908 只刷新服务器真实状态、不重试支付；不自动支付、取消或修改状态，金额、商品快照和状态以服务器返回为准。

验证：前端最终 **36 文件、662 项测试通过**（入场 34 文件、624 项；净增 2 文件/38 项），生产 build 成功（既有大 chunk 提示保留）。真实联调使用本机 MySQL 8.0.19 专用测试库 `cake_order_system_phase2_test`（开发库 `cake_order_system` 未连接、未修改）、既有后端 JAR（SHA-256 `1FAF9498…9852F159`，dev profile，127.0.0.1:8080）及真实 HTTP：69 项断言全部通过，覆盖三角色真登录、配送/自提单完整 7→1→5→2/6→3、顾客取消、40908 三连、40402/40302/40102 越权与归属、allowedActions 边界；数据库六表从 3/1/1/2/3/3 到 3/1/1/2/6/6，仅新增 3 单 3 明细，无删除、无既有数据异常。Chrome 158 与 Edge 158 真实无头浏览器（真实 Vite + 真实 JAR + 真实 MySQL，无 Mock adapter）各 **120 项检查 PASS、35 张截图**，完成“顾客下单支付 → 商家 3 秒轮询发现并接单 → 顾客自动刷新 7→1→5→2→3、详情/时间线、提醒去重、筛选保留、隐藏/恢复、断网恢复、手动刷新、allowedActions、40908、非本人 40402、退出清理”的双端全流程。联调中发现并修复一个真实前端缺陷（本次提交订单的旧快照覆盖列表新状态，导致状态提醒缺失），修复后双浏览器复跑 PASS。完整联调边界、清理与已知限制见 [Phase 13 报告](reports/PHASE_13_REPORT.md)。

**本轮补充分项建议 PASS，等待负责人审核。** 完整 Phase 13 最终验收（TC-01～46 全量、17 页总验收、1 万订单性能、生产部署等）未在本轮授权及执行范围内，不提前标记通过；Phase 10/11/12 历史 PARTIAL 结论与真实联调欠项保持原文。测试库夹具按本轮记录 ID 精确清理并复核六表 0 行，开发库行数不变；本机 MySQL80 服务保持运行，JAR/Vite 已停止。未执行 Git 写操作。**完成后停止，等待负责人审核，不自动进入其他阶段。**

## Phase 12 历史交付（2026-12-11）

负责人特别授权在 Phase 11 保持 **PARTIAL** 的情况下进入 Phase 12；Phase 10、11 的真实联调欠项继续有效，不回写历史结论。本轮入场为 `lihaideyonghu-dev` / `f3e679bb3781be3d7b916da8d79eacc44c74956c`，工作区干净；HEAD 已包含 Phase 11 提交，以现场检查替代请求中的旧 HEAD。

UI-14/15 复用已有管理实现，补齐创建时间、安全详情、键盘交互及会话响应保护；新增 UI-16 `/admin/orders` 和 UI-17 `/admin/dashboard`，复用 API-35～40/42～45、公共布局、分页、状态、时间线、统计范围与既有 ECharts。订单仅 GET，历史快照保留，`allowedActions=[]`；统计使用服务器汇总、补零及排行，区分订单创建时间和统计完成时间。完整前端修改前 **29 文件、550 项通过**，最终 **34 文件、624 项通过**，生产构建成功；Chrome/Edge 三种尺寸的最终记录见[Phase 12 报告](reports/PHASE_12_REPORT.md)。浏览器为真实浏览器配内存 Mock API，不代表真实后端/数据库联调。

现有接口没有商家账号状态或商家账号启停入口，UI-14 对账号状态显示“暂无数据”，只启停店铺；统计没有商家数/顾客数，UI-17 仅展示实际支持指标。商家、顾客详情使用列表中的显式安全字段，没有新增详情接口或后端契约。

**Phase 12 建议 PARTIAL，等待负责人审核。** 本轮没有后端/数据库启动或连接、真实商家创建、账号启停、SQL/DDL、依赖安装或 Git 写操作；真实同事务创建与登录绑定、旧 JWT、历史保护和后台越权直调仍未验收，1045 未在本轮重试或宣称解决。原始 DOCX、SQL、后端、Phase 8～11 业务和历史报告保持。**完成后停止，不进入 Phase 13。** 下方旧阶段中的“当前/本轮/停止点”保留历史语境，当前以本节为准。

## Phase 11 历史交付（2026-12-11）

负责人特别授权在 Phase 10 保持 **PARTIAL** 的情况下直接执行 Phase 11；这只覆盖商家 UI-04/05/06/11 和订单自动刷新，不代表 Phase 10 的真实接口联调已完成。当前分支 `lihaideyonghu-dev`、HEAD `968c87b0f1283ac2cf5b9e5dd833bf45d73ac7ff`；入场已有未提交 Phase 11 源码、测试、依赖清单及截图，均先审计保护，再增量补齐。本轮没有 Git 写操作、依赖安装、后端或数据库操作。

四页沿用既有商品分类、Phase 8 履约、Phase 9 公共组件和 Phase 9.1 统计接口。新增 3 秒只读轮询、独立全量待接单扫描、历史基线和 ID 去重提醒、主动开启提示音、隐藏暂停/恢复、取消与旧响应保护；补齐库存冲突刷新失败后的重新获取、旧会话隔离和统计重试权限/零值空态。最终前端 **29 文件、550 项通过**，生产构建成功；Chrome/Edge 最终稳定源码浏览器证据见[本轮报告](reports/PHASE_11_REPORT.md)和[浏览器说明](reports/phase11-evidence/session-browser/README.md)，全部明确采用 Mock API。

**Phase 11 建议 PARTIAL，待负责人审核。** 真实数据库业务接口联调、真实双商家/三角色直调和数据库并发验收本轮未执行；没有向 `127.0.0.1:3306/cake_order_system` 写测试数据。Phase 10 原报告及 PARTIAL 保持，原 DOCX、SQL/DDL、后端、依赖文件和历史报告按入场哈希保护。完成后停止，不进入 Phase 12；后续真实数据验证所需范围和精确清理方案见本轮报告。

下方各旧阶段中的“本轮”“当前”“未授权下一阶段”均保留当轮历史语境；当前授权及停止点以本节为准。

## Phase 10 历史交付（2026-12-10）

负责人已正式接受 Phase 8、Phase 9.1、文档基线同步及原计划 Phase 9 为 PASS，历史报告原始结论保留。本轮正式执行原计划 Phase 10 的九个用户端及共用页面，不进入 Phase 11。入场只读检查为 `lihaideyonghu-dev`、HEAD `25b17e1a05046597e35a797788e1a8d4a6a2826b`、工作区干净；修改前 `npm.cmd test` 为 19 文件、339 项通过，与 Phase 9 一致。以下旧文首及章节中的“本轮”指历史 Phase 9，当前结果以后续 [Phase 10 报告](reports/PHASE_10_REPORT.md)为准。

Phase 10 已新增 UI-07/08/12/13，保留并补齐 UI-01/02/03/09/10；九页源码及模拟 API 覆盖完成。最终前端 **22 文件、417 项通过**，比基线净增 78 项，生产构建成功（既有大 chunk 提示仍在）；Chrome/Edge 在 1366×768、390×844 各 122 项模拟 API 浏览器检查通过，各 30 张最终截图。真实隔离 MySQL 使用正常鉴权和 TLS 连接探测，提供的凭据返回 1045，未执行业务 SQL、夹具或真实 HTTP 流程，未访问 3306。故本阶段建议 **PARTIAL**，等待可用隔离连接及负责人审核；完整命令、证据和后端手机号 DTO 静态差异见 [Phase 10 报告](reports/PHASE_10_REPORT.md)。本轮没有修改后端、原 DOCX、SQL/DDL、依赖或历史报告，也没有 Git 写操作。完成后停止，不进入 Phase 11。

## Phase 9 历史状态快照

- 检查日期：2026-12-10（Asia/Shanghai），唯一开发目录 `D:\study\cake`；现场只读检查当前分支 `lihaideyonghu-dev`，实际 HEAD `ecc526c190a884c45da4ea4973c9ada2038b7509`，与指定基线一致。工作区已有未提交文档、后端代码及未跟踪的 Phase 9.1 源码、测试和报告，不按干净工作区处理，全部保留。
- 当前授权：**原计划 Phase 9——前端视觉规范与公共组件体系**。负责人本轮正式接受 Phase 8、Phase 9.1 为 PASS 并授权 Phase 9；此前文档同步限制和待审核表述属于上轮历史语境，原 AGENTS、README 与历史报告保持。
- 当前交付：设计 Tokens、三角色公共布局/导航/退出、12 个 UI 组件、8 个业务基础组件和规范已完成，**PASS 建议，等待负责人审核**。现有分页/确认框及布局实际接入公共基础，顾客四个既有路由以 embedded 布局补齐会话栏，不改业务 View、API 或后端。完整前端 19 文件 339 项通过，生产构建成功；Chrome/Edge 各 182 项检查通过。详见 [Phase 9 报告](reports/PHASE_9_REPORT.md)和[视觉规范](docs/frontend/DESIGN_SYSTEM.md)。
- **当前停止点：Phase 9 交付后等待负责人审核；Phase 10 未获授权，不自动进入。** Phase 9.1 仍是补充后端工作包，不重编号为原计划 Phase 9；其历史证据仍以[原报告](reports/PHASE_9_1_REPORT.md)为准，Phase 8 历史边界仍见[最终验收报告](reports/PHASE_8_FINAL_ACCEPTANCE.md)。本轮只执行前端验证，未重跑后端或数据库。
- UI-06 商家数据统计、UI-16 平台订单查看、UI-17 平台数据统计仍待开发；前端统计 API 封装、ECharts 图表、页面权限和交互测试仍未完成，后续完整系统验收保留于 Phase 13。
- 本轮开始即已有的 `reports/MEMBER_4_REMAINING_SCOPE_AUDIT.md`、`reports/PHASE_9_1_REPORT.md`、`reports/PHASE_9_BASELINE_SYNC_REPORT.md` 及其他未跟踪文件予以保留，历史报告不回写。当前源文件为《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》，修订日期 2026-11-26；历史 V1.1 转录来源记录保持。原始 DOCX、SQL/DDL、后端、依赖锁、API 与其他成员业务 View 受保护，不连接或操作任何数据库。下方各历史阶段章节中的“本轮”仅指对应历史阶段，不表示本次重新执行。

## Phase 9.1 已交付后端与历史验收边界

下表测试数字及“待审核”保留历史报告语境；负责人本轮已正式接受 Phase 9.1 PASS，当前认可状态以文首为准。本轮没有重跑后端测试或连接数据库。

| 范围 | 实现及证据边界 |
| --- | --- |
| API-09 / API-44 | 商家本店 / 平台全量或指定商家销售统计；只读 `status=3`、`complete_time`，北京日期半开区间、366 天/月初最多 12 月，主表独立分桶、精确金额、补零、同请求 totals/series 一致 |
| API-32 / API-45 | 完成明细按商品 ID 汇总数量/subtotal；销量、金额、ID 稳定前十，连续 rank；名称/规格读取范围内最新完成明细快照，当前店名按 REQ-Q08 处理 |
| API-42 / API-43 | ADMIN 平台订单 AND 筛选分页与详情；复用既有订单映射，含顾客 ID 和生命周期、商家及商品历史快照，`allowedActions=[]`，没有平台经营写接口 |
| REQ-Q08 批准变更 | 负责人选择方案 A：仅 API-32/45 的 `merchantName` 取当前 `cake_merchant.name`；商品快照选择、销量、销售额不变，商家改名不拆分排行，停用商家历史保留；普通订单详情店名仍取订单历史快照，不改原 DOCX/DDL |
| 测试、构建与结论 | 历史新增测试 119 项、全量后端 622 项通过，其中真实 MySQL 263 项通过；独立 JAR HTTP 32 次请求通过，Maven package 成功。263 为 622 子集，test/package 不累加；均为[Phase 9.1 报告](reports/PHASE_9_1_REPORT.md)历史证据，本轮未重跑。PASS 建议待负责人审核，不扩大为页面或全系统验收 |
| 未完成与停止边界 | UI-06、UI-16、UI-17、前端统计 API 封装、实际 ECharts、页面权限与交互测试仍待完成；原计划 Phase 9 公共基础已按本轮授权交付，Phase 10～13 未整体完成。Phase 9 完成后停止，等待负责人审核，不自动提交、推送、合并或进入 Phase 10 |

实际 Phase 8 商家专项的 API-07/27 对应原计划 Phase 6、API-08/28/41 对应原 Phase 7、UI-05 及获批 UI-04 修复对应原 Phase 11；实际 Phase 9.1 的 API-09/32/44/45 对应原 Phase 8、API-42/43 对应原 Phase 6。原计划 Phase 9 视觉规范与公共组件、Phase 10 用户端 9 页、Phase 11 商家端 4 页、Phase 12 平台端 4 页及 Phase 13 系统总验收均保留，详见[阶段计划执行记录](docs/plan/PHASE_PLAN.md)。

## Phase 6 / 7 历史交付与验证（2026-12-06）

| 项目 | 当前结果与边界 |
| --- | --- |
| ORDER-01 / API-06 | `POST /api/orders`：首次 201、重放 200；受保护字段 40302；跨店 40001；40401/40902/40903/40913/40915；整单事务、锁序「商家→分类→商品」、条件扣库防超卖、明细快照、后端计价 |
| ORDER-02 / API-23、24 | `GET /api/orders`、`GET /api/orders/{id}`：强制本人条件，越权统一 40402；QOrder 7 个筛选项、半开区间、≤366 天；allowedActions 由后端计算 |
| ORDER-05 / API-25 | 支付 0→7 只写一次 `pay_time`；`result=fail`→40914 状态不变；超时→先取消回补再 40908；停店→先取消回补再 40915 |
| ORDER-04 / API-26 | 顾客取消仅在 status=0；取消+逐行回补同事务且只生效一次；40905/40906 |
| ORDER-06 | 后台每 60 秒扫描、单批 500、单笔独立事务；数据库时钟判定 `now >= expire_time`；单笔失败不影响批内其他订单 |
| UI-09 | `/checkout`：选购明细、数量增减、配送/自提、自提隐藏地址、requestId 内容变化才换号、40907 换号、成功后跳转并高亮新订单 |
| UI-03 | `/orders/mine`：订单号/状态/方式/日期筛选、分页、明细展开、按 allowedActions 显示模拟支付与取消（reason 1～200）、失败刷新 |
| 后端验证 | 新增 9 项契约 + 7 项真实 MySQL/HTTP；全量 468 项通过（失败/错误/跳过 0）；package 成功 |
| 前端验证 | 新增 6 项页面测试（UI-09 三项、UI-03 三项），12 文件 157 项通过；生产 build 成功，大 chunk 提示保留 |
| 数据库保护 | 复用 Phase 2 六表 DDL，无新增迁移；隔离临时 MySQL 8.0.46，未连接用户开发库；验证后停止并删除临时目录 |
| 文件与 Git | 分支已从 `qxy-dev` 切出 `ydy-dev`；提交身份设为 `杨丁一 / 1227956685@qq.com`（仅本仓库）。已完成 1 次 `chore` 提交（停止跟踪 `backend/target`、`frontend/node_modules`、`frontend/dist`），五次业务提交与推送由用户自行执行 |

业务规则与错误码见[顾客订单与支付说明](docs/order/ORDER_MANAGEMENT.md)；详细实现选择、测试边界与复现命令见[Phase 6 报告](reports/PHASE_6_REPORT.md)、[Phase 7 报告](reports/PHASE_7_REPORT.md)。

## Phase 5 历史交付与验证

| 项目 | 当前结果与边界 |
| --- | --- |
| PROD-01 / API-02、15、16 | 公开商品分页/详情/分类；仅启用店铺+启用分类+上架商品；售罄可见不可下单；停用店铺 40404 |
| PROD-02 / API-03～05、17、18 | 本店商品分页、详情、新增（默认下架）、编辑（不改库存/状态/归属）、删除（历史引用 40910） |
| PROD-03 / API-29、30 | 库存 delta+expectedStock 条件更新（40911）；上下架须分类启用（40913）；同值幂等 |
| PROD-04 / API-19～22、31 | 本店分类查询/新增/改名排序/删除/启停；同店重名 40901；有商品 40909；禁用须先下架 |
| UI-02 / UI-10 | `/shop/:merchantId`、`/shop/products/:id`：店铺名/电话/地址/简介、分类、搜索、分页、商品卡、详情、售罄禁用、错误与空状态 |
| UI-04 / UI-11 | `/merchant/products`、`/merchant/categories`：本店筛选分页、表单、库存增减、上下架与删除确认、分类管理 |
| UI-01（协助补齐） | `/login`：三角色共用、无角色选择、按服务器角色跳转、安全 redirect、401/403/423 提示；未登录访问后台/商家页跳登录 |
| API-33/34（协助补齐） | 公开商家分页/详情；只返回启用店铺且绑定账号启用的公开字段，不可用统一 40404 |
| 权限与参数 | 后端独立校验 JWT 当前角色/状态/版本/店铺绑定；客户端 merchantId 40302；他店资源 404；fieldErrors 契约不变 |
| 后端验证 | 54+19 项 Catalog、13+3 项公开商家；全量 452 项在 MySQL 8.0.46 通过，失败/错误/跳过 0；package 成功 |
| 前端验证 | 原 85 项 + 新增 66 项（含登录页 11）= 151 项通过；生产 build 成功，既有大 chunk 提示保留 |
| JAR 与接口 | 打包 JAR 连接隔离临时 MySQL，28 项 HTTP 检查全部通过；另验证奶油星球登录、公开 7 件/商家 8 件、API-33/34；验证后停止并删除临时数据目录 |
| 页面与图片 | Chrome 158：UI-01 登录页、UI-02、UI-10、UI-04、UI-11、新增商品/分类弹窗、390×844 移动端；真实照片 + 真实登录 |
| 演示数据 | `database/seed/` 提供可提交的奶油星球种子（4分类、8商品；账号 `13900000001`，密码单独提供）；`database/demo/` 为旧本地脚本，含明文密码、不提交 |
| 数据库保护 | 未连接用户开发库/测试库，未执行 DDL/正式种子；临时 MySQL 8.0.46 实例与数据目录已删除 |
| 文件与 Git | 原始 DOCX、AGENTS、成员一业务实现、数据库 DDL、依赖锁保持；仍为 `qxy-dev` 分支，未 init/commit/push |

详细契约与证据见[商品分类库存说明](docs/catalog/CATALOG_MANAGEMENT.md)、[Phase 5 报告](reports/PHASE_5_REPORT.md)及[成员二报告材料](docs/catalog/MEMBER_2_REPORT_CONTENT.md)。

## 环境与版本差异

- JDK 18.0.2.1、Spring Boot 3.5.16、Maven Wrapper 3.3.4 / Maven 3.9.11、MyBatis-Plus 3.5.18 沿用。
- Phase 13.1 新增 Knife4j（`knife4j-openapi3-jakarta-spring-boot-starter`）4.5.0 + springdoc 2.9.1 接口文档依赖（springdoc 唯一版本，排除 knife4j 传递的 2.3.0），未升级 Spring Boot 3.5.16 / JDK 18；兼容 shim 见[专项报告](reports/PHASE_13_1_KNIFE4J_REPORT.md) §2.3。
- Phase 8 / 8.2 历史实测 Node **v24.20.0 / npm 11.19.0**，与 ENV-01 一致；当时前端全量测试及构建均在该版本执行。Phase 5/6/7 报告中的 22.23.1 属历史环境；Phase 8.2.3 未运行测试或构建。
- MySQL 测试断言与 `DatabaseTool` 已按用户决定放宽为 **8.0.x**；本机 8.0.46 上全量 468 项（含订单模块 16 项）通过，不强制全组重装 8.0.19。真实库套件需同时提供 `JWT_SECRET_BASE64`（随机 32 字节以上）与 `_test` 后缀库名。
- 未修改系统/用户环境变量、PATH、PowerShell ExecutionPolicy，未安装依赖。

## Phase 4 历史交付与验证

Phase 4（2026-11-26）由成员一交付 MERCH-01、USER-05、API-35～40、UI-14/15：ADMIN 商家分页、同事务创建商家账号店铺、编辑/启停店铺、固定 CUSTOMER 查询与启停；后端 363 项、前端 85 项通过，JAR 与 Chrome/Edge 两页检查通过。详细证据见 [Phase 4 报告](reports/PHASE_4_REPORT.md)；该报告结论保留当时范围，不回写为 Phase 5 新增测试计数。

API-33/34（公开商家列表/详情）与 UI-01 登录页原属成员一范围、当时未实现；本轮经用户确认由成员二协助补齐，公开商家读取与登录页已通过测试和真实登录验证，待成员一评审后计入其正式交付。UI-02 的店铺电话/地址已接入 API-34 并实际展示。

## 阶段状态

| 阶段 | 状态 |
| --- | --- |
| Phase 0 | 文档成果及历史报告保留；用户已确认完成 |
| Phase 1 | 历史有条件通过；fieldErrors 已在 Phase 3.1 补齐 |
| Phase 2 | 用户已确认通过；正式账号种子仍暂缓 |
| Phase 3 / 3.1 | 用户已确认通过；历史报告保留 |
| Phase 4 | 成员一交付待审核（API-35～40、UI-14/15）；API-33/34 由成员二协助补齐，待成员一评审 |
| Phase 5 | 本轮成员二范围已交付，另协助 UI-01/API-33/34；测试/构建/JAR/真实登录截图完成，待审核 |
| Phase 6 | 成员三范围已交付（API-06/23/24、UI-09），待审核；API-07/27 已由商家专项补齐，API-42/43 由 Phase 9.1 补齐后端，历史验证见 Phase 9.1 报告 |
| Phase 7 | 成员三范围已交付（API-25/26、ORDER-06、UI-03），待审核；API-08/28/41 由本次商家专项补齐 |
| 本次 Phase 8 商家专项 | **PASS（负责人已在本轮正式接受）**；API-07/08/27/28/41、UI-05 及获批补充修复证据完整，原阶段计划及历史报告不改 |
| Phase 8.2 / 8.2.1 / 8.2.2 / 8.2.3 / 8.3 | 技术交付、专项审计、负责人决策归档及长期容量分析完成；长期库存容量不足为已接受的非阻断业务边界，当前结论见最终验收报告 |
| Phase 9.1 补充后端工作包 | **PASS（负责人已在本轮正式接受）**；API-09/32/42/43/44/45 已完成；UI-06/16/17、前端封装/实际图表和页面测试仍待开发 |
| 原计划 Phase 8（统计） | API-09/32/44/45 已由 Phase 9.1 补齐后端，保留原阶段名称及报告历史，不把商家履约专项改名为统计阶段 |
| 原计划 Phase 9 | 公共基础已交付，本轮 339 项前端测试、构建及双浏览器检查通过，PASS 建议等待负责人审核；不自动进入 Phase 10 |
| 原计划 Phase 10～13 | 用户端 9 页、商家端 4 页、平台端 4 页及系统总验收的原归属保留；已有页面成果按历史交付计入，各阶段未整体完成，不自动扩展授权 |
| Phase 13 补充分项 | 顾客端 UI-03 我的订单实时更新已交付并完成真实 HTTP 与 Chrome/Edge 双端联合验证，**PASS 建议，等待负责人审核**；完整 Phase 13 总验收仍未执行 |
| Phase 13 完整验收（2026-12-11 综合收尾） | **PARTIAL**：TC-01～46 中 45 PASS / 1 BLOCKED（TC-37 Knife4j 在线调试子项，待负责人决策）；45/45 API 真实覆盖，Chrome/Edge 108/108 格 PASS，1 万订单 130/130 轮 ≤2000 ms；详见[最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)（当轮历史结论，原文保留） |
| Phase 13.1 最终闭环（2026-12-11） | **PASS（课程项目验收口径，待负责人审核；生产未部署）**：TC-37 转 PASS、TC-01～46 合并 46/46、后端 633 项、前端 681 项、万单 130/130 轮最大 162.869 ms、浏览器矩阵见本轮证据；见[闭环报告](reports/PHASE_13_FINAL_CLOSURE_REPORT.md)与[专项报告](reports/PHASE_13_1_KNIFE4J_REPORT.md) |

## 待确认与验证边界

1. API-33/34 与 UI-01 为成员二协助补齐，需成员一评审归属；如成员一已有同名实现，以其版本为准合并测试。
2. UI-05 已在本次专项实现，MERCHANT 登录默认进入 `/merchant/orders`。UI-07/08/12/13 仍待对应授权。
3. Phase 8 / 8.2 的 Node 24.20.0 全量前端复跑已完成；本轮 Phase 9 在同一 Node 版本完成339项前端测试及构建。MySQL 仍接受 8.0.x，历史隔离实例8.0.19/8.0.46证据保留，本轮未重跑后端或数据库。
4. 真实照片已接入（`frontend/public/images/cake-01.png`～`cake-08.png`）；单张最大约 1.7 MB，部署/弱网演示前建议压缩。
5. 正式 ADMIN/MERCHANT 参数化种子继续暂缓；`database/seed/` 为可提交的课程演示种子（无明文密码，账号密码单独提供），`database/demo/` 为旧本地脚本、含明文密码、不提交。
6. TC-07～11、29、35、36、38、41、42、46 的历史记录只覆盖当时范围；Phase 8 与 Phase 8.2 补充商家履约和库存边界实测，Phase 9.1 补充统计与平台订单后端验证，历史结果见 Phase 9.1 报告；完整 46 场景及 17 页仍待后续阶段与 Phase 13。TC-11 的回补上界按 DEC-01 单列当前结果。
7. 本轮未修改 `cake_category`、`cake_product` DDL；成员二分工中提到的“建表 SQL”即 database 目录既有 Phase 2 脚本。
8. **REQ-Q04 已由负责人确认**：同一支付同时满足「已超时」与「店铺停用或商家账号禁用」时，优先判断付款超时，返回现有 40908，不改成 40915；保留现有支付判断实现与 `UNPAID_TIMEOUT` 原因，不新增错误码。
9. **BR-07/09 回补上界已由 Phase 8.2 的 DEC-01 回应**：方案 A 不变，任一商品回补超过 INT 上限则本次取消失败、订单及全部库存整单事务回滚。当前技术实现保证数据一致性；长期库存容量不足已接受为不阻断本专项最终验收的已知业务边界，长期处置尚未解决；不截断、不丢弃回补、不伪造库存损耗、不绕过约束，不新增放弃回补规则，不自行改变自动取消重试、延期、终止或人工干预流程。
10. **平台订单与统计后端已实现**：API-09/32/42～45 由 Phase 9.1 授权交付，历史结果见 Phase 9.1 报告；UI-06/16/17 及前端统计配套仍未完成，不伪造页面入口。REQ-Q08 仅变更热销店名，普通订单详情的历史店名不变。
11. 订单号采用 32 位去连字符 UUID，满足 `uk_order_no` 且与前端 32 字符筛选上限一致；需求未规定格式，属实现选择。
12. TC-15（并发抢最后一件库存）仍未补做；TC-25～28、44 的商家履约/取消/并发、TC-42/45 的商家相关部分保留 Phase 8/8.2 历史证据。平台、统计后端历史结果单列于 Phase 9.1 报告，不将完整 TC-42/45/46 或全 17 页标为全部通过。
13. **Phase 13 补充分项的真实联调边界**：本机 MySQL80 服务及其专用测试库 `cake_order_system_phase2_test` 由负责人在运行时提供凭据授权使用；凭据未写入源码、配置、报告或证据文件。测试库夹具按本轮订单/商品/分类/商家/账号精确 ID 清理，最终六表 0 行；开发库 `cake_order_system` 未连接或修改。完整 Phase 13 的 TC-01～46、全 17 页、1 万订单性能与生产部署仍未执行。**（2026-12-11 更新：TC-01～46、45 API、18 页 Chrome/Edge 矩阵与 1 万订单性能已由本轮 Phase 13 完整验收真实执行，见上方章节与最终验收报告；生产部署仍未执行。）**
14. **Phase 13.1 最终闭环后的边界**：TC-37 已补齐并 PASS，Phase 13 结论更新为 **PASS（课程项目验收口径，待负责人审核）**；生产部署/HTTPS 证书/生产配置注入未执行，Knife4j 兼容 shim 待后续升级匹配版本处理，>500 kB chunk、offset 分页非原子、3 秒轮询非强实时、无商家账号启停 API（KN-04）等已知边界继续保留，均需另行授权。

Phase 6/7 的变更、测试、构建与边界见[Phase 6 报告](reports/PHASE_6_REPORT.md)、[Phase 7 报告](reports/PHASE_7_REPORT.md)，业务规则见[顾客订单与支付说明](docs/order/ORDER_MANAGEMENT.md)；Phase 5 历史结论见[Phase 5 报告](reports/PHASE_5_REPORT.md)，不回写。成员三范围已停止开发，等待审核；不得自动进入下一阶段或执行正式种子。分支 `ydy-dev` 的提交与推送由用户自行执行。

## Phase 8 历史验证与停止状态

| 检查 | 2026-12-08 实际结果 |
| --- | --- |
| 后端 | 新增请求 6 项 + 真实库/HTTP/并发/回滚 12 项；全量 test 486/0/0/0，不跳测试的 package 再跑 486 项并成功 |
| 前端 | Node 24.20.0 / npm 11.19.0；14 文件 190 项通过，build 成功，既有大 chunk 提示保留 |
| Chrome / Edge | 两浏览器各 25 项检查通过；真实登录、配送和自提、拒单和取消、409 冲突、网络错误恢复，桌面/窄屏截图已检查 |
| 数据库 | 仅新临时实例 8.0.19 的 `cake_order_system_phase8_test`；全量测试后六表 0 行；浏览器夹具精确清理后六表再次 0 行 |
| 保护 | DOCX 和三份 DDL 前后 SHA256 相同；依赖、正式阶段计划和旧报告未改；开发库未连接 |
| Git | fetch 后按授权 ff-only 至 8b842a8，保留 ydy-dev；无自动 commit/push |

本轮 JAR、Vite、浏览器和临时 MySQL 已停止。自动审批拒绝递归删除临时数据目录（仅返回 blocked by policy），保留 `C:\Users\xiaochao\AppData\Local\Temp\cake-phase8-oUFrAA`，未绕过拒绝。测试证据保存在 backend/target/phase8-evidence、phase8-browser，均为忽略的生成物。

**以上为 Phase 8 当时的审核交付状态及 REQ-Q05 未决记录；当时后续方案 A 以 Phase 8.2 为据，专项最新结论见最终验收报告，统计与平台订单后端后由 Phase 9.1 补充。当前授权与下一阶段以文首为准；此处停止语句仅保留历史阶段边界。**

## Phase 8.2 历史验证与审核状态（2026-12-08）

**当时整体 PARTIAL，待负责人审核执行偏差和交付证据。** 以下保留 Phase 8.2 的历史技术验证，功能范围严格限于库存回补与负 delta；DEC-01已记录。执行偏差与 REQ-Q04 的后续决定见末尾 Phase 8.2.3 记录，本轮未重跑下列验证。

| 项目 | 最新结果 |
| --- | --- |
| 方案A | 原事务、状态条件及商品ID升序保留，long聚合/计算、FOR UPDATE当前库存、原子结果边界；失败全单回滚 |
| UI-04/05 | 合法负数及整数范围修复；安全固定提示、保留原状态/详情/原因、loading恢复、无虚假成功及重试 |
| 公共契约 | API-29后端未改；容量失败HTTP500/50001、原data.requestId不变，其他系统异常保持通用提示 |
| 自动化与构建 | 后端最终test/package各503项，失败/错误/跳过0；前端14文件250项通过，build成功 |
| 浏览器及收尾 | 最终JAR上Chrome/Edge各69项真实检查通过；补充停店历史配送/自提完整HTTP回归5检查；夹具精确清理后六表0行，自持服务及3319/8080/5173监听已停止 |
| 保护 | 17份受保护文件哈希复核不变，六表结构指纹保持，开发库未连接；原需求转录及历史报告保留 |
| 执行偏差 | 首次新空隔离库初始化执行原约束脚本中的11条ALTER TABLE，违反当轮字面禁令；该历史事实保留，负责人已限范围接受且不要求回滚，详见下节及原审计 |
| Git | lihaideyonghu-dev，基线7b40745e7877b8e05d30bce5e2d99a87f0e952b4；未暂存/提交/推送/合并 |

详见 [Phase 8.2 报告](reports/PHASE_8_2_REPORT.md)。历史报告中的待审状态不回写；以下保留 Phase 8.2.3 当时归档，最新接受边界与专项 PASS 建议见末尾最终验收记录。

## Phase 8.2.3 历史决策归档与当时验收状态（2026-12-09）

**决策归档完成，等待负责人审核；Phase 8 整体继续 PARTIAL。** Phase 8.2 技术验证已完成、Phase 8.2.1 执行偏差审计已完成、Phase 8.2.2 负责人决策已确认、Phase 8.2.3 文档归档完成。技术测试数字和六表清理、停服结果均为既有证据，本轮未执行测试、构建或数据库操作。

1. **11 条 ALTER TABLE 偏差已接受，不要求回滚**：接受范围仅为 `127.0.0.1:3319/cake_order_system_phase8_2_test` 的这 11 条 SQL，涉及原设计 8 个外键和 29 个 CHECK、未改变字段定义。原审计分类 A 仅适用于这 11 条；没有证据表明它们作用于原开发库或正式数据库。六张测试表最终 0 行及实例正常停止均为 Phase 8.2 历史收尾记录，不代表本轮实时检查。接受不表示完全符合原执行禁令，也不扩至 `CREATE DATABASE`、`CREATE TABLE`、`CREATE INDEX`、`ALTER USER`；其他初始化操作仍按原审计单独说明，不作整个历史会话未访问开发库的保证。
2. **长期库存容量不足继续待确认**：方案 A 的整单事务回滚保持；数据一致性保护不等于长期容量不足的最终业务处置已解决。不自行新增或改变自动取消的重试、延期、终止、放弃回补或人工干预规则。
3. **REQ-Q04 已确认采用超时优先**：付款超时与店铺停用或商家账号禁用同时发生时返回现有 40908，保留现有支付业务判断，无需重新开发，不新增错误码或改动无关支付逻辑。

归档依据见 [Phase 8.2.3 决策归档](reports/PHASE_8_2_3_DECISION_ARCHIVE.md)和 [Phase 8.2.1 原始审计](reports/PHASE_8_2_1_DEVIATION_AUDIT.md)。后续须单独确认长期库存容量不足的最终业务处置，并完成 Phase 8 最终验收。本阶段结束后停止，等待负责人审核，不进入 Phase 8.3 或 Phase 9，不提交、推送或合并 Git。

## Phase 8 Final Acceptance 历史专项结论（2026-12-09）

**专项状态：PASS（Codex 验收建议，等待项目负责人最终确认）；Phase 8.2 技术交付完成。** 本轮复核原始需求对应条目、源码、历史报告、原始日志与追踪关系，没有发现本次商家专项内尚未完成的强制需求。历史测试未重跑，数据库未连接，详情见[最终验收报告](reports/PHASE_8_FINAL_ACCEPTANCE.md)。

- 长期库存容量不足为**已接受的已知业务边界，不作为 Phase 8 最终验收阻断项**。超过 INT 上限时取消事务失败，订单及全部库存保持原状；长期业务处置尚未解决，不表述为技术已解决。
- 自动取消保持默认 60 秒机制（fixedDelay，上轮结束后等待 60 秒）、每轮最多 500 笔、原有排序及失败后的后续扫描重试；单笔失败整单回滚。不承诺每笔必定在 60 秒内取消，不新增异常状态、表、API、管理员页面、复杂调度或独立库存审计模块，不要求 Phase 8.4 额外异常处理开发。
- REQ-Q04 **已确认**：同时付款超时与停店或商家账号禁用时超时优先，取消提交后返回现有 `40908`；若回补使取消无法提交，保留现有 `50001`。支付代码保持原样。
- 11 条 ALTER TABLE 属**负责人已接受的已记录执行偏差，不要求回滚**。保留原审计分类 A 及违反当轮禁令的事实；不扩大到 CREATE DATABASE、CREATE TABLE、CREATE INDEX 或 ALTER USER，不描述成完全合规。
- 本次 PASS 仅限商家订单专项及获批补充修复；统计、平台订单、TC-15、TC-34 万单性能、完整 46 场景和全 17 页仍在原验收边界之外，Phase 9 计划不变。本轮结束停止，等待负责人审核，不暂存、提交、推送或合并。
