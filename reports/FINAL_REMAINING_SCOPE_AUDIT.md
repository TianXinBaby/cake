# 全项目遗留问题审计与 Phase 13 补测清单

审计角色：auditor（共享任务板 task-2）
审计日期：2026-12-11（Asia/Shanghai，审计时点约 20:41–20:47；20:45 做收尾状态更新，见 §1.4/§1.5 注记）
项目目录：`D:\study\cake`
审计依据：AGENTS.md、PROJECT_STATUS.md、TODO.md、docs/plan/PHASE_PLAN.md、docs/requirements/REQUIREMENTS_BASELINE.md、docs/requirements/TRACEABILITY_MATRIX.md、docs/frontend/DESIGN_SYSTEM.md、reports/PHASE_10/11/12/13 报告、reports/PHASE_8_FINAL_ACCEPTANCE.md、reports/MEMBER_4_REMAINING_SCOPE_AUDIT.md、当前实际源码与当前真实运行环境。

**本审计只做状态盘点与缺口清单，不执行 TC 验收，不对任何未执行项写 PASS。** 未修改任何源码、SQL、依赖、原始 DOCX 或历史报告；未执行 Git 写操作；未连接 3306 开发库；只在隔离 MySQL 3319 上执行 `SELECT/SHOW`，只对真实后端 8080 执行登录与只读 HTTP（含预期失败的角色/参数探测）；未创建业务数据。

## 0. 证据分级与状态定义

### 0.1 证据分级（本报告全篇强制区分）

| 标记 | 含义 | 是否可作为本轮 Phase 13 通过依据 |
| --- | --- | --- |
| **H** | 历史报告/历史测试代码记录的证据（Phase 0～13 补充分项及此前各阶段）。本审计仅阅读报告与测试定义，未重跑原始日志 | 否。可作为“已实现且有历史符合性证据”的旁证，不能冒充本轮结果 |
| **R** | 本轮（2026-12-11 综合收尾轮）新产生的证据：Lead 的环境基线、本轮后端 622 项回归、本轮前端 662 项回归/构建、本审计员本轮只读探测 | 是，但 R 仅覆盖其实际执行范围 |
| **P** | 本轮计划执行、审计时**未完成**（任务板 task-1/3/4/5 进行中） | 否。一律不得写 PASS |

### 0.2 状态定义

- **COMPLETE**：实现文件存在，且存在与要求对应的历史自动化/真实证据（H），或本轮已产生直接证据（R）。COMPLETE 不等于本轮 Phase 13 该条已通过；凡带 P 的仍须本轮实测。
- **PARTIAL**：实现存在但存在已记录的契约偏差、只完成部分子项、或仅有 Mock/部分证据。
- **MISSING**：无实现文件/无对应行为。
- **BLOCKED**：受本轮保护边界、环境或未决需求限制，当前无法取得通过证据。

### 0.3 审计时点说明

本报告反映 **2026-12-11 20:41 前后** 的现场状态。审计期间其他成员仍在写盘（首页、TC 脚本、浏览器/性能证据），文内已逐项标注“审计时点”状态；最终收尾事实以 Lead 最终验收与各成员证据目录为准。

## 1. 审计时点事实快照

### 1.1 代码与工作区（R）

| 项目 | 实查值 |
| --- | --- |
| 分支 | `main`（`## main...origin/main`） |
| HEAD | `b2c12304b7a890b06e22268f1cddd738fd73c218`（merge: integrate Phase 12 and Phase 13） |
| 审计时工作区 | `M frontend/src/router/index.js`；`?? frontend/src/views/shop/HomeView.vue`；`?? reports/final-acceptance-evidence/`（均为其他成员本轮成果，审计未改动） |
| 受保护对象 | 原始 DOCX、`database/**`、`backend/pom.xml`、`frontend/package-lock.json` 等由 Lead 在 [environment-baseline](../reports/final-acceptance-evidence/environment/environment-baseline.md) 记录 SHA-256 基线；本审计未写入 |

### 1.2 真实运行环境（R，只读核对）

| 服务 | 地址 | 实查 |
| --- | --- | --- |
| 后端真实 JAR | `http://127.0.0.1:8080` | 监听中（java pid 18448）；ADMIN/MERCHANT 真实登录 200；真实 DB 指向 3319 功能测试库 |
| 前端 Vite | `http://127.0.0.1:5173` | 监听中（node pid 19852）；`GET /` 200 |
| 隔离 MySQL | `127.0.0.1:3319` | 监听中（mysqld pid 24936）；`SELECT VERSION()` = **8.0.19**；`lower_case_table_names=1`、`utf8mb4_0900_as_cs` 会话按 Lead 基线 |
| 开发库 3306 | — | 未连接、未读出、未修改（本轮禁止） |
| 3319 上的库 | — | `cake_order_system_phase13_test`（功能验收）、`cake_order_system_phase13_mysql_test`（JUnit 真实 MySQL 套件）、`cake_order_system_phase13_perf`（1 万订单性能，审计时 0 数据） |

### 1.3 六表现场（R）

| 表 | 列数 | 审计时行数（phase13_test） | 说明 |
| --- | --- | --- | --- |
| sys_user | 12 | 2 | ADMIN 13800000000 + MERCHANT 13900000001 |
| cake_merchant | 9 | 1 | 奶油星球 merchantId=1，status=1 |
| cake_category | 7 | 4 | 4 个启用分类 |
| cake_product | 12 | 8 | 8 商品（7 上架、其中 1 件售罄；1 下架） |
| cake_order | 25 | 0 | 本轮基线，验收期间由成员按记录 ID 创建并清理 |
| cake_order_item | 9 | 0 | 同上 |

活库结构另见 §7.1：仅六张业务表、74 列、29 个 CHECK、9 条外键列引用（8 个 FK 约束）、唯一键与索引与 DDL 一致。本表是审计时点快照；收尾更新（20:45）时功能库出现验收成员创建的 CUSTOMER 与订单夹具（3 用户/1 订单），属正在进行的验收造数，最终清理结果以各任务证据为准。

### 1.4 本轮已产生的新证据（R）

| 证据 | 内容 | 位置 |
| --- | --- | --- |
| 环境基线 | 代码基线、运行时版本、三库用途、账号、六表基线 2/1/4/8/0/0、受保护文件哈希 | [environment-baseline.md](../reports/final-acceptance-evidence/environment/environment-baseline.md) |
| 后端回归 | 本轮 `mvn test`：**Tests run: 622, Failures: 0, Errors: 0, Skipped: 0，BUILD SUCCESS**（2026-12-11T20:39:18） | [mvn-test-mysql.log](../reports/final-acceptance-evidence/backend-mysql/mvn-test-mysql.log) |
| 前端回归 | 本轮 `npm.cmd ci` 恢复依赖后：**36 文件、662 项全部通过**；`npm.cmd run build` 成功（保留 >500 kB chunk 提示） | environment-baseline §3 |
| 审计只读探测 | 三角色中实有 2 角色真登录、公开/管理/商家只读接口、角色越权 40302、参数错误 40001、40401/40402/40404 等，见附录 A | 本报告附录 A（原始响应体在 `%TEMP%\audit-http`，非仓库交付物） |
| 首页回归（收尾更新） | 20:43:40 **37 文件、681 项全部通过**（新增 HomeView.test.js）；20:44 生产 build 成功（保留 ChartContainer 569.95 kB / index 1,299.22 kB 的 >500 kB 提示） | [全量测试日志](final-acceptance-evidence/home/logs/full-test.log)、[构建日志](final-acceptance-evidence/home/logs/build.log) |
| 性能数据（收尾更新） | perf 库已导入 **10,000 订单 / 25,000 明细**（批次 P13B1，2 商家 32 商品 6 账号，2025-12-15～2026-12-10） | [manifest](../reports/final-acceptance-evidence/performance/data/manifest.json)；原始计时结果审计时未生成 |

> 上述 622/662/681 是本轮**回归基线**，不是 TC-01～46 验收结果；不能据此宣称任何 TC 本轮 PASS。681 已包含首页新增测试文件（36→37 文件、662→681 项）。

### 1.5 审计时进行中的本轮交付（P，未完成）

| 任务板任务 | 交付 | 审计时状态 |
| --- | --- | --- |
| task-1 home-dev | `HomeView.vue` + 根路由修复 + `HomeView.test.js` + 首页三尺寸浏览器证据 | **部分完成（收尾更新）**：`HomeView.vue`（46,198 B/20:43:38）与 `HomeView.test.js`（22,847 B/20:42:33）已写入，`router/index.js` 已指向 HomeView；20:43 全量 37 文件/681 项通过、20:44 build 成功；**浏览器三尺寸证据仍未生成**，`application.test.js`/`vite.config.js` 已由其他成员同步修改 |
| task-3 acceptance | `phase13-acceptance.mjs` + TC-01～46 真实 HTTP 证据 | 进行中。审计时未见 `reports/final-acceptance-evidence/acceptance/`；收尾时功能库已出现验收造数（3 用户/1 订单） |
| task-4 browser | 18 页 × Chrome/Edge × 3 尺寸真实浏览器验收 | 进行中。审计时未见 `reports/final-acceptance-evidence/browser/` |
| task-5 perf | 1 万订单性能（独立 8082 + perf 库） | **数据已就绪、计时未出（收尾更新）**：perf 库 10,000 订单/25,000 明细已导入（manifest），原始计时与 summary 审计时未见 |
| Lead | 环境基线、后端 622 回归、后续总报告 | 见 §1.4 |

## 2. 统计总览

| 对象 | 总数 | 状态分布 | 结论摘要 |
| --- | --- | --- | --- |
| 20 项功能需求 | 20 | COMPLETE 19 / PARTIAL 1 / MISSING 0 / BLOCKED 0 | 全部有实现与历史自动化证据；ORDER-01 含 1 个已记录未修的后端 phone 校验偏差；全部条目本轮真实环境仍需复核（P） |
| 45 项 API | 45 | 实现存在 45/45；H 证据 45/45；R 审计直接探测 24/45；P 待真实验收 45/45（按 TC 全量口径） | 路由/权限骨架真实存在；写接口与 CUSTOMER 路径须由 task-3 真实执行 |
| 17 个原始页面 + 新增首页 | 17 + 1 | 原始 17：实现 COMPLETE（H）+ 本轮真实浏览器 P；首页：PARTIAL（测试与构建已通过 R/20:43–20:44，浏览器证据仍缺） | 历史浏览器证据均为 Mock（Phase 10/11/12）；真实浏览器仅 Phase 13 补充分项覆盖订单流（H） |
| 46 个验收场景 | 46 | 历史自动化证据较完整 39 / 历史部分 3（TC-17、22、29）/ 历史未执行 3（TC-15、34、37）/ 历史仅 Mock 1（TC-36）；收尾更新时未见 acceptance/browser/原始计时证据落盘，本轮已执行并通过 0 | **本轮不得写 PASS**；TC-37 受 Knife4j 缺失影响为 BLOCKED 风险 |
| 六张核心表 | 6 | COMPLETE（R 实测结构/约束/索引；与 DDL 一致） | 无多余核心表；74 列、29 CHECK、8 FK |
| 三种角色权限 | 3 | 实现 COMPLETE（H+R 部分） | 后端 Security 路径规则 + 每请求 DB 身份/版本/归属校验；R 探测见附录 A |
| 新增非编号缺口 | 1 | MISSING：Knife4j/OpenAPI 在线接口文档 | 见 §3.1 KN-01；需负责人决策 |

> 计数口径：功能、API、页面（17 原始 + 首页单独）、TC 均按需求编号全集计数，无缺号；详细逐项表见 §3～§6。

## 3. 20 项功能需求逐项审计

状态语义见 §0.2；“本轮实测”列全部为 **P（未完成）**，除明确标注 R 的只读探测外，不得视为通过。

| 编号 | 需求 | 状态 | 实现文件（后端 / 前端） | 历史证据（H） | 本轮待验收（P）与缺口 |
| --- | --- | --- | --- | --- | --- |
| USER-01 | 顾客注册（手机号即 username/phone，固定 CUSTOMER，密码 6～20 散列，同号 40901） | COMPLETE | `controller/auth/AuthController.java`（POST /api/auth/register）、`service/auth/AuthenticationService.register`、`dto/AuthRequests.java`；`views/auth/RegisterView.vue`、`views/auth/validation.js` | AuthHttpMySqlTests 注册/重复/提权拒绝；AuthRequestsTests；Phase 3 报告；前端 accountPages.test.js；Phase 10 Mock 浏览器 | P：真实注册、同号 40901、role/status/merchantId 提权 40302 未在本轮执行（task-3） |
| USER-02 | 登录与退出（2h JWT、失败 5 次锁 10 分钟、退出使全部旧令牌失效、按角色跳转） | COMPLETE | `AuthController`、`AuthenticationService.login/logout`、`security/JwtService.java`、`security/JwtAuthenticationFilter.java`；`views/auth/LoginView.vue` | AuthHttpMySqlTests（锁定/退出双令牌/禁用）、JwtServiceTests、JwtAuthenticationFilterTests；login.test.js；Phase 3/10 | R：ADMIN/MERCHANT 真实登录 200；匿名 `/api/users/me` 40102。P：第 5 次锁 10 分钟、退出旧 JWT、三角色跳转真实流程 |
| USER-03 | 个人信息（本人账号/昵称/手机号/角色，仅改昵称） | COMPLETE | `controller/user/UserController.java`（GET/PATCH /api/users/me）、`dto/AuthRequests.nickname`；`views/profile/ProfileView.vue` | AuthHttpMySqlTests users/me；accountPages.test.js；Phase 3/10 | R：ADMIN/MERCHANT GET 200。P：CUSTOMER 真实读取、敏感字段 40302、只改昵称 |
| USER-04 | 修改密码（原密码校验、BCrypt、旧 JWT 失效重登） | COMPLETE | `UserController`（PATCH /api/users/me/password）、`AuthenticationService.password`；`ProfileView.vue` | AuthHttpMySqlTests 改密/旧令牌；accountPages.test.js | P：真实改密后旧 JWT 40102 与重新登录未执行 |
| USER-05 | 平台用户管理（仅 CUSTOMER 查询/启停，不改角色/不删/不显密码） | COMPLETE | `controller/admin/AdminController.java`（GET /api/admin/users、PATCH /{id}/status）、`service/admin/AdminService.customerStatus`；`views/admin/UsersView.vue` | AdminHttpMySqlTests（列表/筛选/敏感字段/启停及令牌版本）；management.test.js；Phase 4 | R：ADMIN GET 200（当时 0 条 CUSTOMER）。P：真实创建 CUSTOMER 后启停、旧 JWT 失效、非 CUSTOMER 拒绝 |
| PROD-01 | 商品浏览与详情（选启用商家，启用分类+上架商品，分类/关键字/分页，售罄可见不可下单） | COMPLETE | `controller/catalog/PublicCatalogController.java`、`service/catalog/PublicCatalogService`；`views/shop/ShopProductsView.vue`、`ProductDetailView.vue` | CatalogHttpMySqlTests；Phase 5；Phase 10 Mock 浏览器 | R：`GET /api/products?merchantId=1` 200（7 条）、`/api/products/1` 200、`/api/categories` 200；404 商品 40401。P：下架/停用店/售罄真实展示 |
| PROD-02 | 商品管理（本店分页、详情、新增默认下架、编辑不改库存/状态/归属、删除历史引用 40910） | COMPLETE | `controller/catalog/MerchantCatalogController.java`、`service/catalog/MerchantCatalogService`；`views/merchant/ProductsView.vue` | CatalogHttpMySqlTests（CRUD/40910/归属）；Phase 5；Phase 11 Mock 浏览器 | R：MERCHANT 列表 200、详情 200/不存在 40401。P：真实新增/编辑/删除与历史引用保护 |
| PROD-03 | 上下架与库存（delta+expectedStock 40911、分类启用才可上架、条件更新防覆盖/负库存） | COMPLETE | `MerchantCatalogController`（PATCH /stock、/status）、`mapper/CatalogMapper` 条件更新；`ProductsView.vue` | CatalogHttpMySqlTests（40911/并发/分类）；MerchantOrderHttpMySqlTests 并发 40911；Phase 5/8.2 | P：真实双窗口同旧 expectedStock、负数 40001、分类停用不可上架 |
| PROD-04 | 分类管理（本店名称/排序/启停/删除，同店唯一、异店可同名、禁用须先下架） | COMPLETE | `MerchantCatalogController` 分类接口、`CatalogMapper`；`views/merchant/CategoriesView.vue` | CatalogHttpMySqlTests（40901/40909/启停）；Phase 5 | P：真实同店重名/删除有商品/禁用有上架商品 |
| ORDER-01 | 顾客下单（白名单、后端计价、整单事务、扣库防超卖、请求号幂等、跨店 40001、快照） | **PARTIAL** | `controller/order/CustomerOrderController.java`（POST /api/orders）、`service/order/OrderService.create`、`dto/OrderRequests.java`、`mapper/OrderMapper.insertOrder`；`views/shop/CheckoutView.vue` | OrderHttpMySqlTests（快照/幂等/40902/40903/40907）；OrderRequestsTests；Phase 6 | **缺口 D-01**：`OrderRequests.java` 第 53 行 `v.text("phone",20,false)` 未做大陆手机号正则，非法 phone 可能穿透 DTO 后由 DB CHECK 失败返回 50001 而非 40001+fieldErrors（Phase 10 静态发现，本轮仍未修）。P：真实全链路、并发/回滚/幂等 |
| ORDER-02 | 订单查询（本人/本店/平台只读；快照、状态、方式、金额、事件时间） | COMPLETE | `CustomerOrderController`（GET /api/orders、/{id}）、`MerchantOrderController`（GET 列表/详情）、`AdminOrderController`（GET 列表/详情）、`mapper/OrderMapper`；`views/shop/MyOrdersView.vue`、`views/merchant/OrdersView.vue`、`views/admin/AdminOrdersView.vue` | OrderHttpMySqlTests、MerchantOrderHttpMySqlTests、StatisticsAndAdminOrdersHttpMySqlTests；Phase 6/9.1 | R：ADMIN 平台订单 200（0 条）；MERCHANT 本店 200；越权/匿名 40102/40302。P：CUSTOMER 本人/他人 40402、平台全平台+筛选 |
| ORDER-03 | 订单状态推进（接单后制作，配送/自提分支，按原状态条件更新，不跳级/回退/改终态） | COMPLETE | `MerchantOrderController`（PATCH /status）、`service/order/MerchantOrderService`、`OrderMapper` 条件 UPDATE；`Views/merchant/OrdersView.vue` | MerchantOrderHttpMySqlTests（全分支/错误分支/事件时间）；Phase 8 | P：真实 1→5→2→3 / 6→3 与非法跳转 40906 |
| ORDER-04 | 取消订单（用户仅本人待付款；商家 0/7/1；必填原因；取消+全量回补同事务只一次） | COMPLETE | `CustomerOrderController`（POST /{id}/cancel）、`MerchantOrderController`（POST /{id}/cancel）、`OrderService.cancel`、`OrderInventoryRestorer` | OrderHttpMySqlTests、MerchantOrderHttpMySqlTests（重复取消/回补一次/回滚）；Phase 7/8 | R：ADMIN 调商家取消路径 40302（仅权限层）。P：真实用户/商家取消、40905/40906、库存回补核对 |
| ORDER-05 | 模拟支付（本人未超时待付款；成功 0→7 只写一次 pay_time；fail 40914；停店先取消回补再 40915） | COMPLETE | `CustomerOrderController`（POST /{id}/payment）、`OrderService.pay`、`OrderErrorCode`；`MyOrdersView.vue`、`CheckoutView.vue` | OrderHttpMySqlTests（支付码/停店/超时）；Phase 13 补充分项真实 HTTP（H：69 项断言含 0→7、40908、allowedActions） | P：本轮真实支付成功/失败/停店场景重跑（task-3） |
| ORDER-06 | 未付款超时（30 分钟、后台每 60 秒扫描、单批 500、单笔独立事务、数据库时钟判定） | COMPLETE | `service/order/OrderTimeoutTask.java`（@Scheduled 60s）、`OrderTimeoutService.java`、`OrderService.cancelTimeout`、`OrderMapper.timeoutCandidates` | OrderHttpMySqlTests.timeoutPaymentCancels；MerchantOrderHttpMySqlTests.timeoutScanDefers；Phase 7 报告；Phase 13 补充分项以测试进程参数延后扫描验证 40908（H） | P：真实把 expire_time 置过去→支付 40908；等待 ≤65s 观察后台扫描自动取消（task-3） |
| ORDER-07 | 商家接单（待接单 7→1、写 accept_time 一次、不二次扣库、平台不代接单、拒单走取消） | COMPLETE | `MerchantOrderController`（POST /{id}/accept）、`MerchantOrderService.accept`；`OrdersView.vue` | MerchantOrderHttpMySqlTests.accept；Phase 8；Phase 13 补充分项真实 HTTP/浏览器（H） | P：真实重复接单 40906、平台 40302、拒单回补 |
| STAT-01 | 销售额与订单量（商家本店/平台全平台或指定店，完成时间、日/月、补零、折线/柱状） | COMPLETE | `controller/stats/MerchantStatisticsController.java`、`AdminStatisticsController.java`、`service/stats/StatisticsService`、`mapper/StatisticsMapper`；`views/merchant/DashboardView.vue`、`views/admin/AdminDashboardView.vue` | StatisticsAndAdminOrdersHttpMySqlTests（北京零点半开/多明细计数一次/补零/一致性快照）；Phase 9.1（H：622 中 263 真实 MySQL） | R：两端 sales 200（空范围）。P：本轮用 SQL 构造跨日/跨月 complete_time 边界复核金额与计数 |
| STAT-02 | 热销商品排行（完成明细按商品 ID 汇总、稳定排序取 10、最新商品快照、平台含店名） | COMPLETE | 同上（hot-products 接口、StatisticsMapper 排行 SQL）；统计页排行区 | StatisticsAndAdminOrdersHttpMySqlTests（销量/金额/ID 排序、补零、快照、停用店历史、REQ-Q08 当前店名）；Phase 9.1 | R：两端 hot-products 200（空）。P：真实构造并列/超 10 种/改名/下架历史 |
| MERCH-01 | 平台商家管理（创建账号+店铺同事务、一店一号、查询/编辑/启停、不代经营） | COMPLETE | `controller/admin/AdminController.java`（merchants CRUD）、`service/admin/AdminService.create/editStatus`、`mapper/AdminMapper`；`views/admin/MerchantsView.vue` | AdminHttpMySqlTests（创建/重复/回滚/编辑/启停/令牌）；Phase 4；Phase 12 Mock | R：ADMIN 列表 200（1 条）。P：本轮真实 API-36 创建商家+真实登录绑定、失败回滚、重复账号 40901 |
| MERCH-02 | 商家浏览与选择（公开启用店铺名称/简介/电话/地址，选店后仅看该店，切店确认清空） | COMPLETE | `controller/merchant/PublicMerchantController.java`、`service/merchant/PublicMerchantService`；`views/shop/MerchantsView.vue`、`MerchantDetailView.vue`、`stores/cart.js`、`router/index.js` 切店守卫 | PublicMerchantHttpMySqlTests；Phase 5；Phase 10 Mock 浏览器（切店确认） | R：`/api/merchants` 200（1 条）、`/api/merchants/1` 200、不存在 40404。P：双商家真实展示/停用过滤/切店清空 |

### 3.1 非编号需求与交付物缺口

| 编号 | 缺口 | 状态 | 事实与依据 | 影响 |
| --- | --- | --- | --- | --- |
| KN-01 | **Knife4j / OpenAPI 在线接口文档** | **MISSING** | `backend/pom.xml` 无 springdoc/knife4j 依赖；Java 源码无 `@Operation/@Tag/@Schema`；`application*.yml` 无 OpenAPI 配置；README 仅有 Markdown 45 接口表。原文第 2.3 技术选型“其他：JWT、Knife4j、ECharts”、NFR“接口文档可在 Knife4j 在线调试”、第 9 章交付“45 项 Knife4j 接口说明”、TC-37“核对 Knife4j”均指向该能力 | TC-37 无法按原文通过；NFR-06/07 交付物缺一项。本轮 pom.xml 被列为受保护基线且“禁止新增依赖”类约束，需负责人决策：本轮接受为已知缺口 / 单独授权引入并重跑后端回归 |
| KN-02 | 顾客端首页（本轮新增，非原 17 页） | **PARTIAL（浏览器证据待补）** | 收尾更新：`frontend/src/views/shop/HomeView.vue`、`HomeView.test.js` 已落盘，`router/index.js` 已接入；R：20:43 全量 37 文件/681 项通过、20:44 build 成功。缺：首页真实浏览器三尺寸证据（task-4） | 18 页浏览器验收依赖该页完成；不影响原 17 页验收口径 |
| KN-03 | 生产部署/重建说明与 TC-37 重建验证 | PARTIAL | README 有启动/重建步骤（§启动项目步骤、INITIALIZATION_GUIDE），历史未按 README 在隔离环境完整重建并核对 45 接口；本轮 Lead 用 DDL 初始化三库（R），但“按 README 重建+Knife4j 核对”未执行 | TC-37 前半可补测；后半受 KN-01 阻断 |
| KN-04 | 商家账号禁用的维护来源（需求歧义） | BLOCKED（待确认） | 原文定义“商家账号禁用后”行为，但 API-38 只启停店铺、API-40 只启停 CUSTOMER；README 明示“API-38 不修改商家账号状态”。不得自增管理接口 | 不阻断既有 TC（停店语义可测）；TC-45“商家账号禁用”只能以 DB 直改模拟，最终报告须注明口径 |

## 4. 45 项 API 逐项审计

说明：权限列来自 `config/AuthenticationConfiguration.java`（ADMIN→`/api/admin/**`、MERCHANT→`/api/merchant/**`、CUSTOMER→`/api/orders`+`/api/orders/**`、公开 GET 白名单）及各 Service 的 DB 当前身份校验；H 证据为本审计实际检索到的测试类/报告；R 为本次只读探测结果（详见附录 A）；所有 API 的 **本轮真实全面验收均为 P（task-3）**。

| API | 方法与路径 | 实现（controller） | 权限 | H 证据（测试类/报告） | R 审计探测 | 本轮 P 待测 |
| --- | --- | --- | --- | --- | --- | --- |
| API-01 | POST `/api/auth/login` | AuthController | 匿名 | AuthHttpMySqlTests、JwtServiceTests、Phase 3 | **200**（ADMIN、MERCHANT） | 三角色、锁定、错误码 |
| API-02 | GET `/api/products` | PublicCatalogController | 匿名 | CatalogHttpMySqlTests | **200**（records=2,total=7）；缺 merchantId **40001** | 分类/关键字/分页/下架过滤 |
| API-03 | POST `/api/merchant/products` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | 未探测（写） | 新增默认下架/归属/他店分类 |
| API-04 | PUT `/api/merchant/products/{id}` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | 未探测（写） | 编辑不改库存/状态/归属 |
| API-05 | DELETE `/api/merchant/products/{id}` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | 未探测（写） | 40910 历史引用 |
| API-06 | POST `/api/orders` | CustomerOrderController | CUSTOMER 本人 | OrderHttpMySqlTests、OrderRequestsTests | MERCHANT 调用 **40302**（权限拒绝） | 真实下单/幂等/整单回滚 |
| API-07 | GET `/api/merchant/orders` | MerchantOrderController | MERCHANT 本店 | MerchantOrderHttpMySqlTests | **200**；ADMIN 调用 **40302** | QOrder+userId/本店隔离/40402 |
| API-08 | PATCH `/api/merchant/orders/{id}/status` | MerchantOrderController | MERCHANT 本店 | MerchantOrderHttpMySqlTests | 未探测（写） | 全分支/40906/幂等 |
| API-09 | GET `/api/merchant/stats/sales` | MerchantStatisticsController | MERCHANT 本店（拒绝客户端 merchantId） | StatisticsAndAdminOrdersHttpMySqlTests | **200**；传 merchantId **40302** | 真实日期边界/补零/金额 |
| API-10 | POST `/api/auth/register` | AuthController | 匿名 | AuthHttpMySqlTests | 未探测（写） | 真实注册/固定 CUSTOMER/40901/提权 |
| API-11 | POST `/api/auth/logout` | AuthController | 已登录三角色 | AuthHttpMySqlTests | 匿名 **40102** | 真实退出使全部旧 JWT 失效 |
| API-12 | GET `/api/users/me` | UserController | 已登录三角色 | AuthHttpMySqlTests、JwtAuthenticationFilterTests | **200**（ADMIN/MERCHANT）；匿名 **40102** | 三角色本人资料 |
| API-13 | PATCH `/api/users/me` | UserController | 已登录三角色 | AuthHttpMySqlTests | 未探测（写） | 仅改昵称/敏感字段 40302 |
| API-14 | PATCH `/api/users/me/password` | UserController | 已登录三角色 | AuthHttpMySqlTests | 未探测（写） | 原密码错 40101、旧 JWT 失效 |
| API-15 | GET `/api/products/{id}` | PublicCatalogController | 匿名 | CatalogHttpMySqlTests | **200** `/1`；不存在 **40401** | 下架 40401/停店 40404 |
| API-16 | GET `/api/categories` | PublicCatalogController | 匿名 | CatalogHttpMySqlTests | **200**（4 条） | 仅启用分类 |
| API-17 | GET `/api/merchant/products` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | **200**（records=2,total=8） | 含下架/筛选/分页 |
| API-18 | GET `/api/merchant/products/{id}` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | **200** `/1`；不存在 **40401** | 他店 40401 |
| API-19 | GET `/api/merchant/categories` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | **200**（4 条） | 本店隔离 |
| API-20 | POST `/api/merchant/categories` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | 未探测（写） | 同店重名 40901 |
| API-21 | PUT `/api/merchant/categories/{id}` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | 未探测（写） | 改名/排序 |
| API-22 | DELETE `/api/merchant/categories/{id}` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | 未探测（写） | 40909 有商品 |
| API-23 | GET `/api/orders` | CustomerOrderController | CUSTOMER 本人 | OrderHttpMySqlTests | 匿名 **40102**；MERCHANT/ADMIN **40302** | 本人 QOrder/越权 40402/分页 |
| API-24 | GET `/api/orders/{id}` | CustomerOrderController | CUSTOMER 本人 | OrderHttpMySqlTests | 未探测（需 CUSTOMER） | 本人详情/他人 40402 |
| API-25 | POST `/api/orders/{id}/payment` | CustomerOrderController | CUSTOMER 本人 | OrderHttpMySqlTests；Phase 13 补充分项真实 HTTP（H） | 未探测（需 CUSTOMER/写） | 0→7/fail 40914/超时 40908/停店 40915 |
| API-26 | POST `/api/orders/{id}/cancel` | CustomerOrderController | CUSTOMER 本人 | OrderHttpMySqlTests | 未探测（需 CUSTOMER/写） | 仅待付款/40906/回补 |
| API-27 | GET `/api/merchant/orders/{id}` | MerchantOrderController | MERCHANT 本店 | MerchantOrderHttpMySqlTests | 不存在 **40402** | 快照/事件/他店 40402 |
| API-28 | POST `/api/merchant/orders/{id}/cancel` | MerchantOrderController | MERCHANT 本店 | MerchantOrderHttpMySqlTests | 未探测（写） | 0/7/1/原因/回补一次 |
| API-29 | PATCH `/api/merchant/products/{id}/stock` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests（40911/并发） | 未探测（写） | expectedStock 冲突/负数/并发 |
| API-30 | PATCH `/api/merchant/products/{id}/status` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | ADMIN 调用 **40302**（权限拒绝） | 分类停用 40913、同值幂等 |
| API-31 | PATCH `/api/merchant/categories/{id}/status` | MerchantCatalogController | MERCHANT 本店 | CatalogHttpMySqlTests | 未探测（写） | 有上架商品 40909 |
| API-32 | GET `/api/merchant/stats/hot-products` | MerchantStatisticsController | MERCHANT 本店 | StatisticsAndAdminOrdersHttpMySqlTests | **200**（空 items）；传 merchantId **40302** | 排行/快照/补零 |
| API-33 | GET `/api/merchants` | PublicMerchantController | 匿名 | PublicMerchantHttpMySqlTests | **200**（total=1） | 仅启用店/关键字/分页 |
| API-34 | GET `/api/merchants/{id}` | PublicMerchantController | 匿名 | PublicMerchantHttpMySqlTests | **200** `/1`；不存在 **40404** | 停用店 40404/公开字段 |
| API-35 | GET `/api/admin/merchants` | AdminController | ADMIN | AdminHttpMySqlTests | **200**（total=1）；MERCHANT **40302** | 关键字/状态/停用历史 |
| API-36 | POST `/api/admin/merchants` | AdminController | ADMIN | AdminHttpMySqlTests | 未探测（写） | 同事务创建/真实登录绑定/回滚 |
| API-37 | PUT `/api/admin/merchants/{id}` | AdminController | ADMIN | AdminHttpMySqlTests | 未探测（写） | 改名不改历史快照 |
| API-38 | PATCH `/api/admin/merchants/{id}/status` | AdminController | ADMIN | AdminHttpMySqlTests（幂等/不动账号令牌） | 未探测（写） | 停店历史保留/已支付履约 |
| API-39 | GET `/api/admin/users` | AdminController | ADMIN | AdminHttpMySqlTests | **200**（total=0） | 仅 CUSTOMER/筛选 |
| API-40 | PATCH `/api/admin/users/{id}/status` | AdminController | ADMIN | AdminHttpMySqlTests（customerDisable…旧令牌失效） | 未探测（写） | 真实旧 JWT 失效 |
| API-41 | POST `/api/merchant/orders/{id}/accept` | MerchantOrderController | MERCHANT 本店 | MerchantOrderHttpMySqlTests；Phase 13 补充分项真实（H） | 未探测（写） | 7→1 一次/重复 40906 |
| API-42 | GET `/api/admin/orders` | AdminOrderController | ADMIN 只读 | StatisticsAndAdminOrdersHttpMySqlTests、AdminOrderServiceTests | **200**（total=0）；status=9 **40001**；`merchantId/userId` 筛选 **200**；MERCHANT **40302** | 全量筛选/半开时间/分页/actions=[] |
| API-43 | GET `/api/admin/orders/{id}` | AdminOrderController | ADMIN 只读 | 同上 | 不存在 **40402** | 历史快照/生命周期/无 requestHash |
| API-44 | GET `/api/admin/stats/sales` | AdminStatisticsController | ADMIN | StatisticsAndAdminOrdersHttpMySqlTests | **200**；merchantId=不存在 **40404**；>366 天 **40001** | 停用店历史/边界/补零 |
| API-45 | GET `/api/admin/stats/hot-products` | AdminStatisticsController | ADMIN | 同上 | **200**（空 items） | 全平台/指定店/排行 |

### 4.1 探测覆盖统计

- 45/45 路由与实现存在（本审计逐 Controller 注解核对，无缺号、无多余业务 API）。
- 本审计只读探测直接覆盖 **24 个 API** 的成功或预期错误路径：API-01、02、06、07、09、11、12、15、16、17、18、19、23、27、30、32、33、34、35、39、42、43、44、45。
- 其余 21 个为写接口或需本轮真实 CUSTOMER 会话/夹具，审计未执行（P，归 task-3）：API-03、04、05、08、10、13、14、20、21、22、24、25、26、28、29、31、36、37、38、40、41。
- 本轮真实探测到的错误码体系与文档一致：40001（参数）、40102（未认证）、40302（越权/受保护字段）、40401（商品/资源不存在）、40402（订单不存在或无权）、40404（商家不可用）、40911/40907 等由历史测试覆盖（H）。

### 4.2 契约要点核对（静态）

- 公共响应 `code/msg/data`；ID 为十进制字符串、金额两位小数字符串、时间 `+08:00` ISO-8601 毫秒（README/JacksonConfiguration）。
- 客户端传 `merchantId` 到商家统计接口 → 40302（`StatisticsService` 第 50/56 行）；ADMIN 统计指定不存在商家 → 40404（`existingMerchant`）。
- 平台订单 `allowedActions` 固定空数组（`AdminOrderService` 第 43/55 行 `List.of()`）；不泄露 `requestId/requestHash/replayed`（AdminOrderControllerTests H）。
- 分页：page≥1、size 默认 10/上限 100，超末页空数组；时间筛选成对、start<end、≤366 天；统计按月端点须月初且 ≤12 个月（`OrderRequests`/`StatisticsRequests`）。
- 商家接口不返回下架过滤以外的他店数据；公开接口仅启用店+启用分类+上架商品，停用店 40404。

## 5. 页面 UI 审计（17 原始页 + 新增首页）

历史浏览器证据全部为“真实浏览器 + **Mock Axios**”（Phase 10/11/12），只有 Phase 13 补充分项为真实后端/MySQL 浏览器证据（仅覆盖顾客/商家订单链路）；**本轮 18 页 × 2 浏览器 × 3 尺寸真实验收为 P（task-4）**。

| UI | 路由 | 实现文件（`frontend/src/views/`） | 页面测试（H） | 历史浏览器证据（H） | 本轮 P 待验收 |
| --- | --- | --- | --- | --- | --- |
| UI-01 登录 | `/login` | `auth/LoginView.vue` | `auth/login.test.js` | Phase 10 Mock 122 检查（含键盘/错误提示） | 三角色真实登录跳转、redirect、401/403/423 |
| UI-02 本店商品 | `/shop/:merchantId` | `shop/ShopProductsView.vue` | `shop/catalog.phase10.test.js` | Phase 10 Mock | 分类/搜索/分页/售罄/切店清空 |
| UI-03 我的订单 | `/orders/mine` | `shop/MyOrdersView.vue` | `shop/orders.test.js`、`orders.phase10.test.js`、`ordersRefresh.test.js` | Phase 10 Mock + Phase 13 补充分项真实双浏览器（订单流/轮询，H） | 本人隔离、支付/取消/时间线、自动刷新 |
| UI-04 商家商品管理 | `/merchant/products` | `merchant/ProductsView.vue` | `merchant/merchantCatalog.test.js` | Phase 11 Mock 154 检查（3 尺寸） | 新增/编辑/删除/上下架/库存 expectedStock |
| UI-05 商家订单管理 | `/merchant/orders` | `merchant/OrdersView.vue` | `merchant/merchantOrders.test.js`、`orderMonitor.test.js`、`orderSound.test.js` | Phase 11 Mock + Phase 13 补充真实（接单/履约，H） | 接单/拒单/配送/自提/完成/自动刷新/提示音 |
| UI-06 商家数据统计 | `/merchant/dashboard` | `merchant/DashboardView.vue` | `merchant/merchantStatistics.test.js`、`statisticsCharts.test.js` | Phase 11 Mock | 日/月/补零/前十/ECharts |
| UI-07 个人中心 | `/profile` | `profile/ProfileView.vue` | `auth/accountPages.test.js` | Phase 10 Mock | 三角色资料/改密重登/商家绑定只读 |
| UI-08 注册 | `/register` | `auth/RegisterView.vue` | `auth/accountPages.test.js` | Phase 10 Mock | 真实注册成功跳登录/重复提示 |
| UI-09 订单确认 | `/checkout` | `shop/CheckoutView.vue` | `shop/orders.test.js`、`orders.phase10.test.js` | Phase 10 Mock | 跨店阻断/requestId/后端金额/支付取消 |
| UI-10 商品详情 | `/shop/products/:id` | `shop/ProductDetailView.vue` | `shop/catalog.phase10.test.js` | Phase 10 Mock | 售罄/不可见/停店友好返回 |
| UI-11 商家分类管理 | `/merchant/categories` | `merchant/CategoriesView.vue` | `merchant/merchantCatalog.test.js` | Phase 11 Mock | 新增/改名排序/启停/删除约束 |
| UI-12 商家列表 | `/merchants` | `shop/MerchantsView.vue` | `shop/catalog.phase10.test.js`、`shop/shop.test.js` | Phase 10 Mock | 仅启用店/搜索/分页 |
| UI-13 店铺详情 | `/merchants/:id` | `shop/MerchantDetailView.vue` | 同上 | Phase 10 Mock | 店名电话地址/进入商品页/停用提示 |
| UI-14 平台商家管理 | `/admin/merchants` | `admin/MerchantsView.vue` | `admin/management.test.js`、`phase12Accounts.test.js`、`merchantFilter.test.js` | Phase 12 Mock 129 检查（3 尺寸） | 创建商家/编辑/启停/账号字段安全 |
| UI-15 平台用户管理 | `/admin/users` | `admin/UsersView.vue` | `admin/management.test.js` | Phase 12 Mock | 仅 CUSTOMER/启停确认/敏感字段 |
| UI-16 平台订单查看 | `/admin/orders` | `admin/AdminOrdersView.vue` | `admin/adminOrders.test.js` | Phase 12 Mock | 只读/筛选/快照/无经营按钮/actions=[] |
| UI-17 平台数据统计 | `/admin/dashboard` | `admin/AdminDashboardView.vue` | `admin/adminStatistics.test.js` | Phase 12 Mock | 全平台/按店/停用店历史/补零/排行 |
| 首页(新增) | `/` | `shop/HomeView.vue`（收尾时 46,198 B/20:43:38） | `shop/HomeView.test.js`（收尾时已落盘；全量 681 项通过 R） | **无真实浏览器证据** | PARTIAL：需匿名/四身份导航、真实店铺数据、三尺寸真实浏览器截图（task-4）；root 不再空白 |

补充：
- 三角色布局/导航/退出：`layouts/{AdminLayout,MerchantLayout,CustomerLayout,RoleLayout}.vue`；顾客四路由以 embedded 方式接入（H：Phase 9，182 项双浏览器）。
- 12 个公共 UI 组件 + 8 个业务基础组件齐备（`components/ui` 12 个、`components/business` 8 个；H：Phase 9）。
- 首页属本轮新增非编号页面，进入 18 页浏览器验收，但**不改变原“17 页全覆盖”验收口径**。

## 6. TC-01～46 逐项证据状态与本轮执行方式

> 铁律：本节所有“本轮状态”一律为 **未执行/进行中**，除另有明确 R 标注。历史证据（H）不等于本轮通过；**禁止把本节或历史报告的数字写成 TC PASS**。执行分工：**A=task-3 真实 HTTP 验收（acceptance）**、**B=task-4 真实浏览器（browser）**、**C=task-5 性能（perf）**。

| TC | 原文规则/接口 | 历史证据（H）及状态 | 本轮执行方式 | 审计时本轮状态 |
| --- | --- | --- | --- | --- |
| TC-01 | USER-01/API-10 注册成功 | H：AuthHttpMySqlTests；Phase 3/10 | A 真实注册+DB 核对散列 | 未执行（P） |
| TC-02 | USER-01 提权字段注册 | H：AuthHttpMySqlTests 40302 | A | 未执行（P） |
| TC-03 | USER-02 错误/5 次锁定/期满 | H：AuthHttpMySqlTests | A（注意真实锁定时长 10 分钟，可用专用账号） | 未执行（P） |
| TC-04 | 禁用账号/已有 JWT/篡改过期 JWT | H：AuthHttpMySqlTests、JwtAuthenticationFilterTests | A | 未执行（P） |
| TC-05 | 两次登录、退出后旧 JWT 失效 | H：AuthHttpMySqlTests | A | 未执行（P） |
| TC-06 | 改昵称/敏感字段/原密码/改密 | H：AuthHttpMySqlTests | A | 未执行（P） |
| TC-07 | 公开浏览/下架 40401/停店 40404/售罄 | H：CatalogHttpMySqlTests；Phase 10 Mock | A | 未执行（P） |
| TC-08 | 同名规格独立/他店分类 40403/默认下架 | H：CatalogHttpMySqlTests | A | 未执行（P） |
| TC-09 | 删除空分类/无引用商品；40909/40910 | H：CatalogHttpMySqlTests | A | 未执行（P） |
| TC-10 | 分类维护/同店重名/停用与上架 | H：CatalogHttpMySqlTests | A | 未执行（P） |
| TC-11 | 库存增减/同旧 expectedStock 40911/负数 | H：CatalogHttpMySqlTests（40911/并发）；MerchantOrderHttpMySqlTests | A | 未执行（P） |
| TC-12 | 配送两商品下单/篡改金额 | H：OrderHttpMySqlTests、OrderRequestsTests | A | 未执行（P） |
| TC-13 | 重复行合并/数量边界/联系地址校验 | H：OrderHttpMySqlTests、OrderRequestsTests | A | 未执行（P） |
| TC-14 | 末件库存不足整单回滚/下架删除 | H：OrderHttpMySqlTests | A | 未执行（P） |
| TC-15 | **并发抢最后一件库存** | **H：历史未执行**（PROJECT_STATUS 明确“TC-15 仍未补做”） | A（Promise.all 两单仅一成功、终库存 0） | 未执行（P，重点） |
| TC-16 | 同 requestId 并发/超时重试/换内容 40907 | H：OrderHttpMySqlTests（replay/40907） | A | 未执行（P） |
| TC-17 | 扣库后/第二条明细前注入 DB 失败整单回滚 | H：部分（Phase 6 报告事务说明；当前测试类无显式故障注入） | A 注入故障 | 未执行（P，历史部分） |
| TC-18 | 本人/本店/平台只读、40402、actions=[] | H：OrderHttpMySqlTests、MerchantOrderHttpMySqlTests、StatisticsAndAdminOrdersHttpMySqlTests；R：审计探测 24 API 权限骨架 | A+B | 未执行（P） |
| TC-19 | 支付成功 0→7、payTime 一次、重复 40904 | H：OrderHttpMySqlTests；Phase 13 补充真实 HTTP（H） | A | 未执行（P） |
| TC-20 | result=fail 40914；他人 40402/匿名 40102 | H：OrderHttpMySqlTests | A | 未执行（P） |
| TC-21 | 到期/超时支付 40908；扫描取消一次 | H：OrderHttpMySqlTests；Phase 13 补充分项真实 40908（H） | A（SQL 置 expire_time；≤65s 观察扫描） | 未执行（P，重点） |
| TC-22 | 截止点并发支付与超时取消 | H：部分（取消竞争有覆盖，支付/超时直接竞争未见） | A 并发 | 未执行（P，历史部分） |
| TC-23 | 用户取消待付款/商家拒单与取消 0/7/1/40906 | H：OrderHttpMySqlTests、MerchantOrderHttpMySqlTests | A | 未执行（P） |
| TC-24 | 并发重复取消/回补故障回滚 | H：MerchantOrderHttpMySqlTests（并发/回滚） | A | 未执行（P） |
| TC-25 | 配送 0→7→1→5→2→3、统计可见 | H：MerchantOrderHttpMySqlTests；Phase 13 补充真实全链路（H） | A+B | 未执行（P） |
| TC-26 | 自提 0→7→1→5→6→3、错误分支 40906 | H：同上 | A+B | 未执行（P） |
| TC-27 | 非法跳转/重复推进/终态不变 | H：MerchantOrderHttpMySqlTests | A | 未执行（P） |
| TC-28 | 开始制作与商家取消并发仅一方提交 | H：MerchantOrderHttpMySqlTests（并发） | A | 未执行（P） |
| TC-29 | 历史快照（店名/商品/规格/价格/昵称） | H：部分（AdminHttpMySqlTests 历史订单快照；改名/昵称场景部分）；Phase 8 最终验收记录 | A | 未执行（P，历史部分） |
| TC-30 | 完成时间口径、半开区间、多明细不重复计数 | H：StatisticsAndAdminOrdersHttpMySqlTests | A（SQL 构造跨日/跨月 complete_time） | 未执行（P） |
| TC-31 | 空数据/缺日补零/空排行 | H：StatisticsAndAdminOrdersHttpMySqlTests | A | 未执行（P） |
| TC-32 | >10 种/并列/独立规格/下架改名快照 | H：StatisticsAndAdminOrdersHttpMySqlTests | A | 未执行（P） |
| TC-33 | 参数错误 40001/字段提示/不泄露 SQL | H：各 RequestsTests、ParameterContractTests；R：审计探测 40001 样例 | A | 未执行（P） |
| TC-34 | **1 万订单、≥2 店、常规分页/筛选 ≤2 秒（原始计时）** | **H：历史未执行**（Phase 9.1/10 报告均列为未执行） | C（独立 8082 + perf 库，≥3 轮原始毫秒） | 未执行（P，重点） |
| TC-35 | 越权直调 40302/本店强制/字面搜索/不执行脚本 | H：AdminHttpMySqlTests、MerchantOrderHttpMySqlTests、Statistics…；R：审计探测角色拒绝 | A+B | 未执行（P，部分 R） |
| TC-36 | **17 页（+首页）双浏览器双分辨率表单/确认/加载/错误/空态** | H：Phase 10/11/12 均**仅 Mock**（122/154/129 检查）；Phase 13 补充真实浏览器仅订单流 | B（18 页×2×3 尺寸真实） | 未执行（P，重点） |
| TC-37 | **README 重建 + 45 接口 Knife4j 核对** | **H：历史未执行；Knife4j 未集成（MISSING）** | A/C 可做重建与 Markdown 45 接口核对；Knife4j 部分 **BLOCKED** 待负责人决策 | 未执行（P；Knife4j 缺口的 BLOCKED 风险） |
| TC-38 | 金额精度/超 DECIMAL 上限 40001 | H：CatalogHttpMySqlTests、OrderRequestsTests | A | 未执行（P） |
| TC-39 | 平台建商家/重复账号/创建故障回滚/编辑停用 | H：AdminHttpMySqlTests | A | 未执行（P，重点） |
| TC-40 | 平台启停 CUSTOMER、旧 JWT、禁止改角色/商家 | H：AdminHttpMySqlTests.customerDisableAndEnable… | A | 未执行（P，重点） |
| TC-41 | 双商家 A/B、选 A 浏览、停用 B 不公开/详情 40404 | H：CatalogHttpMySqlTests、PublicMerchant…；Phase 13 补充仅 1 真实商家 | A+B（需真实创建第二商家） | 未执行（P，重点） |
| TC-42 | A/B 店隔离、伪造 merchantId 拒绝、统计只含本店 | H：各隔离测试；R：审计探测 40302/40402 部分 | A+B | 未执行（P，重点） |
| TC-43 | 混店 40001/同号换店 40907/无扣库 | H：OrderHttpMySqlTests | A | 未执行（P） |
| TC-44 | 接单一次/重复 40906/拒单回补/接单取消并发 | H：MerchantOrderHttpMySqlTests；Phase 13 补充真实接单（H） | A+B | 未执行（P） |
| TC-45 | 停店新单 40915/未付款先取消回补/已支付继续履约 | H：OrderHttpMySqlTests.disabledMerchant…、MerchantOrderHttpMySqlTests | A | 未执行（P，重点） |
| TC-46 | 平台按店查订单统计、停用店历史、经营写 40302、actions=[] | H：StatisticsAndAdminOrdersHttpMySqlTests、AdminOrderServiceTests；Phase 12 Mock；R：审计探测平台只读 | A+B | 未执行（P） |

### 6.1 汇总

| 历史证据状态 | 数量 | 编号 |
| --- | --- | --- |
| 历史自动化证据较完整（H） | 39 | TC-01～14、16、18～21、23～28、30～33、35、38～46 |
| 历史部分覆盖（H-partial） | 3 | TC-17、TC-22、TC-29 |
| 历史未执行（H-missing） | 3 | TC-15、TC-34、TC-37 |
| 历史仅 Mock（H-mock） | 1 | TC-36 |
| **本轮已执行并通过** | **0** | —（审计时全部为 P，禁止写 PASS） |

### 6.2 本轮执行边界

- task-3 覆盖 TC-01～46 的 API/HTTP 侧断言（task-4 负责页面侧、task-5 负责 TC-34 性能）。
- TC-36 的“18 页全覆盖”以 task-4 真实浏览器截图/控制台/网络证据为准；历史 Mock 截图不得复用为本轮 TC-36 通过证据。
- TC-37 的 Knife4j 一半当前无实现（KN-01），任何“全部通过”结论都必须显式排除或先决策引入。
- TC-34 的通过必须附 ≥3 轮原始毫秒值（最小/中位/最大）与数据量/配置/并发负载说明；历史无任何 1 万订单实测数据。

## 7. 六张核心表、三角色权限、状态机、库存与边界

### 7.1 六张核心表（R：3319 活库实测）

| 表 | 列数 | 关键约束/索引（活库） |
| --- | --- | --- |
| sys_user | 12 | PK id；UK username/phone；CHECK role∈(ADMIN,MERCHANT,CUSTOMER)、status∈(0,1)、token_version≥0、login_fail_count 0～5、文本长度、手机号正则 |
| cake_merchant | 9 | PK id；UK user_id（一店一号）；FK user_id→sys_user；CHECK status、name/address 长度、phone 正则 |
| cake_category | 7 | PK id；UK (merchant_id,name) 同店唯一；UK (id,merchant_id)；FK merchant_id→cake_merchant；CHECK status/sort/name |
| cake_product | 12 | PK id；UK (id,merchant_id)；FK merchant_id→cake_merchant、FK (category_id,merchant_id)→cake_category；CHECK price>0、stock 0～INT_MAX、status、文本长度 |
| cake_order | 25 | PK id；UK order_no、UK (user_id,request_id) 幂等；FK user_id/merchant_id；CHECK status 0～7、type 1/2、地址与方式一致、expire=create+30min、事件时间一致性（状态-事件组合与先后）、金额>0、文本/手机号 |
| cake_order_item | 9 | PK id；UK (order_id,product_id) 同商品合并；FK order_id/product_id；CHECK price>0、quantity 1～99、subtotal=price*quantity、快照文本长度 |

- 活库 `SHOW TABLES` 仅返回六张业务表，无额外核心/报表/库存流水表，符合 AGENTS 第 5 条。
- 总计 74 列、29 条 CHECK、8 个外键约束（含 cake_product 的复合 FK）、唯一键 9 个（不含主键）；普通索引 14 个（订单表 9 个），另有 cake_product 复合 FK 自动索引 1 个，活库非唯一索引合计 15 个。
- 建表/索引/约束脚本：`database/schema/01_create_tables.sql`、`database/indexes/02_create_indexes.sql`、`database/constraints/03_data_constraints.sql`；历史 MySqlDatabaseTests 对 74 列/29 CHECK/索引有断言（H）。

### 7.2 三种角色权限规则（静态实现 + R 部分探测）

| 规则 | 实现证据 | 本轮 R 探测 |
| --- | --- | --- |
| ADMIN 只读订单，不代商家接单/维护商品 | `AuthenticationConfiguration` 路径规则；`AdminOrderService` 只读事务 + 空 actions；ADMIN 页面无经营写请求（AdminOrdersView 只读） | ADMIN 调 `/api/merchant/orders`、`/api/orders`、PATCH `/api/merchant/products/{id}/status` 均 **40302** |
| MERCHANT 仅本店 | 路径 MERCHANT 角色 + Service 内 `merchantIdOfUser`/绑定校验 + SQL 强制 `merchant_id` | MERCHANT 调 `/api/admin/**`、`/api/orders` 均 **40302**；本店列表 200 |
| CUSTOMER 仅本人 | `/api/orders/**` CUSTOMER + SQL 强制 `user_id`，他人 40402 | 匿名 `/api/orders` **40102**；ADMIN/MERCHANT **40302**；本人路径待 task-3 真实 CUSTOMER |
| 公开注册固定 CUSTOMER，商家由平台创建 | `AuthRequests.REGISTER_PROTECTED` + `AuthenticationService.register` 固定角色；无公开商家注册 API | —（P） |
| 每次请求独立校验 DB 当前角色/启停/token_version/绑定 | `JwtAuthenticationFilter` + `AuthenticationService.requireActiveVersion`；退出/改密/顾客启停递增令牌版本 | R：退出令牌/旧 JWT 场景未执行（P） |
| 前端守卫不能替代后端 | 路由守卫每次 `GET /api/users/me` 复核；后端 Security 独立 | R：路由/静态核对 |

### 7.3 状态机与事件约束

- 状态字典（`vo/OrderStatus.java`，与需求 3.3.1 一致）：0 待付款→7 待接单→1 待制作→5 制作中→（配送）2 配送中→3 已完成；（自提）6 待自提→3 已完成；4 已取消。
- 合法流转：0→7（支付，仅一次 pay_time）；7→1（接单，accept_time）；1→5（开始制作，start_time）；5→2（配送，delivery_time，仅 type=1）；5→6（备妥自提，ready_time，仅 type=2）；2/6→3（complete_time，且与方式匹配）；0/7/1→4（取消，cancel_time+cancel_reason 1～200；用户仅 0，商家 0/7/1）。
- DB `ck_order_state_events`/`ck_order_event_times` 强制每个状态的事件时间组合与先后（R 实测约束存在）；未接单不能制作、不可跳级/回退/改终态由 Service + 条件 UPDATE + CHECK 三重保证（H：MerchantOrderHttpMySqlTests）。
- `allowedActions` 由后端按角色/状态/截止时间计算（`OrderService` 第 249 行；平台固定 []），前端仅渲染 allowedActions。

### 7.4 库存规则与 DEC-01

- 下单：按「商家→分类→商品」升序加锁，`stock=stock-数量` 条件更新防超卖；不足 40903；整单事务。
- 调整库存：`delta + expectedStock` 条件更新；旧值 40911；负数/越界 40001；同值幂等（H：CatalogHttpMySqlTests）。
- 取消/拒单/超时：同一事务内逐行回补，只生效一次；回补保持原明细行；已发生 payTime/acceptTime 保留。
- DEC-01（负责人已批准方案 A）：任一商品回补超过 INT 上限则本次取消失败、订单与全部库存整单回滚；`ck_product_stock 0～2147483647`；不截断、不丢弃、不新增库存流水（H+已接受边界）。
- 长期库存容量不足为**已接受非阻断业务边界**，长期处置未解决；生产仍可能因超 INT 上限导致取消失败（已知边界，需在最终报告声明）。

### 7.5 订单超时规则

- 付款截止 = 数据库 `create_time + 30 分钟`（`ck_order_expire` 强约束，R）；支付入口以 DB 时钟判定，到期先取消回补再返回 40908（超时优先于停店，REQ-Q04 已确认）。
- 后台 `OrderTimeoutTask`：fixedDelay 默认 60000ms、initialDelay 60000ms、单批 500、单笔独立事务、按 expire_time,id 排序、失败下轮重试；不承诺每笔 60 秒内必取消（H：代码+测试）。
- 本轮真实验证方式：SQL 把 expire_time 改到过去→支付 40908；或等待 ≤65s 观察 status=4/UNPAID_TIMEOUT（P：task-3）。

### 7.6 已知边界与实现选择（最终报告不得省略）

| 编号 | 边界 | 依据/影响 |
| --- | --- | --- |
| B-01 | 列表为 offset 分页，无跨请求一致性快照/事件游标 | 分页非原子；并发写入下可能重复/漏行；3 秒轮询仅“读取最新”，非强实时 |
| B-02 | 3 秒轮询（顾客 UI-03 / 商家 UI-05）非 WebSocket/SSE | 两轮之间瞬时状态可能未被观察；订单量大时轮询成本随页数增长 |
| B-03 | 库存为有符号 INT（上限 2147483647） | 长期容量不足为已接受边界（DEC-01），非本次阻断 |
| B-04 | 生产构建保留 >500 kB chunk 提示 | 历史各阶段一致；未做分包/性能优化 |
| B-05 | 页面隐藏/恢复、断网为浏览器 DOM/CDP 模拟 | Phase 13 补充说明；不是操作系统级切窗人工验收 |
| B-06 | Pinia 令牌仅内存保存 | 刷新页面需重新登录（README 明确）；不影响后端 JWT 安全 |
| B-07 | 统计无“商家数/顾客数”指标；平台订单顾客检索仅支持 userId | 原文未要求这些指标/方式，属实现范围说明 |
| B-08 | 开发配置每次重启随机生成 JWT 密钥 | 旧令牌随重启失效；生产需外部注入固定密钥（README） |
| B-09 | 商家账号无平台启停 API | 需求歧义 KN-04；原文仅定义账号禁用后行为 |

### 7.7 需求歧义/待确认（沿用历史，本轮不擅自决定）

1. 商家账号禁用的维护来源（TODO 未决；KN-04）。
2. 历史测试数字与历史报告结论：只能作为 H 证据，不重跑/不回写。
3. 需求编号 NFR 正式编号未在原文定义（历史记录）；本报告仅作说明性引用。
4. REQ-Q08 已确认（排行店名取当前 cake_merchant.name）；REQ-Q04 已确认（超时优先）；DEC-01 已确认（方案 A）。

## 8. Phase 10/11/12 遗留真实验收缺口

> 三阶段当时均为 **PARTIAL**：前端实现与 Mock 验证完成，但真实后端/数据库联调、真实浏览器与关键事务未执行。本轮综合收尾由 task-3/4/5 补齐，下表为必须闭合的清单。

### 8.1 Phase 10（用户端 9 页 + 认证）遗留

| 编号 | 缺口 | 历史记录 | 本轮补测（P） |
| --- | --- | --- | --- |
| GAP-10-01 | 真实匿名商家浏览、顾客注册/登录、进店、商品规格 | Phase 10 报告 §7：12 步真实流程未执行（隔离连接 1045） | A+B |
| GAP-10-02 | 真实配送/自提下单、模拟支付成功/失败 | 同上 | A+B |
| GAP-10-03 | 本人订单/合法取消/跨店阻断/非本人拒绝 | 同上 | A+B |
| GAP-10-04 | 两店真实数据 + 真实后端浏览器（非 Mock） | 同上 | A+B |
| GAP-10-05 | 后端 phone DTO 校验偏差（非法 phone 可能 50001 而非 40001） | Phase 10 §10 项 2 静态发现；本轮复核代码仍在（`OrderRequests.java:53`） | 需负责人决策：修复 DTO（须重打 JAR 并重跑证据）或接受为已知偏差并在最终报告声明 |
| GAP-10-06 | 真实 401/403/404/500 反馈与字段错误回填 | Phase 10 Mock 覆盖 | B |
| GAP-10-07 | 大 chunk 构建提示保留 | Phase 10 §10 项 3 | 记录为已知边界（B-04） |

### 8.2 Phase 11（商家端 4 页 + 自动刷新）遗留

| 编号 | 缺口 | 历史记录 | 本轮补测（P） |
| --- | --- | --- | --- |
| GAP-11-01 | 真实数据库业务接口联调：商品/分类/库存 expectedStock/上下架 | Phase 11 §11 全未执行 | A |
| GAP-11-02 | 真实配送/自提/拒单/取消完整履约 | 同上 | A+B |
| GAP-11-03 | 真实双商家与三角色直调（隔离/越权） | 同上 | A |
| GAP-11-04 | 真实并发（库存冲突/接单取消竞争）与回补核对 | 同上 | A |
| GAP-11-05 | 浏览器证据均为 Mock；UI-04/05/06/11 真实后端页面未验收 | Phase 11 §9/§11 | B |

### 8.3 Phase 12（平台端 4 页）遗留

| 编号 | 缺口 | 历史记录 | 本轮补测（P） |
| --- | --- | --- | --- |
| GAP-12-01 | 真实 API-36 同事务创建商家账号+店铺、真实登录绑定（role/MERCHANT 绑定） | Phase 12 §13 未执行 | A+B |
| GAP-12-02 | 重复账号、创建中故障、事务回滚的真实验证 | 同上 | A |
| GAP-12-03 | CUSTOMER 真实启停 + 旧 JWT 失效/恢复需重登 | 同上（历史自动化 H 有，真实环境未验） | A |
| GAP-12-04 | 停用店铺历史保留、平台订单/统计按店口径真实核对 | 同上 | A+B |
| GAP-12-05 | ADMIN/MERCHANT/CUSTOMER 真实直调平台/商家接口预期 40302 | 同上 | A（R 已有部分骨架） |
| GAP-12-06 | 真实统计（完成时间/补零/排行/停用店历史）与页面真实浏览器 | 同上 | A+B |
| GAP-12-07 | UI-14 商家“账号状态”显示暂无数据；无商家账号状态/编辑 API | Phase 12 §14 未解决 | 记录为范围说明（不扩 API）；KN-04 |
| GAP-12-08 | 平台订单顾客检索仅支持 userId | Phase 12 §14 | 记录为已知边界（B-07） |

### 8.4 负责人点名核查项对照（审计时状态）

| 核查项 | 实现/历史证据 | 本轮状态 |
| --- | --- | --- |
| 真实登录/注册 | H：AuthHttpMySqlTests；R：ADMIN/MERCHANT 登录 200 | 注册待 A；三角色登录 A+B |
| 跨店阻断 | H：OrderHttpMySqlTests、MerchantOrderHttpMySqlTests 40402/40302 | A+B 待执行 |
| 幂等（requestId 重放/40907） | H：OrderHttpMySqlTests | A 待执行 |
| 金额（后端计价/精度） | H：OrderHttpMySqlTests、RequestsTests | A 待执行 |
| 支付成功/失败 | H：OrderHttpMySqlTests；Phase 13 补充真实（H） | A 待执行 |
| 超时（40908/60s 扫描） | H：OrderHttpMySqlTests、MerchantOrderHttpMySqlTests | A 待执行 |
| 订单详情时间线 | H：MerchantOrderHttpMySqlTests；Phase 13 补充真实浏览器（H） | B 待执行（全 18 页） |
| 实时刷新（3s） | H：Phase 13 补充真实双浏览器 120 检查 | B 待执行（历史证据不回写） |
| 商家双店隔离 | H：历史隔离测试；真实环境当前仅 1 店 | A+B 需先创建第二商家 |
| 库存 expectedStock/40911 | H：CatalogHttpMySqlTests、MerchantOrderHttpMySqlTests | A 待执行 |
| 分类关联（FK/同店唯一/停用） | H：CatalogHttpMySqlTests + R 活库 FK/UK | A 待执行 |
| 平台创建商家绑定（同事务） | H：AdminHttpMySqlTests；真实环境未验 | A 待执行 |
| CUSTOMER 旧 JWT 失效 | H：AdminHttpMySqlTests（customerDisableAndEnable…） | A 待执行 |
| 平台只读 allowedActions=[] | H：AdminOrderServiceTests/AdminOrderControllerTests + 代码 List.of() | A 待执行（需先有订单数据） |
| 历史快照（店名/商品/规格/价格） | H：AdminHttpMySqlTests、StatisticsAndAdminOrdersHttpMySqlTests | A 待执行 |
| 统计日期边界/排行 | H：StatisticsAndAdminOrdersHttpMySqlTests（北京零点、366 天、月端点、补零、排行快照） | A 待执行（SQL 构造边界数据） |

## 9. Phase 13 必须补测清单（P13-01～P13-24）

> 通过判据均要求**本轮**真实环境证据（真实 JAR 8080 + 隔离 MySQL 3319；浏览器为真实 Chrome/Edge + 真实 Vite + 真实后端，无 Mock）。历史 H 证据不计入通过。

| 编号 | 必须补测项 | 对应 TC/需求 | 执行方式 | 通过判据 |
| --- | --- | --- | --- | --- |
| P13-01 | 三角色真实登录/登出/锁定/改密与旧 JWT 失效 | TC-01～06、USER-01～04 | A（可辅 B） | 真实状态码/DB token_version/旧令牌 40102；证据 JSON |
| P13-02 | 真实注册固定 CUSTOMER、提权 40302、同号 40901 | TC-01、02、USER-01 | A | 真实响应 + DB 角色/散列核对 |
| P13-03 | 公开商家/分类/商品浏览与停用店/下架/售罄 40401/40404 | TC-07、TC-41 | A+B | 真实 200/404 与页面展示 |
| P13-04 | 商家商品/分类 CRUD 与历史引用 40909/40910/40901 | TC-08～10、PROD-02/04 | A | 真实写入+DB 核对+清理记录 |
| P13-05 | 库存 delta+expectedStock（40911/负数/并发） | TC-11、PROD-03 | A | 两窗口/并发真实结果 |
| P13-06 | 下单全链路：金额、快照、幂等 40907、跨店 40001、混店、整单回滚 | TC-12～17、TC-43、ORDER-01 | A | 真实 HTTP + 六表前后行数/库存/明细快照 |
| P13-07 | **TC-15 并发抢最后一件库存**（历史从未执行） | TC-15 | A | 仅一单成功/另一单 40903/终库存 0/无超卖 |
| P13-08 | 支付成功/失败/重复/超时 40908/停店 40915 | TC-19～22、ORDER-05/06 | A | 真实状态/时间/库存/错误码 |
| P13-09 | 30 分钟超时扫描真实行为（≤65s） | TC-21、ORDER-06 | A | 观察 status=4/UNPAID_TIMEOUT 且回补一次 |
| P13-10 | 顾客取消/商家拒单/取消 0/7/1、回补一次、并发 | TC-23/24/27/28、ORDER-04/07 | A | 真实状态/时间/库存 |
| P13-11 | 配送/自提全链路 7→1→5→2/6→3 与非法跳转 | TC-25/26、ORDER-03 | A+B | 真实各阶段状态/时间/统计可见 |
| P13-12 | 商家双店隔离与三角色越权直调 | TC-35/42、TC-46 | A+B | 真实第二商家；40402/40302；B 数据不变 |
| P13-13 | 历史快照（改店名/商品名/规格/价格/昵称后查历史） | TC-29 | A | 订单详情/排行快照保持，归属不变 |
| P13-14 | 平台创建商家同事务/登录绑定/重复/回滚 | TC-39、MERCH-01 | A | 真实创建+登录+失败回滚证据 |
| P13-15 | 平台用户启停 + CUSTOMER 旧 JWT + 禁止管理 ADMIN/MERCHANT | TC-40、USER-05 | A | 旧令牌 40102/DISABLED；非 CUSTOMER 40302 |
| P13-16 | 统计日期边界/补零/一单多次明细计数/排行/停用店历史 | TC-30～32、TC-46、STAT-01/02 | A（SQL 构造 complete_time） | 金额/计数/并列排序/快照与 SQL 预期一致 |
| P13-17 | 平台订单只读：筛选/分页/详情快照/actions=[]/无写接口 | TC-18、TC-46、ORDER-02 | A+B | 真实响应与页面无经营按钮 |
| P13-18 | 参数/错误契约全量（40001/fieldErrors/受保护字段/SQL 不泄露） | TC-33、TC-37 参数部分 | A | 真实响应样例 |
| P13-19 | **1 万订单性能（≥2 店）每项常规查询 ≤2 秒 + 原始计时** | TC-34、NFR-01 | C | 数据已导入（10,000 单/25,000 明细，R 见 manifest）；≥3 轮原始毫秒；数据量/配置/负载记录 |
| P13-20 | **18 页 × Chrome/Edge × 3 尺寸真实浏览器验收** | TC-36、NFR-04/05；UI-01～17+首页 | B | 每页每尺寸 PASS 矩阵 + 截图 + 控制台/网络日志 |
| P13-21 | README 重建/启动/45 接口一致性 | TC-37、NFR-06/07 | A/C+Lead | 六表重建、45 路由核对、过程记录 |
| P13-22 | Knife4j 在线接口文档核对 | TC-37、NFR-06/07 | **未能执行（KN-01）** | 需负责人先决策引入 OpenAPI/Knife4j；否则最终报告必须明示缺口 |
| P13-23 | 新增首页（`/`）功能与权限导航、三尺寸浏览器 | 本轮新增（KN-02） | B | HomeView 测试已通过（R）；匿名/四身份导航 + 三尺寸真实浏览器截图仍待 B |
| P13-24 | 测试数据精确清理与六表基线复核、服务/凭据收尾 | 全局 | Lead+A+B+C | 六表回到本轮基线（2/1/4/8/0/0 或记录精确差异）；无明文凭据入库 |

## 10. 阻塞、风险与负责人决策点

| 编号 | 类型 | 内容 | 影响 | 建议（不代替决定） |
| --- | --- | --- | --- | --- |
| RISK-01 | 阻塞/需求缺口 | **Knife4j/OpenAPI 未实现**（pom 无依赖、无注解、pom 受保护） | TC-37 无法按原文通过；NFR/交付物缺“45 项 Knife4j 接口说明” | 负责人二选一：①授权本轮/后续引入 springdoc+Knife4j 并重跑后端回归；②明确接受为已知交付缺口并在最终报告“未达成项”单列 |
| RISK-02 | 进度风险 | 首页测试与构建已在收尾时完成（R：681 项/构建成功），但**首页真实浏览器三尺寸证据仍未生成** | 18 页验收与“根路径不空白”目标可能缺浏览器证据 | 关闭前必须补 task-4 首页截图/控制台证据；或明确首页不纳入最终验收（但负责人本轮要求首页） |
| RISK-03 | 进度/证据风险 | 收尾时 perf 数据（10,000 单/25,000 明细）已导入、首页测试/构建已落盘，但 **TC 断言证据（acceptance）、18 页浏览器证据（browser）、性能原始计时均未落盘** | 若失败或超时，TC-01～46/18 页/万单性能无本轮证据 | Lead 持续跟踪；每阶段证据先落盘再汇报；失败项单列不粉饰 |
| RISK-04 | 质量风险 | **TC-15 并发抢最后一件库存历史从未执行** | 核心防超卖场景缺历史+本轮双重证据（若本轮再漏） | A 必须专项断言（Promise.all 两单） |
| RISK-05 | 环境风险 | 多个成员共用 8080/3319 同一功能库并行造数 | 数据交叉/清理误删/快照统计互相污染 | 夹具只用本轮唯一标记+精确 ID；清理只删登记 ID；perf 用独立 8082/perf 库（task-5 已隔离） |
| RISK-06 | 决策风险 | ORDER-01 phone DTO 偏差若本轮修复：须重打 JAR、重启 8080、重跑所有已做证据 | 修复成本高且可能打断进行中的验收 | 建议负责人明确：接受为已知偏差（最终报告声明）或批准“修复+全量重跑”二选一 |
| RISK-07 | 证据混淆风险 | 历史 622/662/120/69/122/154/129 等数字均为历史或回归基线 | 若被写成“本轮 TC 通过”即失实 | 最终报告必须沿用本报告 §0.1 证据分级；本轮 PASS 仅来自本轮真实证据 |
| RISK-08 | 数据覆盖风险 | 审计时真实库仅 1 商家/0 订单/0 CUSTOMER | TC-15/34/39/40/41/42/46 与首页店铺展示依赖造数 | A/B 需先真实创建第二商家、CUSTOMER、订单；完成后按 ID 清理 |
| RISK-09 | 验收标准风险 | 不同阶段报告浏览器检查项数量不同（122/154/129/120），且均非本轮 | 最终报告若引用需注明来源与 Mock/真实属性 | 最终报告统一引用“本轮 task-4 证据”而非历史数字 |
| RISK-10 | 兼容/范围风险 | 390×844、1366×768、1920×1080 三尺寸；桌面模拟不等同物理手机 | TC-36 通过口径需写明 | 沿用历史口径：真实浏览器视口模拟，不冒充真机/无障碍全量 |
| RISK-11 | 时间风险 | 当前已近 21:00，剩余大量真实流程+三尺寸双浏览器+万单性能 | 可能压缩覆盖或证据不完整 | 按优先级：TC 全量 → 18 页 → 性能；任何未完成项单列 BLOCKED |
| RISK-12 | 文档一致性 | 本报告与最终 PHASE_13 报告可能并存 | 两份结论需一致（编号/状态/未达成项） | 最终报告引用本报告 §3～§9；本报告不替代最终验收报告 |

**需负责人明确决策的点**：RISK-01（Knife4j）、RISK-06（phone DTO 修/不修）、RISK-08 造数边界（第二商家/顾客手机号段与清理授权）。

## 11. 一致性自检

| 检查项 | 方法 | 结果 |
| --- | --- | --- |
| 20 项功能编号完整性 | 逐行计数 USER-01～05（5）、PROD-01～04（4）、ORDER-01～07（7）、STAT-01～02（2）、MERCH-01～02（2） | 20/20，无缺号、无重复 |
| 45 项 API 完整性 | 按 API-01～45 逐行核对，与 Controller 注解实查交叉 | 45/45，无缺号；实现存在 45/45 |
| 17 页 + 首页 | UI-01～17 逐行 + 首页单列 | 17/17 + 1，无缺号 |
| TC-01～46 | 逐行核对 | 46/46，无缺号 |
| 每项状态有证据对应 | 每行均含“状态 + H/R/P 证据或待测” | 通过（COMPLETE/PARTIAL 行均给实现文件+证据；P 行明确未执行） |
| 未执行项不写 PASS | 全文检索“PASS”仅用于历史引述/风险说明；TC 表本轮状态均为“未执行（P）” | 通过 |
| 六表实测 vs DDL | 活库 `SHOW TABLES`/列/CHECK/FK/索引与 `database/**` 脚本对照 | 一致（74 列/29 CHECK/8 FK/6 表） |
| 历史与本轮分离 | §0.1 分级 + §1.4 R 清单 + §6 表逐行标注 | 通过 |
| 引用文件存在性 | 本报告引用路径均由 read/glob/实查确认存在（审计时点；首页模块收尾时已复核） | 通过（HomeView/HomeView.test.js 均存在；首页浏览器证据明确标注缺失） |
| 服务/数据收尾 | 审计未创建业务数据；六表行数与基线一致（2/1/4/8/0/0） | 通过 |

## 附录 A 本审计只读探测记录（R）

方法：curl.exe 对 `127.0.0.1:8080` 发送请求；ADMIN/MERCHANT 使用真实 `POST /api/auth/login` 取得 JWT；未携带他人令牌、未伪造角色；未执行任何成功写操作。HTTP 探测时间约 2026-12-11 20:41–20:48。原始响应体保存在 `%TEMP%\audit-http`（临时文件，非交付物）。

| # | 请求 | 结果 | 说明 |
| --- | --- | --- | --- |
| 1 | 匿名 GET `/api/products?merchantId=1&page=1&size=2` | 200 / code 200，records=2,total=7 | 公开商品分页 |
| 2 | 匿名 GET `/api/products`（缺 merchantId） | 400 / 40001，fieldErrors.merchantId | 参数契约 |
| 3 | 匿名 GET `/api/products/1` | 200 | 公开详情 |
| 4 | 匿名 GET `/api/products/999999` | 404 / 40401 | 商品不存在 |
| 5 | 匿名 GET `/api/categories?merchantId=1` | 200，4 条 | 公开分类 |
| 6 | 匿名 GET `/api/merchants?page=1&size=2` | 200，total=1 | 公开商家 |
| 7 | 匿名 GET `/api/merchants/1` | 200 | 商家详情 |
| 8 | 匿名 GET `/api/merchants/999999` | 404 / 40404 | 不可用商家 |
| 9 | 匿名 GET `/api/orders?...` | 401 / 40102 | 受保护 |
| 10 | 匿名 GET `/api/users/me` | 401 / 40102 | 受保护 |
| 11 | 匿名 POST `/api/auth/logout` | 401 / 40102 | 受保护 |
| 12 | POST `/api/auth/login` ADMIN 13800000000 | 200，token 172B，role=ADMIN | 真实登录 |
| 13 | POST `/api/auth/login` MERCHANT 13900000001 | 200，token 176B，role=MERCHANT | 真实登录 |
| 14 | ADMIN GET `/api/users/me` | 200，role=ADMIN | 资料 |
| 15 | ADMIN GET `/api/admin/merchants?page=1&size=2` | 200，total=1 | 平台商家 |
| 16 | ADMIN GET `/api/admin/users?page=1&size=2` | 200，total=0（无 CUSTOMER） | 平台用户 |
| 17 | ADMIN GET `/api/admin/orders?page=1&size=2` | 200，total=0 | 平台只读订单 |
| 18 | ADMIN GET `/api/admin/orders?merchantId=1&userId=999999&page=1&size=10` | 200 | 组合筛选参数合法 |
| 19 | ADMIN GET `/api/admin/orders?status=9` | 400 / 40001 | 非法状态 |
| 20 | ADMIN GET `/api/admin/orders/999999` | 404 / 40402 | 订单不存在 |
| 21 | ADMIN GET `/api/admin/stats/sales?...` | 200（空） | 平台统计 |
| 22 | ADMIN GET `/api/admin/stats/sales?...&merchantId=999999` | 404 / 40404 | 指定商家不存在 |
| 23 | ADMIN GET `/api/admin/stats/sales?2024-01-01→2026-12-10` | 400 / 40001 | 超 366 天 |
| 24 | ADMIN GET `/api/admin/stats/hot-products?...` | 200（items=[]） | 平台排行 |
| 25 | ADMIN GET `/api/merchant/orders?...` | 403 / 40302 | ADMIN 不代商家 |
| 26 | ADMIN GET `/api/orders?...` | 403 / 40302 | 角色隔离 |
| 27 | ADMIN PATCH `/api/merchant/products/1/status`（无写体） | 403 / 40302 | ADMIN 不维护商品 |
| 28 | MERCHANT GET `/api/users/me` | 200，role=MERCHANT | 资料 |
| 29 | MERCHANT GET `/api/merchant/orders?page=1&size=2` | 200，total=0 | 本店订单 |
| 30 | MERCHANT GET `/api/merchant/products?page=1&size=2` | 200，records=2,total=8 | 本店商品（含下架） |
| 31 | MERCHANT GET `/api/merchant/products/1` | 200 | 本店详情 |
| 32 | MERCHANT GET `/api/merchant/products/999999` | 404 / 40401 | 不存在 |
| 33 | MERCHANT GET `/api/merchant/orders/999999` | 404 / 40402 | 不存在/无权 |
| 34 | MERCHANT GET `/api/merchant/categories` | 200，4 条 | 本店分类 |
| 35 | MERCHANT GET `/api/merchant/stats/sales?...` | 200（空） | 本店统计 |
| 36 | MERCHANT GET `/api/merchant/stats/sales?...&merchantId=1` | 403 / 40302 | 拒绝客户端 merchantId |
| 37 | MERCHANT GET `/api/merchant/stats/hot-products?...` | 200（空） | 本店排行 |
| 38 | MERCHANT GET `/api/admin/merchants?...` | 403 / 40302 | 角色隔离 |
| 39 | MERCHANT GET `/api/admin/orders?...` | 403 / 40302 | 角色隔离 |
| 40 | MERCHANT GET `/api/orders?...` | 403 / 40302 | 角色隔离 |
| 41 | MERCHANT POST `/api/orders`（无写体） | 403 / 40302 | 角色隔离（先于参数校验） |
| 42 | GET `http://127.0.0.1:5173/` | 200 | Vite 可用（SPA 壳） |

只读 SQL（3319）：`SHOW DATABASES`、`SHOW TABLES`、`information_schema` 列/索引/CHECK/FK 查询、六表 `COUNT(*)`、演示种子行查询；未执行 INSERT/UPDATE/DELETE/DDL。

## 附录 B 证据索引

| 类型 | 路径/来源 |
| --- | --- |
| 本轮环境基线 | `reports/final-acceptance-evidence/environment/environment-baseline.md` |
| 本轮后端回归（622） | `reports/final-acceptance-evidence/backend-mysql/mvn-test-mysql.log`（审计时已完成 BUILD SUCCESS） |
| 本轮前端回归（662+构建） | environment-baseline §3 |
| 需求与追踪 | `docs/requirements/REQUIREMENTS_BASELINE.md`、`docs/requirements/TRACEABILITY_MATRIX.md` |
| 历史阶段报告 | `reports/PHASE_8_FINAL_ACCEPTANCE.md`、`reports/PHASE_9_1_REPORT.md`、`reports/PHASE_10_REPORT.md`、`reports/PHASE_11_REPORT.md`、`reports/PHASE_12_REPORT.md`、`reports/PHASE_13_REPORT.md` |
| 历史证据目录 | `reports/phase10-evidence/`、`reports/phase11-evidence/`、`reports/phase12-evidence/`、`reports/phase13-evidence/`（审计时均存在） |
| 本轮进行中证据目录 | `reports/final-acceptance-evidence/{environment,backend-mysql,performance}/`（收尾时 performance 已含 manifest/数据导入日志；acceptance/browser 审计时未出现）；首页全量测试/构建日志最终位于 `reports/final-acceptance-evidence/home/logs/full-test.log`、`home/logs/build.log`（审计时的 `_home-*` 临时文件名已由后续成员归档更名） |
| 数据库脚本 | `database/schema/01_create_tables.sql`、`database/indexes/02_create_indexes.sql`、`database/constraints/03_data_constraints.sql`、`database/seed/05_demo_seed.sql` |
| 帮助与规范 | `AGENTS.md`、`README.md`、`docs/frontend/DESIGN_SYSTEM.md`、`TODO.md`、`PROJECT_STATUS.md` |

---

**审计结论（仅状态盘点，不构成验收通过）**：实现层 20 项功能、45 项 API、17 个原始页面、六表与三角色权限均有实现与历史自动化证据；当前剩余风险集中在 **本轮真实环境验收尚未完成（P）**、**Knife4j 缺失（MISSING/BLOCKED 风险）**、**首页收尾（PARTIAL）**、**TC-15/TC-34/TC-36/TC-37 四项历史欠账** 以及 **ORDER-01 phone DTO 已知偏差**。最终报告必须按本报告 §0.1 区分 H/R/P，禁止把历史数字或 Mock 结果写成本轮 PASS，未完成项应单列 BLOCKED/未执行。
