# 蛋糕店订单管理系统项目计划书完整性审查

2026-12-12 · D:\study\cake · 课程项目 · 待负责人审核

**审核建议**　接受本次文档增补。原计划 20 个功能编号均有实现，45 个接口与原件的方法和路径一致，17 个编号页面及补充首页均有路由和浏览器记录。2026-12-11 的[最终闭环报告](PHASE_13_FINAL_CLOSURE_REPORT.md)建议课程验收 PASS。本次复核保留该历史结论，单列 TC-36 逐页反馈计时、正式交付和生产条件的证据缺口，未替负责人签收。

## 1. 正式计划书与来源关系

正式文件为 [docs/plan/PHASE_PLAN.md](../docs/plan/PHASE_PLAN.md)。[AGENTS.md](../AGENTS.md) 第 2 条规定其阶段顺序，[README](../README.md) 的文档索引将其列为阶段范围与依赖来源。检索项目 Markdown、Word 和 PDF，排除 Git 元数据、依赖及构建目录，未发现另一本阶段计划或 PDF 计划版本。

| 来源 | 本次如何使用 |
| --- | --- |
| [需求说明书](../第5组+肖琳+蛋糕店订单管理系统需求说明书.docx) | 先读取增补前的 436 个顶层段落、24 张表。第 2～8 章给出目标、角色、20 项功能、状态流转、字典、45 个接口、17 页和 46 个场景。修订表 V1.1 为 2026-11-26，封面完成日期为 12-09。空白 V2.0 行不代表已发布。 |
| [需求基线](../docs/requirements/REQUIREMENTS_BASELINE.md)、[追踪矩阵](../docs/requirements/TRACEABILITY_MATRIX.md) | Phase 0 转录使用旧文件名和 11-24 来源，ENV-01 将 Node.js 18 更新为 24.20.0。现有原件已列 JDK 18.0.2.1 和 Node.js 24.20.0。矩阵串联编号和阶段结果，旧“待实现”按当时范围解释。 |
| [架构方案](../docs/architecture/ARCHITECTURE_PLAN.md)、[分析设计报告](../Web应用开发项目分析设计报告.docx) | 前者给出架构约定，后者是课程九章设计报告。原报告含 27 表、13 个内嵌图形，主要证据截至 Phase 4，另有成员补入的 7.7 节。两者均不控制开发顺序。 |
| [项目状态](../PROJECT_STATUS.md)、[待办](../TODO.md)、历史报告 | 交叉核对授权、批准决定与各轮实测。AGENTS 中 12-10 的同步停止点、早期 PARTIAL 及待办快照仍有历史意义。现状以源码、最终原始记录及明确决定为准。 |

## 2. 原计划与实际交付顺序

原目标是让校园及社区用户集中选店，每单限定一家店，平台统一管理，商家独立经营，顾客仅访问本人订单。支付为课程模拟，履约分配送和自提。真实支付、退款、资金结算、第三方物流、跨店合单、优惠券、SKU 和库存流水均不计入本版缺失项。

下表的 Java 文件位于 [主程序](../backend/src/main/java/com/cake/platform) 或[测试目录](../backend/src/test/java/com/cake/platform)，Vue 和 JS 文件以 [frontend/src](../frontend/src) 为根。接口路径详见[控制器与 OpenAPI 对照](phase13_1-evidence/knife4j/api-matrix.md)，各场景实际输入、结果及证据索引见 [TC 明细](phase13_1-evidence/acceptance/tc-matrix.json)。

| 原计划 | 实际交付、接口和实现位置 | 验收与原阶段差异 |
| --- | --- | --- |
| [Phase 0](PHASE_0_REPORT.md) 需求 | 九份基础文档和 20/45/17/46 追踪，六表及角色矩阵 | 文档覆盖，不计业务通过。 |
| [Phase 1](PHASE_1_REPORT.md) 工程 | Maven Wrapper、Boot/MVC、Security、MyBatis-Plus、Vue/Vite、统一响应与异常 | 基础构建已有记录。原定文档组件延至 13.1。 |
| [Phase 2](PHASE_2_REPORT.md) 数据库 | [建表](../database/schema/01_create_tables.sql)、[索引](../database/indexes/02_create_indexes.sql)、[约束](../database/constraints/03_data_constraints.sql)、[种子](../database/seed) | 初始化结构有重建记录，早期正式种子暂缓。演示种子、隔离夹具和生产账号分开。原设想的六实体由 Mapper、record 和 DTO 承接，未见六个同名实体类的独立验收。 |
| [Phase 3](PHASE_3_REPORT.md) 与 [3.1](PHASE_3_1_REPORT.md) | USER-01～04，API-01/10～14。`AuthenticationService`、`JwtAuthenticationFilter`、`GlobalExceptionHandler`，统一字段错误 | TC-01～06/33/35。失败锁定、退出、改密、旧令牌和越权。 |
| [Phase 4](PHASE_4_REPORT.md) 管理 | MERCH-01/02、USER-05，API-33～40。`AdminService`、`PublicMerchantService` | 公开选店与登录由后续协作补齐。TC-39～41 含创建故障回滚和停用后权限。 |
| [Phase 5](PHASE_5_REPORT.md) 目录 | PROD-01～04，API-02～05/15～22/29～31。`CatalogMapper`、`MerchantCatalogService`、`PublicCatalogService` | TC-07～11/35/38/41/42。公开过滤、同店归属、库存竞争与历史引用保护。 |
| [Phase 6](PHASE_6_REPORT.md) 创建与查询 | ORDER-01/02，API-06/07/23/24/27/42/43。`OrderService`、`OrderMapper`、`MerchantOrderService`、`AdminOrderService` | 商家查询由实际 Phase 8 交付，平台查询由 9.1 交付。TC-12～18/29/38/43。早期未测的 TC-15 在最终记录有一单成功、一单 40903，库存为零。 |
| [Phase 7](PHASE_7_REPORT.md) 生命周期 | ORDER-03～07，API-08/25/26/28/41。`OrderTimeoutTask`、`OrderTimeoutService`、`OrderInventoryRestorer`。ORDER-06 无独立接口 | [实际 Phase 8](PHASE_8_FINAL_ACCEPTANCE.md) 补齐接单、拒单与履约。TC-19～28/44/45 含取消竞争与故障回滚。 |
| Phase 8 统计 | STAT-01/02，API-09/32/44/45。`StatisticsMapper`、`StatisticsService` | [9.1 后端工作包](PHASE_9_1_REPORT.md) 实交，TC-30～32/42/46。保留原阶段名称。 |
| [Phase 9](PHASE_9_REPORT.md) 公共前端 | `styles/tokens.css`、三角色布局、`OrderTimeline.vue`、`StatisticsRange.vue`、`ChartContainer.vue` | 组件及视觉验收与业务页面分开。9.1 未取代原 Phase 9。 |
| [Phase 10](PHASE_10_REPORT.md) 顾客和共用 | UI-01/02/03/07/08/09/10/12/13，`views/auth`、`views/profile`、`views/shop`、`stores/cart.js` | 原 1045 阻塞及模拟结果保留。后续真实首页、选店、结算、支付、订单变更见 Phase 13。 |
| [Phase 11](PHASE_11_REPORT.md) 商家 | UI-04/05/06/11，`views/merchant` 商品、订单、统计、分类 | 复用履约和库存实现，扩展自动提醒。阶段浏览器使用模拟接口，最终矩阵另有真实联调。 |
| [Phase 12](PHASE_12_REPORT.md) 平台 | UI-14～17，`views/admin` 四页及 `api/admin.js`、`api/adminOrders.js`、`api/statistics.js` | Phase 10、11 保持 PARTIAL 时曾获准继续。原阶段结论保留，后续以 TC-18/29/39/40/46 和浏览器证据核验。 |
| Phase 13 联调与交付 | [UI-03 专项](PHASE_13_REPORT.md) → [独立首页](HOME_PAGE_REPORT.md) → [综合验收](PHASE_13_FINAL_ACCEPTANCE_REPORT.md) → [13.1 文档专项](PHASE_13_1_KNIFE4J_REPORT.md) | 综合验收合并后 45 通过、TC-37 阻塞。13.1 有独立调试和完整回归，最终报告合并 46 项通过。 |

## 3. 增补任务、源码与历史证据

### 3.1 首页与订单刷新

| 交付 | 源码核对 | 测试与历史验收 |
| --- | --- | --- |
| 独立首页 | [路由](../frontend/src/router/index.js) 将 `/` 直接绑定 [HomeView.vue](../frontend/src/views/shop/HomeView.vue)。品牌 Banner、按身份导航、服务介绍、页脚、权限提示和移动菜单。推荐 3 家及店名搜索最多 6 家，共用 `api/catalog.js` 的 API-33，进入详情复用 API-34。 | [HomeView.test.js](../frontend/src/views/shop/HomeView.test.js) 19 项和 `application.test.js`。首页报告的 Chrome 138 项、16 张截图属于先前专项。最终矩阵 6 格含真实店铺查询，首页未新增 UI-18。 |
| 顾客 UI-03 | [MyOrdersView.vue](../frontend/src/views/shop/MyOrdersView.vue)、[orderRefresh.js](../frontend/src/shop/orderRefresh.js) 用 API-23/24 串行读取已应用条件下的列表、打开详情和新单，更新状态、时间线、动作。首轮静默，按订单及前后状态去重。支付取消期间暂停，40908 只读重查，保留分页、筛选与草稿。 | `shop/orderRefresh.test.js` 17 项、`shop/ordersRefresh.test.js` 21 项。顾客专项有真实 HTTP 69 项、两浏览器各 120 项。最终矩阵接单后自动转待制作，Chrome 1227 ms、Edge 1229 ms。 |
| 商家 UI-05 | [OrdersView.vue](../frontend/src/views/merchant/OrdersView.vue)、[orderMonitor.js](../frontend/src/merchant/orderMonitor.js)、[orderSound.js](../frontend/src/merchant/orderSound.js)。API-07 按状态 7 每页 100 条独立读队列，API-27 读明细。首轮建基线，按订单 ID 去重，用户开启提示音后才播放。保留拒单原因、自提核对草稿。 | `merchant/orderMonitor.test.js` 24 项、`orderRefresh.test.js` 15 项、`orderSound.test.js` 14 项。Phase 11 报告记录分页变动、音频拒绝降级和模拟可见性。最终有实店履约，未将模拟音频拒绝记为实机验证。 |
| 两端调度 | [composables/orderMonitor.js](../frontend/src/composables/orderMonitor.js) 默认 3000 ms，隐藏暂停、恢复立即请求，单轮在途，AbortController 取消，页面版本校验阻止旧响应。路由卸载、退出或会话失效时停止。 | 上述两组单测与专项报告支持 HTTP 轮询。短暂状态可能漏读，不能据此承诺推送时延。 |
| UI-04 冲突恢复 | [ProductsView.vue](../frontend/src/views/merchant/ProductsView.vue) 配合 `CatalogMapper` 以本店、旧库存及有符号增量条件更新。40911 后重新读取，失败时禁止复用旧值。 | `merchant/merchantCatalog.test.js`、`CatalogHttpMySqlTests`、TC-11。此处是手动调整冲突，取消回补另按 DEC-01。 |

### 3.2 平台权限与统计

[商家管理](../frontend/src/views/admin/MerchantsView.vue)通过 API-35～38 创建账号及店铺、编辑和启停店铺。[用户管理](../frontend/src/views/admin/UsersView.vue)通过 API-39/40 管理 CUSTOMER。`AdminHttpMySqlTests`、`admin/phase12Accounts.test.js` 和 TC-39/40 有事务回滚、旧 JWT 失效和非 ADMIN 拒绝记录。

[平台订单页](../frontend/src/views/admin/AdminOrdersView.vue)按商家、顾客 ID、订单号、状态、类型和创建时间过滤。[AdminOrderService](../backend/src/main/java/com/cake/platform/service/order/AdminOrderService.java) 的列表和详情均传空动作集合，前端再次固定 `allowedActions=[]`。快照来自 `cake_order` 和 `cake_order_item`。核对 `admin/adminOrders.test.js`、TC-18/29/46，未发现代接单或订单写入口。

[平台统计](../frontend/src/views/admin/AdminDashboardView.vue)与[商家统计](../frontend/src/views/merchant/DashboardView.vue)复用日期范围和 ECharts。`StatisticsMapper` 只查状态 3，按北京时间完成时间左闭右开，主表汇总、日月补零，明细按销量降序、金额降序、商品 ID 升序取前十。商家固定本店，平台可查全量或指定店铺。TC-30～32/42/46 和 `admin/adminStatistics.test.js` 支持此项。

**REQ-Q08 的资料冲突**　最终闭环报告第 10 节将店名概括为历史快照。按 [9.1 第 3 节](PHASE_9_1_REPORT.md)、[实际 SQL](../backend/src/main/java/com/cake/platform/mapper/StatisticsMapper.java) 和 `StatisticsAndAdminOrdersHttpMySqlTests` 第 221、230、347 行，API-32/45 取当前店名，商品名及规格取范围内最新完成明细快照。普通订单保留下单店名。已按此区分更新三份文档，历史报告不改。

### 3.3 Phase 13.1 接口文档

- [pom.xml](../backend/pom.xml) 引入 Knife4j OpenAPI3 Jakarta Starter 4.5.0，排除传递的 springdoc 2.3.0，显式选择 springdoc-openapi-starter-webmvc-ui 2.9.1。[兼容类](../backend/src/main/java/com/cake/platform/docs/Knife4jCompatibilityConfiguration.java) 以同类型 Bean 覆盖旧定制器，空实现 `customise`，跳过分组扩展。原因是 `getGroupConfigs()` 从 List 变为 Set，旧二进制调用可抛出 NoSuchMethodError 并令文档请求返回 500。
- [OpenApiConfiguration](../backend/src/main/java/com/cake/platform/docs/OpenApiConfiguration.java) 和 [操作目录](../backend/src/main/java/com/cake/platform/docs/OpenApiOperationCatalog.java) 配合控制器注解。[OpenAPI 快照](phase13_1-evidence/knife4j/openapi.json) 与映射表有 37 条不同路径、45 个操作、10 个中文业务分组、27 条业务码。API-01/02/10/15/16/33/34 公开，另外 38 个使用 JWT Bearer。
- [安全配置](../backend/src/main/java/com/cake/platform/config/AuthenticationConfiguration.java) 仅在 dev、mysql-test 放行文档 GET；[prod 配置](../backend/src/main/resources/application-prod.yml) 关闭入口。[生产配置探测](phase13_1-evidence/environment/prod-closure-http.json)记录匿名文档 401、ADMIN 文档 403、授权业务 200。该探测使用生产配置，未上线。
- [调试脚本](../frontend/src/shop/knife4j-acceptance.mjs)、`OpenApiDocumentationTests`、`DocProductionClosureTests` 对应[专项明细](phase13_1-evidence/knife4j/checks-all.json)。读得 107 项 PASS，Chrome 和 Edge 各 12 张截图。在线登录、令牌注入和三角色授权样例与 45 个操作的接口覆盖分别计证，不能推断 45 个操作均由人工逐一点击。

## 4. 验收证据复算与限制

以下结果来自 2026-12-11 的既有文件。验收时入场 HEAD 为 `b2c12304b7a890b06e22268f1cddd738fd73c218`，含当时未提交成果。最终 JAR 的报告指纹为 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`。本次检查现有源码与记录的对应关系，不主张已用当前 HEAD 重新生成同一 JAR。

| 证据 | 复核结果 | 适用范围 |
| --- | --- | --- |
| [后端与前端回归](PHASE_13_FINAL_CLOSURE_REPORT.md) | 本机 `phase13_1-evidence/backend-mysql/mvn-test-mysql-final.log` 为 633 项，失败、错误、跳过均为 0。8 个 MySQL 测试类合计 263 项，已含在 633 项内。`frontend/npm-test.log` 为 37 文件 681 项，`npm-build.log` 构建成功并提示大包。 | 上述日志相对于本报告或同一证据根，受 Git 忽略规则影响，仅本机可直接复查。仓库保留摘要和测试源码。未将旧 622、首页 19 或专项测试重复相加。 |
| [场景脚本](../frontend/src/shop/phase13-acceptance.mjs)、[执行记录](phase13_1-evidence/acceptance/run-summary.md)、[API 覆盖](phase13_1-evidence/acceptance/api-coverage.json) | 真实 JAR、Vite 与 3319 隔离 MySQL。TC-01～46 对齐，43 PASS、0 FAIL、3 BLOCKED。125 步通过。HTTP 与 SQL 日志分别 593、443 行。45 个接口均有成功调用。 | TC-34/36/37 分别转专项。脚本第 3903 行无条件写旧文案“缺少依赖”，与当前 pom 和专项探测不符。保留原始结果，以三项专项合并为 46/46。 |
| TC-34 [数据集](phase13_1-evidence/performance/dataset.md)、[原始计时](phase13_1-evidence/performance/raw-results.json) | 两店、10,000 单、25,000 明细。按每个场景的 runs 重算，26×5 共 130 轮，全部 HTTP 200、断言通过，最大 162.869 ms，低于 2000 ms。报告 P95 为 120.314 ms。 | 平台、商家和顾客的指定查询，独立 8082。不能据此认定生产并发容量。 |
| TC-36 [Chrome](phase13_1-evidence/browser/chrome/chrome-checks.json)、[Edge](phase13_1-evidence/browser/edge/edge-checks.json) | 1366×768、1920×1080、390×844 各 18 页。每个浏览器 54 格、872 条断言、109 张截图。合计 108 格、1744 条断言通过，218 张截图。 | 手机视口与 DOM 可见性模拟。未找到逐页“收到响应后 1 秒内反馈”的独立计时。[浏览器脚本](../frontend/src/shop/final-browser-acceptance.mjs) 的跨端提醒按点击到 DOM 更新计时，阈值 4500 ms，并非该指标。 |
| TC-37 重建与 [Knife4j](phase13_1-evidence/knife4j/summary.md) | 通用记录前两步确认重建六表、74 列、8 外键、29 CHECK、9 唯一、6 主键、14 需求索引及两端可访问。专项补齐接口一致性和在线调试。 | 重建和专项合计一个 TC。历史报告仍保持最初结论。 |

## 5. 变更章节与待办

| 文件 | 原有内容 | 本次变化 |
| --- | --- | --- |
| 阶段计划 | 已有 Phase 0～13、阶段交付差异、首页和 UI-03 摘要、13.1 版本与最终数字 | 仅在总标题后新增“实际开发成果与原计划对照”，分阶段架构、补充任务和交付边界三节。保留既有 14 个阶段及历史原文。明确首页为扩展，平台四页、统计与 Knife4j 属原计划，实际交付时间和补偿代码另注。 |
| 需求说明书 | V1.1 业务基线，未独立描述首页及双端提醒，9.2 原为交付清单 | 依后续授权增补修订记录及第 1、3～6、8、9 章。补充验收条件、超时优先、回补上限、排行店名与电话政策。保留原编号、封面、分工和空白版本行。 |
| 分析设计报告 | 15 个编号页面仍标待实现，场景结果主要是早期记录 | 更新第 1～9 章相关段表，增加 5.5 在线接口文档、8.4 专项验收。更新表 6-1、8-1、8-2、9-1、9-2，保留表 8-3 早期数据及 7.7 成员成果，理顺第 7 章重复表号。 |

### 已确认与尚未关闭的事项

- [Phase 8 决策归档](PHASE_8_2_3_DECISION_ARCHIVE.md)及[最终验收](PHASE_8_FINAL_ACCEPTANCE.md)保留原顺序。支付同时超时与停店按 REQ-Q04 先处理超时。DEC-01 方案 A 对超 INT 上限的取消整笔回滚。长期容量不足已接受为非阻断限制，长期处置未解决。默认扫描每轮最多 500 笔，TC-21 样本 54.512 秒，不能承诺持续积压时每笔均在 60 秒内完成。原 11 条 ALTER 的接受仅限指定隔离库。
- ACCEPTED-POLICY-01 只针对下单电话。应用层未强制大陆手机号正则，`ck_order_phone` 仍可能触发 500/50001 和回滚。TC-13/33 按该政策判定，注册和账号规则不变。
- KN-04 尚待负责人决定。API-38 是店铺开关，API-40 是 CUSTOMER 账号开关。商家账号启停接口未实现，维护来源未定。平台按顾客检索仅精确匹配 userId。
- 保留前端超过 500 kB 的 chunk、图片压缩评估、兼容补偿后续移除、offset 一致性与大队列轮询成本。未发现强实时推送、分页原子性或真实移动设备验收证据。
- [TODO](../TODO.md) 的原始勾选保持不动。未据综合报告关闭密码 Unicode 长度、功能与页面交叉编号、NFR 编号、旧修订附件、模板与班级签名、成员归属复核、正式初始化参数等事项。历史环境版本和旧 UI、TC 欠项按后续记录分别说明，不替小组签收或清理临时文件。
- 正式生产数据库、账号种子、域名、HTTPS 证书与可信证书链、生产密钥注入及上线均未完成验收。课程演示脚本、配置开关与本地构建不能证明生产交付。

## 6. 文件保护与静态检查

- 起止核对 `git branch --show-current`、`git status -sb`、`git rev-parse HEAD`。分支 `main...origin/main`，HEAD `e9309a691c9ea4f420bc0de1218002738caaa082`。备份分支 `backup/before-author-fix` 为 `ba0ef1296e4b77e68410bfe2bd0a94fae3e54f61`，全部本地分支指向保持一致。暂存区差异为空。
- 入场仅有 ` D ~$组+肖琳+蛋糕店订单管理系统需求说明书.docx`，为已有 Word 临时文件删除记录，未恢复或清理。交付新增三项已跟踪修改与本报告一个未跟踪文件。未执行 Git 写操作、构建、应用测试、联网联调或数据库操作。
- 对 `git ls-files --cached --others --exclude-standard` 结果排除四份授权文档，逐路径按文件 SHA-256 或缺失标记汇总。1433 项的前后摘要一致，均为 `BC0CDA503D977287FC509CCA807BDCACAB53F09126D54B13EBB8A39E7D27EE71`。覆盖 Java、Vue、SQL、依赖清单与锁文件、历史报告等。此比对不含被忽略文件。
- `git diff --check`、原计划无删行、14 个原阶段、Markdown 相对链接和表格列数检查通过。按 DOCX 第 5 章比对控制器注解、Axios 方法及路径、OpenAPI 操作与成功调用记录。第 6 章对照路由，六张字典逐表比对列名，场景逐号比对矩阵。核对不等于逐个字段的全量动态重测。
- 两份 DOCX 依用户追加授权原位增补，修订记录写“增补稿、待审核”，未署名或推定新版本已批准。只读 Word 导出 PDF，按页检查缩略图及分页，需求 46→47 页，设计 48→50 页。两包只有 `word/document.xml` 内容变化，24/27 张表、设计报告 13 个内嵌图形、样式、页眉页脚、媒体和关系保留。原报告中记录的需求哈希对应修改前版本。

| 文件 | 修改前 SHA-256 | 交付 SHA-256 |
| --- | --- | --- |
| 需求说明书 | `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7` | `3C32C4C5FD60E0C2B3F49DC7921F1A77FF4047E0C49925DD1437313D57F50BEE` |
| 分析设计报告 | `FE08DC644A7E453ED6D433B7DC508EFDB61BAAA99D2E27D8CED94A3BF63D25AD` | `4C378B27D41F9CF47DF4575373ACFD806005AE9AF319CA0257273A3A7CD448F3` |

## 7. 最终对照表与审核建议

COMPLETE 表示所列范围有实现和验收记录，PARTIAL 表示存在可指明的证据或交付缺口，MISSING 表示没有相应实现，BLOCKED 表示仍需外部条件或决定，ACCEPTED 仅表示负责人已接受该政策。第 19 行起单列边界，未将这些项目追加到原 20 个功能或 46 个场景中。

| 原计划内容 | 实际实现情况 | 验收证据 | 最终状态 |
| --- | --- | --- | --- |
| 01 背景与目标 | 多商家单店下单、两条履约路径、统一平台管理 | 需求第 1～3 章，TC-25/26/39～46 | COMPLETE |
| 02 总体架构 | Vue 经 Axios 调用 MVC，服务事务和 Mapper 访问六表 | Phase 1、TC-37 重建及前后端独立启动 | COMPLETE |
| 03 技术选型 | Vue 3、Vite、Router、Pinia、Element Plus、Axios、ECharts，Boot 3.5.16、Security、JWT、MyBatis-Plus、Maven Wrapper、接口文档 | pom、package、环境基线与构建日志 | COMPLETE |
| 04 数据库设计 | sys_user、cake_merchant、cake_category、cake_product、cake_order、cake_order_item 共 74 列 | TC-37 重建，MySqlDatabaseTests | COMPLETE |
| 05 角色与权限 | 三角色、数据库角色和令牌版本、本人及本店约束 | TC-01～06/18/35/40/42/46 | COMPLETE |
| 06 顾客端 | 原 9 页及首页，切店确认、结算、支付、本人订单 | TC-07/12～20/41/43、首页专项、页面矩阵 | COMPLETE |
| 07 商家端 | UI-04/05/06/11，分类商品库存、接拒单及统计 | TC-08～11/25～28/42/44/45、Phase 11 | COMPLETE |
| 08 管理员端 | 四页、商家店铺和顾客管理，订单及统计只读 | TC-18/29/39/40/46，AdminOrderService | COMPLETE |
| 09 RESTful API | 45 个操作及在线调试，文档按环境控制 | API coverage、操作矩阵、107 项专项 | COMPLETE |
| 10 订单流程 | 同号幂等，0→7→1→5→2 或 6→3，合法取消到 4 | TC-12～18/25～29/43～45 | COMPLETE |
| 11 商品与库存 | 条件扣减、旧值冲突恢复、取消一次回补 | TC-08～11/14～17/23～24 | COMPLETE |
| 12 支付及取消 | 模拟成败、截止检查、后台扫描、停店与竞争处理 | TC-19～24/28/44/45，按已接受边界 | COMPLETE |
| 13 实时更新扩展 | 两端默认 3 秒 HTTP 轮询，去重、暂停、清理、保护草稿 | Phase 11、13 专项及 UI-03 双端联动 | COMPLETE |
| 14 销售统计 | 按完成时间日月统计、补零、热销前十、隔离 | TC-30～33/42/46、统计 MySQL 测试 | COMPLETE |
| 15 系统测试记录 | 后端 633、前端 681，合并 46 场景，真实 MySQL | 最终回归日志及三项专项，非本轮新增 | COMPLETE |
| 16 性能 | 两店万单、26 种查询、130 轮均低于 2 秒 | TC-34 原始计时，最大 162.869 ms | COMPLETE |
| 17 浏览器兼容性 | 108 格通过，逐页响应后 1 秒反馈独立计时证据不足 | TC-36 双浏览器检查 JSON、截图、脚本 | PARTIAL |
| 18 部署与交付 | 课程构建与重建有记录，现场签收及正式环境未确认 | README、TC-37、最终报告、TODO | PARTIAL |
| 商家账号启停 | 无独立接口，是否增加待负责人决定 | API-38/40，KN-04 | BLOCKED |
| 生产发布 | 无正式数据库、证书、密钥或上线完成证据 | 最终报告第 10 节 | MISSING |
| 强实时及跨页原子性 | 无 WebSocket/SSE 或跨请求同一快照保证 | orderMonitor、Mapper、TODO | MISSING |
| 库存容量及超时 | 超限整笔回滚，超时优先，长期容量风险保留 | DEC-01、REQ-Q04、Phase 8 最终验收 | ACCEPTED |
| 排行与历史快照 | 仅排行使用当前店名，历史订单不变 | REQ-Q08、9.1 第 3 节 | ACCEPTED |
| 下单电话 | 不强制新增大陆手机号正则，数据库检查保留 | ACCEPTED-POLICY-01、TC-13/33 | ACCEPTED |

建议负责人审核增补稿、课程验收证据及 TC-36 计时口径，另行裁定 KN-04。保留生产待办和已接受政策。本轮止于文档审查，不进入开发、部署或 Git 提交。
