# 需求追踪矩阵 V1.1

## Phase 13.1 最终闭环追踪（2026-12-11，本轮更新：PARTIAL → PASS）

本轮在负责人授权下补齐 TC-37 的 Knife4j/OpenAPI 在线接口文档，并在最终 JAR 上重跑完整回归。**结论：Phase 13 课程项目验收 PASS（待负责人审核；生产部署未执行）；TC-37 由 BLOCKED 更新为 PASS，TC-01～46 合并 46/46 PASS。** 历史 PARTIAL 与 BLOCKED 原文保留在下方「Phase 13 完整验收追踪」章节，不回写。完整记录见[Phase 13.1 Knife4j 专项报告](../../reports/PHASE_13_1_KNIFE4J_REPORT.md)与[Phase 13 最终闭环报告](../../reports/PHASE_13_FINAL_CLOSURE_REPORT.md)。

| 追踪项 | 本轮结果 | 证据 |
| --- | --- | --- |
| TC-37（Knife4j/OpenAPI） | **PASS**：11 项要求逐条执行、107/107 检查 PASS；`/doc.html` 200、`/v3/api-docs` 200（45 operation）、45/45 矩阵；真实 Chrome/Edge 在线登录/JWT/三角色/401/403；prod 关闭实测 | [专项报告](../../reports/PHASE_13_1_KNIFE4J_REPORT.md)、`reports/phase13_1-evidence/knife4j/`、`reports/phase13_1-evidence/environment/prod-closure-http.json` |
| TC-01～46 | **46/46 PASS**：acceptance 原始 43 PASS / 0 FAIL / 3 BLOCKED（TC-34/36/37 按设计转专项），合并专项后 46/46；步骤 125 PASS、45/45 API、593 次 HTTP、443 次 SQL、`defects=[]` | `reports/phase13_1-evidence/acceptance/` |
| 接口文档 / OpenAPI | 标题「蛋糕店订单管理系统 API」、V1.1、10 个中文 tag、45 个 operation（operationId API-01…API-45）、7 个公开接口无 security、38 个 bearerAuth、27 条错误码、请求/响应/示例；依赖 knife4j 4.5.0 + springdoc 2.9.1（唯一 springdoc），兼容 shim 记录为补偿代码 | `reports/phase13_1-evidence/backend/dependency-tree.log`、专项报告 §2～§4 |
| 后端 / 前端回归 | 后端 **633 项**（Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS）；前端 **37 文件 681 项**全部通过、`npm run build` 成功（Vite 7.3.8，8.34s） | `reports/phase13_1-evidence/backend-mysql/`、`reports/phase13_1-evidence/frontend/` |
| 浏览器 / 性能 | 18 页面 Chrome/Edge 矩阵：**2 浏览器 × 3 尺寸 × 18 页面 = 108/108 格 PASS，1744 条断言 0 FAIL，218 张截图**（Chrome/Edge 各 54/54 格、872 条断言、0 SKIP；未捕获异常 0/console.error 0；执行 291.2s；UI-03 自动刷新 Chrome 1227 ms / Edge 1229 ms）；万单性能 130/130 轮 ≤2000 ms，最大 162.869 ms（P50 29.658 / P95 120.314 / P99 153.191 ms） | `reports/phase13_1-evidence/browser/`、`reports/phase13_1-evidence/performance/` |
| 最终 JAR / 数据保护 | 41,085,067 B，2026-12-11 22:38:43 构建，SHA-256 `99B0211C…349A`；开发库 3306 未连接未修改，功能库 2/1/4/8/0/0、JUnit/perf 库 0 行；原始 DOCX 与 SQL 哈希未变 | `reports/phase13_1-evidence/environment/` |

## Phase 13 完整验收追踪（2026-12-11 综合收尾，当轮历史章节；TC-37 行与统计已按本轮更新，其余原文保留）

> 历史说明：本节记录上一轮综合收尾的当轮真实结果（含 TC-37 BLOCKED 事实）；本轮 Phase 13.1 已补齐 Knife4j/OpenAPI 并把 TC-37 更新为 PASS、统计更新为 46/46。历史 BLOCKED 事实保留在下方 TC-37 行说明中，其余原文与数字不回写。

本轮在负责人授权下完成完整 Phase 13：真实 HTTP 验收 TC-01～46、45 个 API 真实覆盖、Chrome/Edge × 三尺寸 × 18 页面、1 万订单性能、后端/前端全量回归与最终交付。**结论 PARTIAL：TC 合并口径 45 PASS / 0 FAIL / 1 BLOCKED（仅 TC-37 Knife4j 在线调试子项）**；历史章节与历史证据保留，不回写。完整记录见[Phase 13 最终验收报告](../../reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)。

### 1. 本轮新增补充页面（非原 17 页编号）

| 页面 | 路由 | 实现与契约 | 本轮证据 |
| --- | --- | --- | --- |
| 顾客端首页（补充页面，**不占 UI-18 编号**，不改变原 17 页验收口径） | `/` | 新增 `frontend/src/views/shop/HomeView.vue`：顶部导航（匿名/ADMIN/MERCHANT/CUSTOMER 导航与退出）、主视觉 Banner、平台服务、店铺展示（API-33）、店铺搜索（API-33 keyword）、页脚；保留原 9 条 `?notice=` 权限提示；未新增后端接口/依赖 | `reports/final-acceptance-evidence/home/README.md`（37 文件 681 项测试、build 成功、Chrome 三尺寸 138 项检查/16 截图）；`browser/summary.md` 首页 18/20 项 × 3 视口 × 双浏览器 PASS |

### 2. 45 个 API 本轮真实覆盖

本轮真实 HTTP 对 API-01～API-45 **45/45 全部**取得真实成功调用，并覆盖角色越权（40302/40102）、参数错误（40001）、资源不存在（40401/40402/40404）、状态冲突（409xx）、50001 等错误码断言；明细见 `reports/final-acceptance-evidence/acceptance/api-coverage.json` 与本报告 §5 表，历史契约与本节不冲突。

### 3. 18 个页面本轮真实浏览器结果

原 17 页 + 新增首页，共 18 页；Chrome 158 与 Edge 158 各在 1366×768、1920×1080、390×844 三视口执行：**108/108 格 PASS（Chrome 877 项、Edge 873 项检查），224 张截图，0 未捕获异常/0 console.error**。首页三尺寸双浏览器 PASS；my-orders 首轮 2 视口 FAIL 系验收脚本跨视口导航缺陷，修复脚本重跑 PASS（非产品缺陷，过程记录见 `browser/summary.md` “脚本自身问题修复与重跑记录”）。证据：`reports/final-acceptance-evidence/browser/summary.md`、`browser/{chrome,edge}/summary.md`。

### 4. TC-01～46 本轮真实结果

> 状态口径：本轮真实执行，历史证据仅作旁证。证据路径均相对 `reports/final-acceptance-evidence/`。

| TC | 场景（原文） | 本轮状态 | 本轮证据 |
| --- | --- | --- | --- |
| TC-01 | 顾客注册与注册契约 | PASS | `acceptance/tc-matrix.json`（TC-01，2 步）、`run-summary.md` §2 |
| TC-02 | 公开注册提权拒绝 | PASS | `acceptance/tc-matrix.json`（TC-02） |
| TC-03 | 登录失败锁定与期满重试 | PASS | `acceptance/tc-matrix.json`（TC-03）；DB 构造时间边界 |
| TC-04 | 禁用账号与 JWT 失效/篡改 | PASS | `acceptance/tc-matrix.json`（TC-04） |
| TC-05 | 退出登录使全部旧令牌失效 | PASS | `acceptance/tc-matrix.json`（TC-05）；浏览器 TC-5 专项 4/4 PASS |
| TC-06 | 本人资料与密码修改 | PASS | `acceptance/tc-matrix.json`（TC-06） |
| TC-07 | 公开浏览商品、分类、商家 | PASS | `acceptance/tc-matrix.json`（TC-07） |
| TC-08 | 商品创建/编辑与同店规格 | PASS | `acceptance/tc-matrix.json`（TC-08） |
| TC-09 | 分类与商品删除保护 | PASS | `acceptance/tc-matrix.json`（TC-09） |
| TC-10 | 分类维护、唯一性与启停约束 | PASS | `acceptance/tc-matrix.json`（TC-10） |
| TC-11 | 库存增减与 expectedStock 并发 | PASS | `acceptance/tc-matrix.json`（TC-11） |
| TC-12 | 下单计价与客户端篡改拒绝 | PASS | `acceptance/tc-matrix.json`（TC-12） |
| TC-13 | 下单校验、合并与非法手机号口径 | PASS（按 ACCEPTED-POLICY-01） | `acceptance/tc-matrix.json`（TC-13）；DB `ck_order_phone` 拒绝 500/50001 |
| TC-14 | 整单回滚与商品不可用 | PASS | `acceptance/tc-matrix.json`（TC-14） |
| TC-15 | 并发抢最后一件库存 | PASS（历史欠账已补） | `acceptance/tc-matrix.json`（TC-15，Promise.all 仅一单成功） |
| TC-16 | 重复请求幂等与内容冲突 | PASS | `acceptance/tc-matrix.json`（TC-16） |
| TC-17 | 下单事务故障注入回滚与重试 | PASS | `acceptance/tc-matrix.json`（TC-17） |
| TC-18 | 三角色订单查询与归属隔离 | PASS | `acceptance/tc-matrix.json`（TC-18）；浏览器 1366/1920/390 全 PASS |
| TC-19 | 模拟支付成功与重复支付 | PASS | `acceptance/tc-matrix.json`（TC-19） |
| TC-20 | 模拟支付失败与越权支付 | PASS | `acceptance/tc-matrix.json`（TC-20） |
| TC-21 | 付款超时：手工与后台扫描 | PASS | `acceptance/tc-matrix.json`（TC-21，15,182 ms） |
| TC-22 | 截止点支付与超时取消并发 | PASS | `acceptance/tc-matrix.json`（TC-22，57,816 ms） |
| TC-23 | 取消订单规则与回补 | PASS | `acceptance/tc-matrix.json`（TC-23） |
| TC-24 | 并发取消与回补故障回滚 | PASS | `acceptance/tc-matrix.json`（TC-24） |
| TC-25 | 配送订单完整履约链 | PASS | `acceptance/tc-matrix.json`（TC-25） |
| TC-26 | 自提订单完整履约链 | PASS | `acceptance/tc-matrix.json`（TC-26） |
| TC-27 | 非法状态推进与终态保护 | PASS | `acceptance/tc-matrix.json`（TC-27） |
| TC-28 | 接单与取消并发竞争 | PASS | `acceptance/tc-matrix.json`（TC-28） |
| TC-29 | 历史订单快照不可变 | PASS | `acceptance/tc-matrix.json`（TC-29）；浏览器 TC-29 专项各 8/8 PASS |
| TC-30 | 销售统计完成时间口径与边界 | PASS | `acceptance/tc-matrix.json`（TC-30） |
| TC-31 | 统计无数据补零与缺失日期 | PASS | `acceptance/tc-matrix.json`（TC-31） |
| TC-32 | 热销排行排序/快照/下架历史 | PASS | `acceptance/tc-matrix.json`（TC-32） |
| TC-33 | 参数校验与统一异常契约 | PASS | `acceptance/tc-matrix.json`（TC-33）；ACCEPTED-POLICY-01 |
| TC-34 | 订单量/分页/隔离与响应计时 | **PASS（合并性能专项）** | `acceptance/tc-matrix.json`（TC-34 功能侧）+ `performance/summary.md`（26 场景×5 轮=130/130 ≤2000 ms，最大 147.507 ms，10,000 订单/25,000 明细） |
| TC-35 | 权限矩阵与搜索注入安全 | PASS | `acceptance/tc-matrix.json`（TC-35）；浏览器权限守卫 27/27 PASS |
| TC-36 | 两浏览器两分辨率页面完整性 | **PASS（合并浏览器专项）** | `browser/summary.md`（Chrome 54/54、Edge 54/54 格 PASS；108/108、1750 项检查、224 截图）；首轮 my-orders 脚本问题与重跑见其中“脚本自身问题修复与重跑记录” |
| TC-37 | 数据库初始化与 45 接口一致性 | **PASS（Phase 13.1 本轮补齐；历史 BLOCKED 见说明）** | 本轮证据：[Phase 13.1 专项报告](../../reports/PHASE_13_1_KNIFE4J_REPORT.md) §5、`reports/phase13_1-evidence/knife4j/`（`/doc.html` 200、`/v3/api-docs` 200 且 45 operation、45/45 operationId 矩阵、Chrome/Edge 各 12 张截图、三角色在线调试 200、匿名 401/越权 403、prod 关闭实测；专项 107/107 PASS）、`reports/phase13_1-evidence/environment/prod-closure-http.json`。**历史事实（保留）**：上一轮为 BLOCKED（2 步 PASS + 1 步 BLOCKED），原因见 `acceptance/tc-matrix.json`（TC-37）与 `acceptance/defects.json` GAP-TC-37-KNIFE4J：pom 无 springdoc/knife4j，`/doc.html`、`/v3/api-docs` 不可用，需负责人决策是否补装；本轮已获授权补装并验证。 |
| TC-38 | 金额精度与 DECIMAL 上限 | PASS | `acceptance/tc-matrix.json`（TC-38） |
| TC-39 | 平台商家管理与回滚 | PASS | `acceptance/tc-matrix.json`（TC-39）；浏览器 TC-39 专项各 6/6 PASS |
| TC-40 | 平台用户管理与令牌失效 | PASS | `acceptance/tc-matrix.json`（TC-40）；浏览器 TC-40 专项各 4/4 PASS |
| TC-41 | 商家浏览隔离与店铺停用 | PASS | `acceptance/tc-matrix.json`（TC-41） |
| TC-42 | 商家资源隔离与归属防护 | PASS | `acceptance/tc-matrix.json`（TC-42） |
| TC-43 | 跨店混单与同请求号换店 | PASS | `acceptance/tc-matrix.json`（TC-43） |
| TC-44 | 接单/拒单幂等与制作取消竞争 | PASS | `acceptance/tc-matrix.json`（TC-44） |
| TC-45 | 停用店铺下单/支付/历史履约 | PASS | `acceptance/tc-matrix.json`（TC-45） |
| TC-46 | 平台只读订单与统计（含停用店） | PASS | `acceptance/tc-matrix.json`（TC-46） |

**当轮统计（历史事实保留）**：TC 合并口径 45 PASS / 0 FAIL / 1 BLOCKED（TC-37）；接受断言 125 步 PASS、0 FAIL；真实 HTTP 593 次、SQL 365 次；45/45 API 覆盖。**Phase 13.1 本轮更新：TC-01～46 合并 46/46 PASS（TC-37 转 PASS），真实 HTTP 593 次、SQL 443 次，详见文首。** `ACCEPTED-POLICY-01`、REQ-Q04、DEC-01 与长期库存容量边界见最终报告 §12 / [闭环报告](../../reports/PHASE_13_FINAL_CLOSURE_REPORT.md) §10。

## Phase 13 补充子项历史追踪（2026-12-11，历史语境）

本轮仅追加“顾客端我的订单实时更新”补充分项；不改变 API、六表结构、依赖或历史验收结论，**完整 Phase 13 未执行、不提前通过**。Phase 10 原报告及其 PARTIAL 结论保持原文。以下证据区分前端测试、真实 HTTP 与真实浏览器三类，不以模拟结果冒充真实联调。详细内容见[Phase 13 报告](../../reports/PHASE_13_REPORT.md)。

| 需求 / 页面 / 场景 | 本轮交付与契约 | 证据及未验收边界 |
| --- | --- | --- |
| ORDER-02 / UI-03 / TC-18、TC-29 相关 | API-23 列表 + API-24 详情默认 3000ms 只读轮询；订单列表、当前打开详情、本次提交订单、状态与生命周期时间线自动刷新；状态名/allowedActions/金额/商品快照全部来自服务器 | orderRefresh.test.js 17 项、ordersRefresh.test.js 21 项；Chrome/Edge 真实浏览器 R3/R4 自动刷新、详情不关闭与时间线更新；真实 HTTP 顾客详情/列表交叉验证 |
| ORDER-06 / UI-03 / TC-21、TC-22 相关 | 首屏响应建立历史基线；同一订单同一次状态变化只提醒一次；页面隐藏暂停/恢复立即刷新；路由离开/退出登录清理定时器；最近刷新时间、手动刷新、自动刷新状态与网络失败行内提示 | 前端测试 1/2/8/9/10/11/12/13/14/19/21 及共享 monitor 测试；浏览器 R5～R10 实测去重、隐藏 4s 零轮询、恢复 5ms 刷新、断网恢复、手动刷新 |
| ORDER-05 / UI-03 / TC-19、TC-20、TC-22 相关 | 40908 只刷新服务器真实状态并禁止继续/自动重试超时支付；支付/取消期间暂停轮询且写结果不被旧响应覆盖；不自动支付、取消或修改状态；金额/状态以服务器为准 | 前端测试 16/20；真实 HTTP 40908 三连（HTTP409/code40908 → 状态4/UNPAID_TIMEOUT → 再付 409/40906）；浏览器 40908 探针（订单 345/346）后显示已取消且无支付按钮；REQ-Q04 与 30 分钟截止规则未改 |
| 请求与交互保护 | 任何时刻最多一个在途轮询周期；AbortSignal+版本号拒绝旧响应；自动刷新使用已应用查询参数，不重置分页/筛选；不覆盖筛选草稿、取消原因或填写内容；不关闭已打开详情；路由离开/退出登录清理 | 前端测试 9～15、19；浏览器 R5～R10、R13；共享 orderMonitor 测试（Phase 11 起复用） |
| 权限与归属 / TC-18 | 继续现有 JWT 与认证上下文；只调用本人订单接口，不传 customerId/userId；非本人统一 40402；所有操作继续遵循后端 allowedActions；不自动执行支付、取消或改状态 | 前端测试 17/18；真实 HTTP 40402/40302/40102 与 allowedActions 边界；浏览器 R10/R12 写请求审计与 customer2 越权 40402 |
| 真实联调与测试总量 | 专用测试库 + 既有 JAR + 真实 HTTP + 真实 Vite + 真实 Chrome/Edge，无 Mock adapter；测试库夹具按记录 ID 精确清理并复核六表 0 行，开发库未连接未修改 | 前端 36 文件 662 项、build 成功；HTTP 69 项 PASS；Chrome/Edge 各 120 项 PASS、各 35 张截图；数据库 before/after/final 审计与运行清理证据 |

**未执行边界：** 完整 Phase 13 的 TC-01～46 全量、全 17 页总验收、1 万订单性能、生产部署/重建说明、真实并发防超卖与全量故障注入均未在本轮授权范围；本轮不据此修改 Phase 10/11/12 的历史 PARTIAL 结论。3 秒轮询基于 offset 分页，不承诺强实时；页面隐藏/恢复为真实浏览器内的 DOM 模拟证据，不是操作系统切窗人工验收。

## Phase 12 历史追踪（2026-12-11）

负责人允许 Phase 11 保持 PARTIAL 并进入 Phase 12，Phase 10/11 原结论保留。以下为当前前端交付追踪，**阶段建议 PARTIAL**；真实 API/数据库、事务和越权直调均未在本轮执行。最终前端 34 文件、624 项通过，build 成功，Chrome/Edge 三尺寸内存 Mock 验证见[Phase 12 报告](../../reports/PHASE_12_REPORT.md)。旧章节中的待实现/停止点保留历史语境，当前以本节为准。

| 需求 / 页面 / 场景 | 现有契约与本轮交付 | 证据及未验收边界 |
| --- | --- | --- |
| MERCH-01 / UI-14 / TC-39 | API-35 GET分页、36 POST同事务创建入口、37 PUT店铺白名单、38 PATCH店铺启停；复用 MerchantsView，新增安全详情、创建时间、电话区分、键盘和迟到响应保护 | management、phase12Accounts、admin API 测试及浏览器；同事务/回滚/真实商家登录绑定、历史保护仅静态和历史源码证据，未本轮真实验证 |
| USER-05 / UI-15 / TC-40 | API-39 GET固定CUSTOMER查询、40 PATCH仅status；UsersView详情安全字段、无角色编辑/删除、确认及当前会话防御 | phase12Accounts/management测试；恶意附加敏感字段不显示；后端当前CUSTOMER锁行及token_version同事务仅静态核对，旧JWT本轮未真实重试 |
| ORDER-02 / UI-16 / TC-18平台、TC-29快照、TC-46订单部分 | API-42 GET全平台/商家/顾客ID及QOrder分页，API-43 GET历史详情；创建时间北京时间 `[startTime,endTime)`，动作始终归空 | 新增adminOrders API/页面测试；恶意actions不产生按钮，无订单POST/PATCH；快照直接用API，不请求当前商品；真实后端角色拒绝/历史行保护未实测 |
| STAT-01/02、STAT-R01～07 / UI-17 / TC-30～32及TC-46统计部分 | API-44/45现有后端；全平台/指定含停用店、日/月、销售额/完成量、趋势图、后端零桶、前十排行 | adminStatistics/statistics测试、真实ECharts浏览器Mock；`status=3/complete_time`聚合与主单去重静态核对，金额和补零来自API；未真实核算数据库 |
| REQ-Q08 / TC-29及排行相关 | API-45 merchantName取当前商家名，商品名/规格历史快照；API-43普通订单商家名仍下单快照 | 不改原始DOCX和既有批准决策，不把排行当前店名套用普通订单 |
| UI-14～17权限/公共基础 | AdminLayout四菜单、继承requiresAdmin守卫，身份改变卸载；共用分页商家选择/组件/图表适配 | 匿名、MERCHANT、CUSTOMER URL进入拒绝、401/403/404/409/500和旧会话Mock；前端守卫不替代后端权限 |

**需求/契约差异：** API-38只启停店铺，没有商家账号状态字段/账号启停接口；原文也区分店铺停用和账号禁用，UI-14账号状态显示“暂无数据”。API-37只编辑店铺资料，不改账号角色/绑定。API-39支持nickname/phone共用keyword；平台订单顾客筛选只支持userId，不能扩为昵称/手机号查询。API-44没有商家数/顾客数，UI-17只展示现有指标。商家/顾客没有独立GET详情，详情来自当前列表安全字段。不新增后端接口、不修改契约，以上等待负责人决定。

## Phase 10 历史追踪（2026-12-10）

负责人已正式接受 Phase 8、Phase 9.1、文档基线同步和原计划 Phase 9 为 PASS，历史条目保留。当前 Phase 10 九页源码/模拟 API 覆盖完成，最终前端 22 文件、417 项通过，build 成功，Chrome/Edge 各 122 项模拟浏览器检查通过。真实隔离环境鉴权失败，业务 SQL/HTTP 联调未执行，整阶段建议 **PARTIAL**；以下测试不替代真实库存事务或资源归属验收，详见 [Phase 10 报告](../../reports/PHASE_10_REPORT.md)。

| 需求与页面 | 本轮实现及接口 | 当前证据与未验收边界 |
| --- | --- | --- |
| USER-01 / UI-08 / TC-01、02 | RegisterView，API-10 仅 phone/nickname/password；固定顾客注册，无角色字段，重复手机号及字段错误，成功返回登录 | accountPages.test.js；双浏览器注册检查；真实注册未执行 |
| USER-02 / UI-01 / TC-03～05 | 保留 LoginView，API-01 三角色默认跳转；顾客 /merchants，注册入口；API-11 复用 useSignOut | login.test.js、原 authentication/useSignOut 回归；模拟锁定、禁用及401；真实登录/退出未执行 |
| USER-03、04 / UI-07 / TC-06 | ProfileView，API-12/13/14；账号/手机号/角色/店铺ID只读，仅昵称及密码可改，改密重新登录 | accountPages.test.js 三角色、请求白名单、互斥/会话竞争；真实改密未执行 |
| PROD-01 / UI-02、10 / TC-07、41 | 保留商品两页，API-02/15/16/34；固定店铺、分类/搜索/分页、售罄、数量、晚响应隔离、匿名下单导登录 | 原 shop.test.js 9项保留，catalog.phase10.test.js；公开数据双店模拟，真实店铺可用性未执行 |
| MERCH-02 / UI-12、13 / TC-41 | 新增公开商家列表/详情，API-33/34，详情依页面表同时调用 API-02/16；路由切店确认，取消保留原店铺和选购 | catalog API/页面、orders.phase10.test.js 切店及竞争；全局确认复用既有 Element Plus，详情/订单确认使用 Phase9 公共 ConfirmDialog |
| ORDER-01 / UI-09 / TC-12～17、43 相关部分 | 保留 CheckoutView/API-06；同店校验、配送/自提、联系人/手机/地址/备注、请求白名单、金额不提交；Store保存本次内容与requestId，网络/500/40912复用，内容改变或40907换号 | orders.phase10.test.js；浏览器网络重试/后端金额/混店阻断为模拟证据；真实防超卖、扣库及幂等事务未执行 |
| ORDER-02、04、05 / UI-03、09 / TC-18～20、23、24 相关部分 | API-23摘要+最多4并发API-24商品历史快照；后端allowedActions、详情同步状态、时间线、模拟成功/失败、取消原因与确认；创建旧单重放仍独立显示API-24金额/动作 | 原orders.test.js保留并适配确认交互，orders.phase10.test.js；不使用当前商品覆盖历史快照，REQ-Q08不适用于此 |
| ORDER-06 / UI-03、09 / TC-21、22 相关部分 | 北京时间展示及结束日次日零点半开筛选；截止后禁止支付，保留后端合法取消动作，每5秒受控拉详情至后端离开待付款，不自行写状态 | 模拟倒计时/网络恢复/409/迟到读测试及浏览器截图；未实测后端60秒扫描、真实库存回补 |

此节补充当前实现追踪，不改下方原始映射、既有决策、历史报告与 DOCX；UI-06/16/17 和 Phase 11～13 不在本轮范围。

项目：基于 Spring Boot + Vue 的蛋糕店订单管理系统（多商家平台）。

历史完整转录来源为《蛋糕店订单管理系统需求说明书_V1.1.docx》（2026-11-24，当时 25 表）。当前根目录实际源文件为[第5组+肖琳+蛋糕店订单管理系统需求说明书.docx](../../第5组+肖琳+蛋糕店订单管理系统需求说明书.docx)，实际修订日期为 2026-11-26；Phase 8 当时只读核对记录为 460 个正文/表格块、24 表，含后续分工和环境文字调整，其五个商家接口、对象、UI-05、状态机和相关验收条目与历史基线一致。不改原文，不以当前文件冒充旧哈希快照。本文件第 1～7 节保留历史追踪，新增实现证据及批准变更以末尾本轮章节为准。

执行环境补充 **ENV-01（2026-11-24 用户确认）**：后续开发与 TC-37 重建使用 Node.js **24.20.0**，覆盖原文的 Node.js 18 执行要求；原始 DOCX 保持原样，仍单独保留其原版本记录。

**第1～7节保留Phase0文档基线及当时状态；追踪覆盖不表示测试通过。后续实际实施状态见第8～15节及对应阶段报告，不以历史“待实现”覆盖最新授权和交付事实。**

**当前状态（Phase 9.1，2026-12-10）**：本轮授权的 API-09/32/42/43/44/45 六个后端接口已实现，后端专项验证通过，**PASS（Codex 建议，待负责人审核）**；REQ-Q08 由负责人明确批准方案 A，API-32/45 店名取当前商家表。实际测试、真实 MySQL、构建、独立 JAR/HTTP 与保护证据见第 15 节和[本轮报告](../../reports/PHASE_9_1_REPORT.md)。UI-06/16/17 仍未实现，原计划 Phase 9～13 未整体完成。第 8～14 节及[Phase 8 最终验收报告](../../reports/PHASE_8_FINAL_ACCEPTANCE.md)保持历史范围，本轮结论仅覆盖六接口后端专项。

## 1. 追踪口径与覆盖

- “原文”保留原有功能表、API 明细、页面表或测试表中直接列出的关系；三处关系存在差异时分别展示。
- “分析映射”仅用于安排开发和回归：由原文 API、页面、操作文字推导关联，未经确认不视为需求变更。阶段分配同样属于计划，须经用户审核；当前只授权 Phase 0。
- 功能→API 保留第 3.2 节原列；API→功能及页面采用第 3.2、5.3、6.1 节显式关系的并集，新增于 API 明细原列之外的关系会标注。反向可按任一编号检索本文件。
- API 与 TC 的“原文编号”映射保留 TC 接口栏直接列出的编号；TC-33、35、37、42 等泛称接口的场景另作分析范围说明，不伪称原文逐一枚举。
- 页面路由中的全角分隔符“／”按标准前导 `/` 展示，原路径段及参数名不变。
- 所有阶段测试最终在 Phase 13 做全量验收；提前安排的测试须随所属阶段实际执行、保存记录，不能以本表代替证据。

| 对象 | 原文总数 | 本文件登记 | 状态 |
| --- | --- | --- | --- |
| 功能 | 20 | 20 / 20，USER 5、MERCH 2、PROD 4、ORDER 7、STAT 2 | 仅需求追踪 |
| API | 45 | API-01～API-45，无缺号 | 仅契约和追踪 |
| 页面 | 17 | UI-01～UI-17，无缺号 | 仅页面规划 |
| 验收场景 | 46 | TC-01～TC-46，无缺号；输入与操作、预期逐字保留 | 未执行 |
| 超时规则 | ORDER-06 | 单列后台任务，关联 API-06、23、24、25 | 无独立触发 API；未实现 |

## 2. 20 项功能正向追踪

本表“原文 API”逐项保留第 3.2 节内容；“页面”综合第 6.1 节和 API 明细。“TC 原列”仅列第 8.2 节需求栏直接点名该功能的场景；跨模块、参数、安全、快照和非功能回归见第 5、6 节。后端阶段和页面阶段均为分析规划，Phase 13 做最终验收。

| 功能编号 | 原文名称 | 原文规则 | 优先级 | 原文 API | 页面追踪（分析汇总） | TC 原列 | 后端 / 页面阶段（计划） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| USER-01 | 顾客注册 | 注册手机号作为 username 与 phone，二者不可自行修改；账号唯一，密码 6～20 位；后端固定角色为 CUSTOMER、状态为启用。 | 高 | API-10 | UI-08 | TC-01、TC-02 | Phase 3 / Phase 10 |
| USER-02 | 登录与退出 | 登录校验密码、禁用与临时锁定；签发 2 小时 JWT。退出使该账号全部已有令牌失效并清除本地状态。 | 高 | API-01、11 | UI-01、所有已登录页面公共退出导航 | TC-03、TC-04、TC-05 | Phase 3 / Phase 10 |
| USER-03 | 个人信息 | 登录后读取本人账号、昵称、手机号与角色；只允许修改本人昵称，不接收 role、status 等敏感字段。 | 中 | API-12、13 | UI-07 | TC-06 | Phase 3 / Phase 10 |
| USER-04 | 修改密码 | 校验原密码和新密码后更新 BCrypt 散列，并使已有令牌失效，要求重新登录。 | 中 | API-14 | UI-07 | TC-06 | Phase 3 / Phase 10 |
| PROD-01 | 商品浏览与详情 | 匿名先选择启用商家，再查询该店启用分类和已上架商品；支持分类、关键字与分页。售罄仍展示，禁止下单。 | 高 | API-02、15、16 | UI-02、UI-10、UI-13 | TC-07、TC-41 | Phase 5 / Phase 10 |
| PROD-02 | 商品管理 | 商家分页查询、详情回显、新增和编辑本店商品；新商品默认下架，归属从登录上下文赋值且不可转店。不同规格独立记录，仅无历史引用商品可删除。 | 高 | API-03、04、05、17、18 | UI-04 | TC-08、TC-09 | Phase 5 / Phase 11 |
| PROD-03 | 上下架与库存 | 商家只对本店商品切换上架状态或按增减量调整库存；本店分类启用才可上架，条件更新防止覆盖与负库存。 | 中 | API-29、30 | UI-04 | TC-10、TC-11 | Phase 5 / Phase 11 |
| PROD-04 | 分类管理 | 商家维护本店分类的名称、排序、启停与删除；名称在本店唯一，不同店可同名。公开只返回所选启用店铺的启用分类。 | 中 | API-19、20、21、22、31 | UI-04、UI-11 | TC-09、TC-10 | Phase 5 / Phase 11 |
| ORDER-01 | 顾客下单 | 用户选择 merchantId、该店具体商品、数量及履约方式；后端校验全部商品属于该商家，计价、扣库、保存主表明细同事务，请求号防重。 | 高 | API-06 | UI-09 | TC-12、TC-13、TC-14、TC-15、TC-16、TC-17、TC-43 | Phase 6 / Phase 10 |
| ORDER-02 | 订单查询 | 用户仅本人、商家仅本店，平台管理员全平台只读；包含商家快照、状态、类型、金额、商品快照和事件时间。 | 高 | API-07、23、24、27、42、43 | UI-03、UI-05、UI-09、UI-16 | TC-18 | Phase 6 / Phase 10、Phase 11、Phase 12 |
| ORDER-03 | 订单状态推进 | 商家先接收本店已支付待接单订单，再开始制作并按配送或自提分支履约；按原状态条件更新，不跳级、回退或更改终态。 | 高 | API-08 | UI-05 | TC-25、TC-26、TC-27、TC-28 | Phase 7 / Phase 11 |
| ORDER-04 | 取消订单 | 用户仅取消本人待付款订单；商家可取消本店待付款、待接单或待制作订单，须填原因；取消与全量回补同事务且只生效一次。 | 高 | API-26、28 | UI-03、UI-05、UI-09 | TC-23、TC-24、TC-27、TC-28 | Phase 7 / Phase 10、Phase 11 |
| ORDER-05 | 模拟支付 | 用户仅支付本人未超时待付款订单；成功进入待接单并记录 pay_time，失败不推进。店铺停用时先取消未付款订单并回补，再返回店铺不可用。 | 高 | API-25 | UI-03、UI-09 | TC-19、TC-20、TC-22 | Phase 7 / Phase 10 |
| ORDER-06 | 未付款超时处理 | 下单后 30 分钟为付款截止点；后台每 60 秒扫描，支付入口主动检查超时；自动取消与回补库存。 | 高 | 无独立前台接口；API-06、23、24、25展示或检查 | UI-03、UI-09 | TC-21、TC-22 | Phase 6、Phase 7 / Phase 10 |
| STAT-01 | 销售额与订单量 | 商家按完成时间、日或月查询本店销售额与完成订单量；平台只读查询全平台或指定商家数据，展示折线图和柱状图。 | 中 | API-09、44 | UI-06、UI-17 | TC-30、TC-31 | Phase 8 / Phase 11、Phase 12 |
| STAT-02 | 热销商品排行 | 商家查看本店已完成明细销量前 10 名；平台查看全平台或指定商家排行。独立规格独立排行，显示商家、销量和销售额。 | 低 | API-32、45 | UI-06、UI-17 | TC-31、TC-32 | Phase 8 / Phase 11、Phase 12 |
| MERCH-01 | 平台商家管理 | 平台创建商家账号并绑定店铺，查询、编辑店铺信息和启停；账号、店铺同事务创建，不开放商家或管理员公开注册。 | 高 | API-35、36、37、38 | UI-14 | TC-39 | Phase 4 / Phase 12 |
| MERCH-02 | 商家浏览与选择 | 公开展示启用店铺名称、简介、联系电话和地址；用户选择店铺后仅浏览该店商品，切换店铺须确认清空当前选购。 | 高 | API-33、34 | UI-12、UI-13 | TC-41 | Phase 4 / Phase 10 |
| USER-05 | 平台用户管理 | 平台分页查询 CUSTOMER 账号并启停，禁止修改角色、明文读取密码或物理删除；商家无平台用户管理权限。 | 中 | API-39、40 | UI-15 | TC-40 | Phase 4 / Phase 12 |
| ORDER-07 | 商家接单 | 商家查看本店待接单订单，接单后进入待制作并写 accept_time；拒单走专用取消接口并填原因、回补库存，平台不代接单。 | 高 | API-41、28 | UI-05 | TC-44 | Phase 7 / Phase 11 |

## 3. 45 项 API 反向追踪与契约

### 3.1 API → 功能 → 页面 → 测试 → 阶段

方法、路径、名称与权限来自第 5.2 节原始清单。功能与页面列保留显式关系并集，并在第 6 节说明差异。API-11 原文页面范围为“所有已登录页面”，以下展开的 UI 编号仅为公共导航集成分析，公开页仅在已登录时显示退出入口。TC-33 为相关参数接口的共性校验，TC-37 为全部 45 项接口及初始化的全量核对，未在每行重复。

| API | 方法与原路径 | 原文名称 / 权限 | 功能关系并集 | 页面关系并集 | TC 原文编号 / 分析补充 | 实现阶段 |
| --- | --- | --- | --- | --- | --- | --- |
| API-01 | POST `/api/auth/login` | 用户登录；匿名 | USER-02 | UI-01 | TC-03、TC-04 | Phase 3 |
| API-02 | GET `/api/products` | 公开商品分页查询；匿名 | PROD-01 | UI-02、UI-13 | TC-07、TC-41 | Phase 5 |
| API-03 | POST `/api/merchant/products` | 新增商品；商家仅本店 | PROD-02 | UI-04 | TC-08、TC-38；分析：TC-35、TC-42 | Phase 5 |
| API-04 | PUT `/api/merchant/products/{id}` | 编辑商品基本信息；商家仅本店 | PROD-02 | UI-04 | TC-08、TC-29、TC-38；分析：TC-35、TC-42、TC-46 | Phase 5 |
| API-05 | DELETE `/api/merchant/products/{id}` | 删除无历史引用商品；商家仅本店 | PROD-02 | UI-04 | TC-09；分析：TC-35、TC-42 | Phase 5 |
| API-06 | POST `/api/orders` | 创建订单；顾客本人 | ORDER-01、ORDER-06 | UI-09 | TC-12、TC-13、TC-14、TC-15、TC-16、TC-17、TC-38、TC-43、TC-45 | Phase 6 |
| API-07 | GET `/api/merchant/orders` | 商家订单分页查询；商家仅本店 | ORDER-02 | UI-05 | TC-18、TC-34；分析：TC-42 | Phase 6 |
| API-08 | PATCH `/api/merchant/orders/{id}/status` | 商家推进订单状态；商家仅本店 | ORDER-03 | UI-05 | TC-25、TC-26、TC-27、TC-28、TC-45；分析：TC-35、TC-42 | Phase 7 |
| API-09 | GET `/api/merchant/stats/sales` | 销售额与订单量统计；商家仅本店 | STAT-01 | UI-06 | TC-30、TC-31、TC-35；分析：TC-42 | Phase 8 |
| API-10 | POST `/api/auth/register` | 顾客注册；匿名 | USER-01 | UI-08 | TC-01、TC-02 | Phase 3 |
| API-11 | POST `/api/auth/logout` | 退出登录；三类已登录角色 | USER-02 | 原文：所有已登录页面；分析：UI-02、UI-03、UI-04、UI-05、UI-06、UI-07、UI-09、UI-10、UI-11、UI-12、UI-13、UI-14、UI-15、UI-16、UI-17 | TC-05 | Phase 3 |
| API-12 | GET `/api/users/me` | 读取本人资料；三类已登录角色 | USER-03 | UI-07 | TC-04、TC-05、TC-06 | Phase 3 |
| API-13 | PATCH `/api/users/me` | 修改本人昵称；三类已登录角色 | USER-03 | UI-07 | TC-06；分析：TC-29 | Phase 3 |
| API-14 | PATCH `/api/users/me/password` | 修改本人密码；三类已登录角色 | USER-04 | UI-07 | TC-06 | Phase 3 |
| API-15 | GET `/api/products/{id}` | 公开商品详情；匿名 | PROD-01 | UI-10 | TC-07 | Phase 5 |
| API-16 | GET `/api/categories` | 公开分类查询；匿名 | PROD-01 | UI-02、UI-13 | TC-07、TC-41 | Phase 5 |
| API-17 | GET `/api/merchant/products` | 后台商品分页查询；商家仅本店 | PROD-02 | UI-04 | TC-08；分析：TC-42 | Phase 5 |
| API-18 | GET `/api/merchant/products/{id}` | 后台商品详情；商家仅本店 | PROD-02 | UI-04 | TC-08；分析：TC-42 | Phase 5 |
| API-19 | GET `/api/merchant/categories` | 后台分类查询；商家仅本店 | PROD-04 | UI-04、UI-11 | TC-10；分析：TC-42 | Phase 5 |
| API-20 | POST `/api/merchant/categories` | 新增分类；商家仅本店 | PROD-04 | UI-11 | TC-10；分析：TC-35、TC-42 | Phase 5 |
| API-21 | PUT `/api/merchant/categories/{id}` | 编辑分类名称与排序；商家仅本店 | PROD-04 | UI-11 | TC-10；分析：TC-35、TC-42 | Phase 5 |
| API-22 | DELETE `/api/merchant/categories/{id}` | 删除空分类；商家仅本店 | PROD-04 | UI-11 | TC-09、TC-10；分析：TC-35、TC-42 | Phase 5 |
| API-23 | GET `/api/orders` | 本人订单分页查询；顾客本人 | ORDER-02、ORDER-06 | UI-03 | TC-18、TC-34 | Phase 6 |
| API-24 | GET `/api/orders/{id}` | 本人订单详情；顾客本人 | ORDER-02、ORDER-06 | UI-03、UI-09 | TC-18、TC-29 | Phase 6 |
| API-25 | POST `/api/orders/{id}/payment` | 本人订单模拟支付；顾客本人 | ORDER-05、ORDER-06 | UI-03、UI-09 | TC-19、TC-20、TC-21、TC-22、TC-25、TC-26、TC-45 | Phase 7 |
| API-26 | POST `/api/orders/{id}/cancel` | 顾客取消本人待付款订单；顾客本人 | ORDER-04 | UI-03、UI-09 | TC-23、TC-24、TC-27 | Phase 7 |
| API-27 | GET `/api/merchant/orders/{id}` | 后台订单详情；商家仅本店 | ORDER-02 | UI-05 | TC-18、TC-29；分析：TC-42 | Phase 6 |
| API-28 | POST `/api/merchant/orders/{id}/cancel` | 商家取消未制作订单；商家仅本店 | ORDER-04、ORDER-07 | UI-05 | TC-23、TC-24、TC-27、TC-28、TC-44；分析：TC-35、TC-42、TC-46 | Phase 7 |
| API-29 | PATCH `/api/merchant/products/{id}/stock` | 商家调整商品库存；商家仅本店 | PROD-03 | UI-04 | TC-11；分析：TC-35、TC-42 | Phase 5 |
| API-30 | PATCH `/api/merchant/products/{id}/status` | 商家商品上下架；商家仅本店 | PROD-03 | UI-04 | TC-10；分析：TC-35、TC-42 | Phase 5 |
| API-31 | PATCH `/api/merchant/categories/{id}/status` | 商家启停分类；商家仅本店 | PROD-04 | UI-11 | TC-10；分析：TC-35、TC-42 | Phase 5 |
| API-32 | GET `/api/merchant/stats/hot-products` | 商品热销前十排行；商家仅本店 | STAT-02 | UI-06 | TC-31、TC-32、TC-35；分析：TC-42 | Phase 8 |
| API-33 | GET `/api/merchants` | 公开商家分页查询；匿名 | MERCH-02 | UI-12 | TC-41 | Phase 4 |
| API-34 | GET `/api/merchants/{id}` | 公开商家详情；匿名 | MERCH-02 | UI-13 | TC-41 | Phase 4 |
| API-35 | GET `/api/admin/merchants` | 平台商家分页查询；平台管理员 | MERCH-01 | UI-14 | TC-39 | Phase 4 |
| API-36 | POST `/api/admin/merchants` | 平台创建商家账号与店铺；平台管理员 | MERCH-01 | UI-14 | TC-39；分析：TC-35 | Phase 4 |
| API-37 | PUT `/api/admin/merchants/{id}` | 平台编辑店铺信息；平台管理员 | MERCH-01 | UI-14 | TC-29、TC-39；分析：TC-35 | Phase 4 |
| API-38 | PATCH `/api/admin/merchants/{id}/status` | 平台启停店铺；平台管理员 | MERCH-01 | UI-14 | TC-39、TC-45；分析：TC-35 | Phase 4 |
| API-39 | GET `/api/admin/users` | 平台用户分页查询；平台管理员 | USER-05 | UI-15 | TC-40 | Phase 4 |
| API-40 | PATCH `/api/admin/users/{id}/status` | 平台启停用户账号；平台管理员 | USER-05 | UI-15 | TC-40；分析：TC-35 | Phase 4 |
| API-41 | POST `/api/merchant/orders/{id}/accept` | 商家接收本店订单；商家仅本店 | ORDER-07 | UI-05 | TC-25、TC-26、TC-44、TC-45；分析：TC-35、TC-42、TC-46 | Phase 7 |
| API-42 | GET `/api/admin/orders` | 平台订单分页只读查询；平台管理员 | ORDER-02 | UI-16 | TC-18、TC-34、TC-46 | Phase 6 |
| API-43 | GET `/api/admin/orders/{id}` | 平台订单详情只读查询；平台管理员 | ORDER-02 | UI-16 | TC-18、TC-46 | Phase 6 |
| API-44 | GET `/api/admin/stats/sales` | 平台销售额与订单量统计；平台管理员 | STAT-01 | UI-17 | TC-46 | Phase 8 |
| API-45 | GET `/api/admin/stats/hot-products` | 平台商品热销排行；平台管理员 | STAT-02 | UI-17 | TC-46 | Phase 8 |

### 3.2 每项原文请求、返回与限制

下列逐项保留第 5.3 节的“对应功能／页面、请求、成功与返回、异常与限制”，避免追踪关系抹平原文差异。对象字段（User、Category、Product、OrderSummary、OrderDetail、Sales、HotProducts、Merchant）、QOrder、PEdit、OCreate 的完整公共契约见[需求基线](REQUIREMENTS_BASELINE.md)及源文第 5.1 节；不得自行补充未声明字段。

HTTP 与业务码共同使用：400/40001 参数，401/40101或40102 认证，403/40301或40302 权限，404/40401～40405 资源，409/40901～40915 业务冲突，423/42301 临时锁定，500/50001 系统故障。具体业务码含义以原文第 3.7 节及每项限制为准，不表示 40901～40915 各接口全部适用。受保护 API 均执行第 5.1、5.4 节身份、数据库当前角色/状态、token_version 和归属校验；每项列出的异常之外仍适用这些公共约定。

#### API-01 用户登录

`POST /api/auth/login`；权限：匿名。

对应功能：USER-02；页面：UI-01。

请求：JSON：username、password 必填。账号为注册手机号；不接收 role。

成功与返回：HTTP 200；data={token,tokenType:"Bearer",expiresAt,user:User}。连续失败第 5 次写 lockedUntil=当前时间+10分钟；锁定期间拒绝登录，期满下一次尝试先清零，成功登录清零。

异常与限制：40101 账号密码错误，40301 禁用，42301 临时锁定。失败计数更新必须并发安全；不存在账号仍返回统一错误。

#### API-02 公开商品分页查询

`GET /api/products`；权限：匿名。

对应功能：PROD-01；页面：UI-02。

请求：Query：merchantId 必填；page、size、categoryId、keyword 可选，categoryId 必须属于所选店铺。

成功与返回：HTTP 200；Product 分页，仅所选可用商家的上架商品及启用分类；售罄可见，无匹配 records=[]。

异常与限制：40001 merchantId 缺失或格式错误；40404 商家不可用；非本店或禁用分类筛选返回空列表。

#### API-03 新增商品

`POST /api/merchant/products`；权限：商家仅本店。

对应功能：PROD-02；页面：UI-04。

请求：JSON：PEdit，另可传 stock，默认 0；不得指定 status。categoryId 必须存在，禁用分类中允许新建下架商品。

成功与返回：HTTP 201；data=Product，status 固定为 0。

异常与限制：40001 参数、金额或库存越界；40403 分类不存在。

#### API-04 编辑商品基本信息

`PUT /api/merchant/products/{id}`；权限：商家仅本店。

对应功能：PROD-02；页面：UI-04。

请求：Path：id；JSON：完整 PEdit；不接收 stock、status。已上架商品改入禁用分类时拒绝，须先下架。

成功与返回：HTTP 200；data=更新后的 Product。仅修改当前商品，不修改订单快照。

异常与限制：40401 商品不存在；40403 分类不存在；40913 分类禁用；40001 参数错误。

#### API-05 删除无历史引用商品

`DELETE /api/merchant/products/{id}`；权限：商家仅本店。

对应功能：PROD-02；页面：UI-04。

请求：Path：id；无请求体。校验所有订单明细，包括已取消订单，均无该商品引用。

成功与返回：HTTP 200；data={id,deleted:true}。删除校验与删除同事务，以外键阻止并发新增引用。

异常与限制：40401 不存在；40910 已有订单引用，提示使用下架；重复删除返回 40401。

#### API-06 创建订单

`POST /api/orders`；权限：顾客本人。

对应功能：ORDER-01、ORDER-06；页面：UI-09。

请求：JSON：OCreate，必须包含所选 merchantId；归属、计价与事务见 BR-01～06。userId、商品价格、金额和状态均由后端确定。

成功与返回：首次成功 HTTP 201，data=OrderDetail，replayed=false，status=0；同 requestId 同内容重放 HTTP 200、replayed=true，返回原订单当前状态。createTime、expireTime 由后端生成。

异常与限制：40404 商家不存在；40915 店铺不可用；40001 混店商品；40401 商品不存在；40902 下架；40903 库存不足；40913 分类禁用；40907 内容冲突；40912 处理中；50001 整单回滚。

#### API-07 商家订单分页查询

`GET /api/merchant/orders`；权限：商家仅本店。

对应功能：ORDER-02；页面：UI-05。

请求：Query：QOrder，另可选 userId；后端强制 merchant_id=当前店铺，客户端不得指定或覆盖 merchantId；全部条件按 AND 组合。

成功与返回：HTTP 200；OrderSummary 分页，仅本店用户订单。

异常与限制：40001 条件或时间错误；用户或平台管理员调用商家接口返回 40302。

#### API-08 商家推进订单状态

`PATCH /api/merchant/orders/{id}/status`；权限：商家仅本店。

对应功能：ORDER-03；页面：UI-05。

请求：Path：本店订单 id；JSON：expectedStatus、status 必填。目标只允许 5、2、6、3，制作须当前已接单为 1；7→1 只能使用 API-41。

成功与返回：HTTP 200；OrderDetail，写 startTime、deliveryTime、readyTime 或 completeTime；更新条件含 id、merchant_id、expectedStatus、合法类型分支。

异常与限制：40402 不存在或非本店；40906 原状态变化、跳级、回退、重复或类型错误；不允许支付、接单或取消动作。

#### API-09 销售额与订单量统计

`GET /api/merchant/stats/sales`；权限：商家仅本店。

对应功能：STAT-01；页面：UI-06。

请求：Query：granularity、startDate、endDate 必填；固定统计当前商家，禁止传入 merchantId 覆盖。日期规则见 STAT-R02、03。

成功与返回：HTTP 200；data=Sales；只统计 complete_time 落在范围内的已完成订单，订单金额按主表独立聚合。

异常与限制：40001 日期错误、倒置、跨度超限、按月但非月初；无数据返回补零序列，不返回 404。

#### API-10 顾客注册

`POST /api/auth/register`；权限：匿名。

对应功能：USER-01；页面：UI-08。

请求：JSON：phone、nickname、password 必填；后端设置 username=phone、role=CUSTOMER、status=1，不接收权限字段。

成功与返回：HTTP 201；data=User，不自动登录、不返回密码散列。

异常与限制：40901 手机号或账号重复；40001 格式错误；40302 尝试传入 role、status 等敏感字段。

#### API-11 退出登录

`POST /api/auth/logout`；权限：三类已登录角色。

对应功能：USER-02；页面：所有已登录页面。

请求：无请求体；从 JWT 取当前用户，原子递增其 token_version。

成功与返回：HTTP 200；data=null。该账号所有已有 JWT 同时失效；前端清除 Pinia 与本地令牌并回登录页。

异常与限制：40102 登录已失效；前端即使收到 401 也清除本地状态。

#### API-12 读取本人资料

`GET /api/users/me`；权限：三类已登录角色。

对应功能：USER-03；页面：UI-07。

请求：无参数；不接收其他用户 ID。

成功与返回：HTTP 200；data=User，仅当前账号。

异常与限制：40102 未登录；40301 账号禁用。

#### API-13 修改本人昵称

`PATCH /api/users/me`；权限：三类已登录角色。

对应功能：USER-03；页面：UI-07。

请求：JSON：nickname 必填，1～30 字符；手机号、账号、角色和状态均只读。

成功与返回：HTTP 200；data=更新后的 User。

异常与限制：40001 昵称格式错误；40302 修改受保护字段。

#### API-14 修改本人密码

`PATCH /api/users/me/password`；权限：三类已登录角色。

对应功能：USER-04；页面：UI-07。

请求：JSON：oldPassword、newPassword 必填；6～20 位可见非空白字符，新旧密码不同。

成功与返回：HTTP 200；data=null。原密码验证、写新 BCrypt 散列、token_version 加 1 同事务；完成后重新登录。

异常与限制：40101 原密码错误；40001 新密码格式错误或与原密码相同；不返回新令牌。

#### API-15 公开商品详情

`GET /api/products/{id}`；权限：匿名。

对应功能：PROD-01；页面：UI-10。

请求：Path：id。

成功与返回：HTTP 200；data=Product，展示名称、规格、单价、库存、图片与描述。

异常与限制：40401 商品不存在、下架或分类禁用；40404 所属店铺不可用，不泄露后台商品。

#### API-16 公开分类查询

`GET /api/categories`；权限：匿名。

对应功能：PROD-01；页面：UI-02。

请求：Query：merchantId 必填，必须指向可用店铺。

成功与返回：HTTP 200；data=Category 数组，仅启用分类，按 sort、id 升序；无数据 []。

异常与限制：40001 缺少或非法 merchantId；40404 店铺不可用；本店无启用分类返回 []。

#### API-17 后台商品分页查询

`GET /api/merchant/products`；权限：商家仅本店。

对应功能：PROD-02；页面：UI-04。

请求：Query：page、size、categoryId、keyword、status 可选；后端固定本店，categoryId 只能本店，不收客户端 merchantId。可查本店下架商品。

成功与返回：HTTP 200；data=Product 分页，含真实当前库存与上下架状态。

异常与限制：40001 参数错误。

#### API-18 后台商品详情

`GET /api/merchant/products/{id}`；权限：商家仅本店。

对应功能：PROD-02；页面：UI-04。

请求：Path：id。

成功与返回：HTTP 200；data=Product，用于编辑回显与库存刷新，可查下架商品。

异常与限制：40401 商品不存在或非本店。

#### API-19 后台分类查询

`GET /api/merchant/categories`；权限：商家仅本店。

对应功能：PROD-04；页面：UI-11、04。

请求：Query：status（0/1）可选；仅返回当前店铺完整分类数组，不收 merchantId。

成功与返回：HTTP 200；data=Category 数组，含启用与禁用记录；供分类管理与商品编辑选择。

异常与限制：40001 状态错误。

#### API-20 新增分类

`POST /api/merchant/categories`；权限：商家仅本店。

对应功能：PROD-04；页面：UI-11。

请求：JSON：name 必填；sort 可选，默认 0，非负整数；status 固定为 1。

成功与返回：HTTP 201；data=Category。

异常与限制：40001 参数错误；40901 分类名称重复，msg 明确为“分类名称已存在”。

#### API-21 编辑分类名称与排序

`PUT /api/merchant/categories/{id}`；权限：商家仅本店。

对应功能：PROD-04；页面：UI-11。

请求：Path：id；JSON：name、sort 均必填；不接收 status。

成功与返回：HTTP 200；data=Category。

异常与限制：40403 分类不存在或非本店；40901 本店分类名称重复；40001 参数错误。

#### API-22 删除空分类

`DELETE /api/merchant/categories/{id}`；权限：商家仅本店。

对应功能：PROD-04；页面：UI-11。

请求：Path：本店分类 id；仅本分类下无任何商品时可删，无请求体。

成功与返回：HTTP 200；data={id,deleted:true}。

异常与限制：40403 不存在；40909 分类仍有商品；外键与事务保证并发安全。

#### API-23 本人订单分页查询

`GET /api/orders`；权限：顾客本人。

对应功能：ORDER-02、ORDER-06；页面：UI-03。

请求：Query：QOrder；不允许 userId，后端强制加当前 user_id 条件。

成功与返回：HTTP 200；data=OrderSummary 分页；返回服务器计算的状态、截止时间和 allowedActions。

异常与限制：40001 筛选错误；40302 商家与平台管理员应使用各自订单查询接口。

#### API-24 本人订单详情

`GET /api/orders/{id}`；权限：顾客本人。

对应功能：ORDER-02、ORDER-06；页面：UI-03、09。

请求：Path：id；必须关联当前登录顾客。

成功与返回：HTTP 200；data=OrderDetail，明细使用全部下单快照。

异常与限制：40402 订单不存在或非本人；不可通过修改 URL 越权。

#### API-25 本人订单模拟支付

`POST /api/orders/{id}/payment`；权限：顾客本人。

对应功能：ORDER-05、ORDER-06；页面：UI-03、09。

请求：Path：id；JSON：result 必填，success 或 fail，不接收金额。必须未超时、status=0，详见 PAY-01～04。

成功与返回：result=success 合法时 HTTP 200、OrderDetail，status=7 并写 payTime；等待本店商家接单。result=fail 返回 40914，订单不变。

异常与限制：40402 不存在或非本人；40904 已支付；40908 超时；40915 店铺不可用，后二者先提交取消及回补；40906 状态禁止；40914 模拟失败。

#### API-26 顾客取消本人待付款订单

`POST /api/orders/{id}/cancel`；权限：顾客本人。

对应功能：ORDER-04；页面：UI-03、09。

请求：Path：id；JSON：reason 必填，1～200 字符；只允许当前状态 0。

成功与返回：HTTP 200；data=OrderDetail，status=4；取消时间、原因和全部库存回补同事务。

异常与限制：40402 不存在或非本人；40905 已取消；40906 已支付或其他不允许状态；不再次回补。

#### API-27 后台订单详情

`GET /api/merchant/orders/{id}`；权限：商家仅本店。

对应功能：ORDER-02；页面：UI-05。

请求：Path：id。

成功与返回：HTTP 200；data=OrderDetail，含 userId、商品快照、地址与全生命周期时间。

异常与限制：40402 订单不存在或非本店。

#### API-28 商家取消未制作订单

`POST /api/merchant/orders/{id}/cancel`；权限：商家仅本店。

对应功能：ORDER-04；页面：UI-05。

请求：Path：本店订单 id；JSON：reason 必填，1～200 字符；仅状态 0、7 或 1，状态 7 表示拒单。

成功与返回：HTTP 200；data=OrderDetail，status=4，回补全部库存；原 payTime 保留，已模拟支付款项仅作废。

异常与限制：40402 不存在或非本店；40905 已取消；40906 制作中及之后不得取消；平台管理员不能调用此接口。

#### API-29 商家调整商品库存

`PATCH /api/merchant/products/{id}/stock`；权限：商家仅本店。

对应功能：PROD-03；页面：UI-04。

请求：Path：id；JSON：delta、expectedStock 必填。delta 为非零整数，expectedStock 为非负整数，stock+delta 结果须在 INT 非负范围；不得直接覆盖 stock。

成功与返回：HTTP 200；data={id,stock,updateTime}，条件更新必须匹配当前库存；与扣减、回补并发时以数据库结果为准。

异常与限制：40401 不存在；40911 当前库存已变化；40001 调整后负数、超限或 delta=0。

#### API-30 商家商品上下架

`PATCH /api/merchant/products/{id}/status`；权限：商家仅本店。

对应功能：PROD-03；页面：UI-04。

请求：Path：id；JSON：status（0/1）必填；上架须分类启用。库存 0 允许上架，但前台显示售罄且禁止下单。

成功与返回：HTTP 200；data=Product。重复设置同一展示状态返回当前对象且不改 updateTime；此规则不适用于订单状态。

异常与限制：40401 不存在；40913 分类禁用；40001 状态非法。

#### API-31 商家启停分类

`PATCH /api/merchant/categories/{id}/status`；权限：商家仅本店。

对应功能：PROD-04；页面：UI-11。

请求：Path：id；JSON：status（0/1）必填；禁用前须无上架商品，检查与更新同事务，和商品上架使用相同分类锁。

成功与返回：HTTP 200；data=Category；重复设置当前分类状态返回当前对象且不改 updateTime。

异常与限制：40403 不存在；40909 分类仍有上架商品；40001 参数错误。

#### API-32 商品热销前十排行

`GET /api/merchant/stats/hot-products`；权限：商家仅本店。

对应功能：STAT-02；页面：UI-06。

请求：Query：startDate、endDate 必填，半开区间最多 366 天；固定本店，禁止用 merchantId 覆盖；固定前 10 名。

成功与返回：HTTP 200；data=HotProducts；仅已完成明细按 productId 聚合，销量和金额及标签规则见 3.6。

异常与限制：40001 日期或范围错误；无数据 items=[]；顾客访问 40302。

#### API-33 公开商家分页查询

`GET /api/merchants`；权限：匿名。

对应功能：MERCH-02；页面：UI-12。

请求：Query：page、size、keyword（店铺名≤60）可选。

成功与返回：Merchant 分页，仅店铺 status=1 且商家账号启用；按 id 降序，无匹配为空。

异常与限制：40001 参数错误；不公开停用店铺或账号信息。

#### API-34 公开商家详情

`GET /api/merchants/{id}`；权限：匿名。

对应功能：MERCH-02；页面：UI-13。

请求：Path：商家 id。

成功与返回：Merchant，展示店名、电话、地址和简介；商品及分类分别用 API-02、16 并传该 id。

异常与限制：40404 商家不存在、停用或账号禁用。

#### API-35 平台商家分页查询

`GET /api/admin/merchants`；权限：平台管理员。

对应功能：MERCH-01；页面：UI-14。

请求：Query：page、size、keyword、status（0/1）可选。

成功与返回：Merchant 分页，含停用店铺及绑定账号信息，用于列表与编辑回显。

异常与限制：40001 筛选错误；MERCHANT、CUSTOMER 调用 40302。

#### API-36 平台创建商家账号与店铺

`POST /api/admin/merchants`；权限：平台管理员。

对应功能：MERCH-01；页面：UI-14。

请求：JSON：accountPhone、nickname、password、name、phone、address 必填，description 可空；沿用手机号、密码及长度约束。拒绝 role、userId、status。

成功与返回：HTTP 201；Merchant。一个事务创建 username=accountPhone、role=MERCHANT、status=1 的账号和启用店铺；密码散列，不返回密码，不转换已有用户角色。

异常与限制：40901 账号手机号已使用；40001 参数错误；任一步失败账号和店铺均回滚。

#### API-37 平台编辑店铺信息

`PUT /api/admin/merchants/{id}`；权限：平台管理员。

对应功能：MERCH-01；页面：UI-14。

请求：Path：id；JSON：name（1～60）、phone、address（1～120）必填，description≤500 可空；不收 userId、role、status 或账号手机号。

成功与返回：Merchant；只更新店铺信息，保持账号绑定及历史订单 merchant_name 快照。

异常与限制：40404 不存在；40001 字段错误；40302 尝试换绑或提权。

#### API-38 平台启停店铺

`PATCH /api/admin/merchants/{id}/status`；权限：平台管理员。

对应功能：MERCH-01；页面：UI-14。

请求：Path：id；JSON：status（0/1）必填。

成功与返回：Merchant；停用后隐藏公开入口、阻止新单，不改写历史订单；已支付订单仍由本店商家履约。重复设置同值返回当前对象。

异常与限制：40404 不存在；40001 状态错误；停用不物理删除账号、商品或订单。

#### API-39 平台用户分页查询

`GET /api/admin/users`；权限：平台管理员。

对应功能：USER-05；页面：UI-15。

请求：Query：page、size、keyword、status 可选；后端固定 role=CUSTOMER，不接收 role 筛选。

成功与返回：User 分页，只含用户账号；昵称或手机号按关键字查询，不返回密码等内部字段。

异常与限制：40001 参数错误；其他角色调用 40302。

#### API-40 平台启停用户账号

`PATCH /api/admin/users/{id}/status`；权限：平台管理员。

对应功能：USER-05；页面：UI-15。

请求：Path：CUSTOMER 用户 id；JSON：status（0/1）必填。

成功与返回：User；变更状态并递增 token_version 同事务，旧令牌失效，启用后须重新登录；历史订单不删除。

异常与限制：40405 用户不存在或不是 CUSTOMER；40001 状态错误；禁止管理 ADMIN、MERCHANT 或变更角色。

#### API-41 商家接收本店订单

`POST /api/merchant/orders/{id}/accept`；权限：商家仅本店。

对应功能：ORDER-07；页面：UI-05。

请求：Path：本店订单 id；JSON：expectedStatus 必填且为 7。

成功与返回：OrderDetail；条件 id、merchant_id、status=7，原子变为 1 并写 acceptTime，不再扣库。店铺已停用时仍可处理此前已支付订单。

异常与限制：40402 不存在或非本店；40906 非待接单或重复接单；不写重复时间、不产生二次扣库。

#### API-42 平台订单分页只读查询

`GET /api/admin/orders`；权限：平台管理员。

对应功能：ORDER-02；页面：UI-16。

请求：Query：QOrder，merchantId、userId 可选。

成功与返回：OrderSummary 分页，按商家或用户筛选，不提供接单、取消或履约按钮，allowedActions=[]。

异常与限制：40001 筛选错误；其他角色调用 40302。

#### API-43 平台订单详情只读查询

`GET /api/admin/orders/{id}`；权限：平台管理员。

对应功能：ORDER-02；页面：UI-16。

请求：Path：id。

成功与返回：OrderDetail，含商家与商品快照、顾客联系信息和事件时间；allowedActions=[]。

异常与限制：40402 订单不存在；不提供任何订单写操作。

#### API-44 平台销售额与订单量统计

`GET /api/admin/stats/sales`；权限：平台管理员。

对应功能：STAT-01；页面：UI-17。

请求：Query：granularity、startDate、endDate 必填，merchantId 可选。

成功与返回：Sales；不传 merchantId 为全平台，传值按该店过滤，含停用店历史；完成时间、补零规则同 API-09。

异常与限制：40001 参数或范围错误；40404 指定商家不存在，停用商家可查。

#### API-45 平台商品热销排行

`GET /api/admin/stats/hot-products`；权限：平台管理员。

对应功能：STAT-02；页面：UI-17。

请求：Query：startDate、endDate 必填，merchantId 可选。

成功与返回：HotProducts；全平台或指定商家已完成明细前 10 名，每项含商家标识和快照；口径同 API-32。

异常与限制：40001 参数或范围错误；40404 指定商家不存在；无数据 items=[]。

## 4. 17 个页面反向追踪

原文第 6.1 节的页面交互、功能/API 关系保留如下；角色限制为按第 2.2、5.1 节汇总的分析。公共 API-11 由所有已登录页面导航承接，未擅自在每个原文页面 API 列中追加。每页分析回归场景来自其原文 API 与对应 TC，UI-01～17 全部还需执行 TC-36。Phase 9 只形成视觉和公共组件体系，不在该阶段冒称 17 页完成。

| 页面 | 路由 | 所属角色 / 权限限制 | 原文页面功能与操作 | 原文功能/API关系 | 分析回归 TC | 页面阶段 |
| --- | --- | --- | --- | --- | --- | --- |
| UI-01 登录页 | `/login` | 匿名；三类角色共用登录 | 三类角色共用登录，成功后 ADMIN 进入平台商家管理、MERCHANT 进入本店订单、CUSTOMER 进入商家列表；不提供角色提权选择。 | USER-02；API-01 | TC-03、TC-04、TC-36 | Phase 10 |
| UI-02 本店商品页 | `/shop/:merchantId` | 匿名及三类角色公开只读 | 先展示所选店铺名称、电话与地址，再筛选本店分类、商品和规格；售罄禁用下单，切换店铺须确认清空当前选购。 | PROD-01；API-02、16 | TC-05、TC-07、TC-36、TC-41 | Phase 10 |
| UI-03 我的订单页 | `/orders/mine` | CUSTOMER，仅本人 | 仅本人订单，显示所属商家快照；按状态、类型和日期筛选。待付款可模拟支付、取消，支付后显示“待商家接单”，已支付无用户取消按钮。 | ORDER-02、04、05、06；API-23、24、25、26 | TC-05、TC-18、TC-19、TC-20、TC-21、TC-22、TC-23、TC-24、TC-25、TC-26、TC-27、TC-29、TC-34、TC-36、TC-45 | Phase 10 |
| UI-04 商家商品管理 | `/merchant/products` | MERCHANT，仅本店 | 仅本店商品查询、分页、编辑、删除、上下架和库存调整；分类选择只列本店，merchantId 只读，保留库存增减量和历史引用保护。 | PROD-02、03、04；API-03、04、05、17、18、19、29、30 | TC-05、TC-08、TC-09、TC-10、TC-11、TC-29、TC-35、TC-36、TC-38、TC-42、TC-46 | Phase 11 |
| UI-05 商家订单管理 | `/merchant/orders` | MERCHANT，仅本店 | 仅本店订单和详情；待接单显示接单、拒单，接单后才可开始制作，再配送或备妥、完成。写操作二次确认，拒单取消必填原因，自提核对订单号与电话。 | ORDER-02、03、04、07；API-07、08、27、28、41 | TC-05、TC-18、TC-23、TC-24、TC-25、TC-26、TC-27、TC-28、TC-29、TC-34、TC-35、TC-36、TC-42、TC-44、TC-45、TC-46 | Phase 11 |
| UI-06 商家数据统计 | `/merchant/dashboard` | MERCHANT，仅本店 | 按日/月和完成时间查询本店销售额、订单量及前 10 名商品；不提供切换至他店的数据入口，无数据补零。 | STAT-01、02；API-09、32 | TC-05、TC-30、TC-31、TC-32、TC-35、TC-36、TC-42 | Phase 11 |
| UI-07 个人中心 | `/profile` | ADMIN / MERCHANT / CUSTOMER，仅本人 | 三类角色只修改本人昵称；账号和手机号只读。密码修改需原密码与新密码确认，成功重新登录；商家额外显示只读绑定店铺。 | USER-03、04；API-12、13、14 | TC-04、TC-05、TC-06、TC-29、TC-36 | Phase 10 |
| UI-08 注册页 | `/register` | 匿名；仅注册为 CUSTOMER | 仅用户注册：手机号、昵称、密码及确认；不提供管理员或商家角色选择，提示商家账号由平台创建，成功跳登录。 | USER-01；API-10 | TC-01、TC-02、TC-36 | Phase 10 |
| UI-09 订单确认页 | `/checkout` | CUSTOMER，仅本人 | 显示唯一所选商家、规格数量、履约方式与联系信息；检测跨店商品并阻止提交。请求带 merchantId 和 requestId，成功采用后端金额，结果可支付或取消。 | ORDER-01、02、04、05、06；API-06、24、25、26 | TC-05、TC-12、TC-13、TC-14、TC-15、TC-16、TC-17、TC-18、TC-19、TC-20、TC-21、TC-22、TC-23、TC-24、TC-25、TC-26、TC-27、TC-29、TC-36、TC-38、TC-43、TC-45 | Phase 10 |
| UI-10 商品详情页 | `/shop/products/:id` | 匿名及三类角色公开只读 | 展示商品所属商家、规格、价格、库存及详情；携带该店归属进入确认页，匿名先登录，店铺停用或商品不可见时友好返回商家列表。 | PROD-01；API-15 | TC-05、TC-07、TC-36 | Phase 10 |
| UI-11 商家分类管理 | `/merchant/categories` | MERCHANT，仅本店 | 仅本店分类列表、新增、名称排序编辑、启停与删除；同店名称唯一，不同店可同名，约束失败显示具体提示。 | PROD-04；API-19、20、21、22、31 | TC-05、TC-09、TC-10、TC-35、TC-36、TC-42 | Phase 11 |
| UI-12 商家列表 | `/merchants` | 匿名及三类角色公开只读 | 展示启用店铺名称、简介与搜索分页，选择一家店进入店铺详情；不显示停用商家。 | MERCH-02；API-33 | TC-05、TC-36、TC-41 | Phase 10 |
| UI-13 店铺详情 | `/merchants/:id` | 匿名及三类角色公开只读 | 展示店名、电话、地址、简介；进入本店商品页，商品查询固定携带该 merchantId；不可用店铺提示并返回列表。 | MERCH-02、PROD-01；API-34、02、16 | TC-05、TC-07、TC-36、TC-41 | Phase 10 |
| UI-14 平台商家管理 | `/admin/merchants` | ADMIN | 查询商家与绑定账号，创建商家账号和店铺、编辑店铺信息、启停确认；不删除店铺、不代操作商品订单。 | MERCH-01；API-35、36、37、38 | TC-05、TC-29、TC-35、TC-36、TC-39、TC-45 | Phase 12 |
| UI-15 平台用户管理 | `/admin/users` | ADMIN | 分页筛选用户昵称、手机号及启用状态，确认启停；不显示密码、不改角色、不删除历史订单。 | USER-05；API-39、40 | TC-05、TC-35、TC-36、TC-40 | Phase 12 |
| UI-16 平台订单查看 | `/admin/orders` | ADMIN | 全平台订单按商家、用户和状态筛选，只读详情含接单时间；不出现支付、接单、取消或履约按钮。 | ORDER-02；API-42、43 | TC-05、TC-18、TC-34、TC-36、TC-46 | Phase 12 |
| UI-17 平台数据统计 | `/admin/dashboard` | ADMIN | 查看全平台或指定商家的销售额、订单量和热销排行；沿用完成时间和补零规则，店铺停用不丢历史统计。 | STAT-01、02；API-44、45 | TC-05、TC-36、TC-46 | Phase 12 |

## 5. 46 个验收场景原文及反向映射

“原文需求／规则”“原文接口或页面”“输入与操作”“预期结果”逐项保留源文第 8.2 节。源文把输入条件和执行操作合并在同一列，本表保留这一表达；未自行补造测试数据或把场景执行为事实。分析映射用于补齐回归范围，具体测试脚本、实际结果和证据留待开发阶段。所有场景当前状态均为 **未执行**。

| TC | 原文需求 / 规则 | 原文接口或页面 | 原文输入与操作 | 原文预期结果 |
| --- | --- | --- | --- | --- |
| TC-01 | USER-01 | API-10 | 使用新手机号正常注册。 | 仅生成 CUSTOMER；密码为散列；同号再注册 40901。 |
| TC-02 | USER-01；权限 | API-10 | 公开注册附带 role=ADMIN、role=MERCHANT、merchantId 或 status。 | 40302 拒绝，无新增管理员、商家账号或越权用户。 |
| TC-03 | USER-02 | API-01 | 错误账号密码、连续失败5次、锁定期再登录及期满重试。 | 错误统一40101；第五次锁10分钟；期满可重试，成功清零。 |
| TC-04 | USER-02；权限 | API-01、12 | 禁用账号登录；已有JWT后禁用账号；篡改、过期JWT。 | 禁用40301；过期或篡改40102，保护请求不执行。 |
| TC-05 | USER-02 | API-11、12 | 同账号两次登录，退出其中一次后重用两个旧JWT。 | 退出成功，两个旧令牌均失效，本地登录态清除。 |
| TC-06 | USER-03、USER-04 | API-12、13、14 | 改昵称；尝试改角色；错误原密码及正确修改密码。 | 只改本人昵称；敏感字段拒绝；错误原密码40101；成功后旧JWT失效。 |
| TC-07 | PROD-01 | API-02、15、16 | 先选择店铺，匿名筛选本店分类、商品详情，查看下架或售罄商品。 | 只见所选可用店铺上架商品和启用分类；售罄不可下单，下架 40401，停用店铺 40404。 |
| TC-08 | PROD-02；规格 | API-03、04、17、18 | 商家在本店建立同名 6 寸、8 寸两商品并编辑；尝试使用他店分类。 | 独立 ID、价格、库存；默认下架、普通编辑不覆盖库存；他店分类 40403，不保存。 |
| TC-09 | PROD-02、PROD-04 | API-05、22 | 删除空分类与无引用商品；再删除有商品分类与有明细商品。 | 前者成功；后者40909或40910，历史订单明细保留。 |
| TC-10 | PROD-03、PROD-04 | API-19～22、30、31 | 商家维护本店分类，测同店重名、不同店同名、分类停用及上架。 | 同店重名 40901、不同店同名允许；有上架商品不能停用，禁用分类不可上架。 |
| TC-11 | PROD-03；BR-09 | API-29 | 增减库存；两窗口用同一旧expectedStock调整；尝试调成负数。 | 第一次合法更新，旧值40911；负数40001，无覆盖或负库存。 |
| TC-12 | ORDER-01；BR-01～03 | API-06 | 选一家商家，提交其两个商品的配送订单，另测篡改金额字段。 | 合法请求按数据库价格计价；额外金额字段拒绝；订单明细库存同事务。 |
| TC-13 | ORDER-01；BR-01 | API-06 | 同商品重复行合并；数量0、100、缺联系人、配送无地址或自提带地址。 | 合并后1～99；非法参数40001，数据库无订单、明细或扣库。 |
| TC-14 | ORDER-01；BR-04 | API-06 | 多商品中最后一个库存不足，另测商品已删除或下架。 | 整单失败并回滚先前扣减；指出不足商品；无部分订单。 |
| TC-15 | ORDER-01；BR-04 | API-06 | 库存1，两顾客同时各买1。 | 仅一笔成功，另一笔不足；最终库存0，无超卖。 |
| TC-16 | ORDER-01；BR-05、06 | API-06 | 同用户同requestId同内容并发、网络超时后重试；再换内容同号。 | 至多一单一扣，重复返回原单；不同内容40907；处理中复用原号。 |
| TC-17 | ORDER-01；BR-03、11 | API-06 | 扣库后或保存第二条明细前注入数据库失败。 | 主表、所有明细、全部库存回滚；同请求号可重新尝试。 |
| TC-18 | ORDER-02；权限 | API-07、23、24、27、42、43 | 用户查本人和他人订单；商家查本店和他店订单；平台只读查询全平台。 | 用户仅本人、商家仅本店；非归属统一 40402；平台全平台可读且 allowedActions=[]，无订单写权限。 |
| TC-19 | ORDER-05；PAY-01 | API-25 | 本人未超时待付款模拟成功后重复支付。 | 第一次 0→7、payTime 仅写一次，acceptTime 为空；重复 40904，不重复扣库。 |
| TC-20 | ORDER-05；PAY-02 | API-25 | 本人待付款传result=fail；他人或匿名调用支付。 | 模拟失败40914状态时间不变；他人40402，匿名40102。 |
| TC-21 | ORDER-06 | API-25；超时任务 | 数据库时间等于或晚于expireTime时支付；重复运行超时扫描。 | 支付不成功；提交取消与全量回补，仅一次；扫描正常时延后≤60秒。 |
| TC-22 | ORDER-05、ORDER-06；BR-08 | API-25；超时任务 | 在截止点附近并发支付与超时取消。 | 只一个分支成功；不存在已支付又已回补的非取消订单。 |
| TC-23 | ORDER-04；BR-07 | API-26、28 | 用户取消本人待付款；商家拒绝待接单及取消待制作；用户试取消已支付。 | 商家限本店，合法取消全量回补并保留支付和已发生接单时间；用户已支付取消 40906。 |
| TC-24 | ORDER-04；BR-07、08 | API-26、28 | 并发重复取消；回补第2商品前注入故障。 | 仅一个取消生效且一回补；故障则状态与全部库存一起回滚。 |
| TC-25 | ORDER-03 | API-25、41、08 | 用户选店，配送订单按 0→7→1→5→2→3，商家先接单再制作。 | 支付、接单、制作、配送与完成时间正确；制作后不可取消，完成后统计可见。 |
| TC-26 | ORDER-03 | API-25、41、08 | 自提订单按 0→7→1→5→6→3，尝试未接单直接制作或 5→2。 | 自提备妥、核对交付后完成；错误配送分支40906。 |
| TC-27 | ORDER-03、ORDER-04 | API-08、26、28 | 尝试0→3、5→1、重复推进、对3或4变更及回补。 | 全部40906或40905；事件时间、金额和库存不被重写。 |
| TC-28 | ORDER-03、ORDER-04；BR-08 | API-08、28 | 本店已接单待制作订单同时收到开始制作与商家取消。 | 仅一个提交；若制作先成功则取消失败，若取消先成功则制作失败。 |
| TC-29 | 规格；DATA-07 | API-37、04、24、27 | 下单后改店铺名、商品名称、规格、价格及用户昵称。 | 历史商家、商品与联系快照及金额保持，归属不转移。 |
| TC-30 | STAT-01；STAT-R01～03 | API-09 | 构造创建、支付、完成时间跨日跨月订单，混入取消及未完成。 | 仅完成时间计入；起点含、终点不含；订单不因多明细重复计数。 |
| TC-31 | STAT-01、STAT-02；STAT-R04 | API-09、32 | 查询全无数据与中间缺失日期的范围。 | 汇总为0.00与0；日/月序列补零；排行为空数组。 |
| TC-32 | STAT-02；STAT-R05 | API-32 | 超过10种商品、同销量并列、独立规格、下架及改名商品。 | 按销量、明细额、ID稳定排序取10；读最新完成快照标签，不丢下架历史。 |
| TC-33 | 参数；异常处理 | 全部相关接口 | 缺字段、非法枚举、超长、错误日期、反向范围、统计超过366天。 | 40001及字段提示；不泄露SQL，不写脏数据。 |
| TC-34 | NFR-01 | API-07、23、42 | 1 万订单覆盖至少两家商家，平台查全量、商家查本店、用户查本人；记录配置和查询条件并逐项计时。 | 各常规分页与筛选响应≤2秒，保存原始计时记录；商家和用户响应不含越权数据。 |
| TC-35 | NFR-02；权限 | 后台写接口与API-09、32 | 用户直调平台与商家接口，商家直调平台接口；关键字含 SQL、HTML、通配符。 | 角色不符 40302；商家接口强制本店；参数绑定、字面搜索，页面不执行输入脚本。 |
| TC-36 | NFR-04、05；界面 | UI-01～17 | 两浏览器、两分辨率检查表单、确认、加载、错误与空状态。 | 无错位遮挡；收到响应1秒内反馈；跳登录和错误恢复正确。 |
| TC-37 | NFR-06、07；DATA-01 | 全部接口与初始化 | 按README重建数据库、分别启动前后端并核对Knife4j。 | 六张表及商家归属约束、索引完整；45 项接口与实现一致，测试记录可追溯。 |
| TC-38 | 金额；DATA-02 | API-03、04、06 | 单价多于2位小数、单行或订单总额超过DECIMAL上限。 | 40001拒绝，不静默舍入或溢出；无库存扣减、无半笔订单。 |
| TC-39 | MERCH-01；DATA-08 | API-35～38；UI-14 | 平台新建商家及店铺，另测重复账号、创建中故障、编辑与停用。 | 仅 ADMIN 允许；账号为 MERCHANT 且一店一号；失败全回滚；改名不改历史快照，停用不删除数据。 |
| TC-40 | USER-05；权限 | API-39、40；UI-15 | 平台查询并停用、启用用户，旧 JWT 重试；尝试修改 ADMIN、MERCHANT 或角色。 | 仅 CUSTOMER 可管理；禁用保护请求失败，恢复后须重新登录；旧令牌失效，历史订单保留。 |
| TC-41 | MERCH-02；PROD-01 | API-33、34、02、16；UI-12、13 | 准备 A、B 两家商家，选 A 浏览分类商品，再停用 B。 | A 页面仅显示 A 商品；停用 B 不公开展示，直接详情 40404；有清晰店铺名称、地址与电话。 |
| TC-42 | 商家隔离；BR-12 | 商家商品、分类、订单、统计接口 | A 商家用 B 的商品、分类、订单 ID 查询或写入，并尝试传 merchantId=B。 | 非归属资源统一 404；伪造归属拒绝且不写入，统计只含 A；B 数据和库存保持。 |
| TC-43 | ORDER-01；BR-01、03、05 | API-06；UI-09 | 同单混入 A、B 商品，或 merchantId=A 但全为 B 商品；同请求号换店重试。 | 混店 40001、无订单无扣库；同号换店 40907，不复用原单为新店下单。 |
| TC-44 | ORDER-07；BR-07、08 | API-41、28；UI-05 | 本店待接单 7 接单到 1、重复接单；另单拒单、接单和取消并发。 | 接单时间一次、无二次扣库；重复 40906；拒单全量回补且保留 payTime，竞争只一方提交。 |
| TC-45 | BR-12；PAY-01 | API-38、06、25、41、08 | 停用商家后新下单；原未付款订单支付；原已支付订单接单与履约。 | 新单 40915 不扣库；未付款先取消回补再报错；已支付由本店正常接单或拒单、履约，历史保留。 |
| TC-46 | 平台权限；STAT-R07 | API-42～45；UI-16、17 | 平台按 A/B 商家查订单统计；尝试调用商家接单、改商品、取消订单接口。 | 全平台及按店只读口径正确，含停用店历史；平台经营写请求 40302，订单 actions 为空。 |

### 5.1 TC → 功能 / API / UI / 阶段分析

本表是分析映射；原文映射仍以上表为准。通过 API 测试身份或越权边界时，关联的页面只表示后续 UI 回归点，不能据此声明该 TC 已直接测过页面。TC-33 仅针对“全部相关接口”；TC-37 明确覆盖全部接口与初始化；TC-36 明确覆盖全部页面。

“首测 / 回归阶段”包含分项准备与回归范围；完整场景须等待全部依赖具备后才能执行，不能在最早关联阶段就记为整项通过。例如 TC-29 的完整历史快照场景依赖到 Phase 6，TC-45 的完整停店支付/履约场景依赖到 Phase 7；页面回归另随 Phase 10～12 执行，最终统一在 Phase 13 验收。

| TC | 分析功能映射 | 原文编号展开的 API | 补充 API / 泛称范围（分析） | 分析 UI 回归点 | 首测 / 回归阶段（计划） | 最终验收 / 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | USER-01 | API-10 | — | UI-08 | Phase 3 | Phase 13 / 未执行 |
| TC-02 | USER-01 | API-10 | — | UI-08 | Phase 3 | Phase 13 / 未执行 |
| TC-03 | USER-02 | API-01 | — | UI-01 | Phase 3 | Phase 13 / 未执行 |
| TC-04 | USER-02、USER-03 | API-01、API-12 | — | UI-01、UI-07 | Phase 3 | Phase 13 / 未执行 |
| TC-05 | USER-02、USER-03 | API-11、API-12 | — | UI-02、UI-03、UI-04、UI-05、UI-06、UI-07、UI-09、UI-10、UI-11、UI-12、UI-13、UI-14、UI-15、UI-16、UI-17 | Phase 3 | Phase 13 / 未执行 |
| TC-06 | USER-03、USER-04 | API-12、API-13、API-14 | — | UI-07 | Phase 3 | Phase 13 / 未执行 |
| TC-07 | PROD-01 | API-02、API-15、API-16 | — | UI-02、UI-10、UI-13 | Phase 5 | Phase 13 / 未执行 |
| TC-08 | PROD-02 | API-03、API-04、API-17、API-18 | — | UI-04 | Phase 5 | Phase 13 / 未执行 |
| TC-09 | PROD-02、PROD-04 | API-05、API-22 | — | UI-04、UI-11 | Phase 5 | Phase 13 / 未执行 |
| TC-10 | PROD-03、PROD-04 | API-19、API-20、API-21、API-22、API-30、API-31 | — | UI-04、UI-11 | Phase 5 | Phase 13 / 未执行 |
| TC-11 | PROD-03 | API-29 | — | UI-04 | Phase 5 | Phase 13 / 未执行 |
| TC-12 | ORDER-01、ORDER-06 | API-06 | — | UI-09 | Phase 6 | Phase 13 / 未执行 |
| TC-13 | ORDER-01、ORDER-06 | API-06 | — | UI-09 | Phase 6 | Phase 13 / 未执行 |
| TC-14 | ORDER-01、ORDER-06 | API-06 | — | UI-09 | Phase 6 | Phase 13 / 未执行 |
| TC-15 | ORDER-01、ORDER-06 | API-06 | — | UI-09 | Phase 6 | Phase 13 / 未执行 |
| TC-16 | ORDER-01、ORDER-06 | API-06 | — | UI-09 | Phase 6 | Phase 13 / 未执行 |
| TC-17 | ORDER-01、ORDER-06 | API-06 | — | UI-09 | Phase 6 | Phase 13 / 未执行 |
| TC-18 | ORDER-02、ORDER-06 | API-07、API-23、API-24、API-27、API-42、API-43 | — | UI-03、UI-05、UI-09、UI-16 | Phase 6 | Phase 13 / 未执行 |
| TC-19 | ORDER-05、ORDER-06 | API-25 | — | UI-03、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-20 | ORDER-05、ORDER-06 | API-25 | — | UI-03、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-21 | ORDER-05、ORDER-06 | API-25 | — | UI-03、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-22 | ORDER-05、ORDER-06 | API-25 | — | UI-03、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-23 | ORDER-04、ORDER-07 | API-26、API-28 | — | UI-03、UI-05、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-24 | ORDER-04、ORDER-07 | API-26、API-28 | — | UI-03、UI-05、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-25 | ORDER-03、ORDER-05、ORDER-06、ORDER-07 | API-08、API-25、API-41 | — | UI-03、UI-05、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-26 | ORDER-03、ORDER-05、ORDER-06、ORDER-07 | API-08、API-25、API-41 | — | UI-03、UI-05、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-27 | ORDER-03、ORDER-04、ORDER-07 | API-08、API-26、API-28 | — | UI-03、UI-05、UI-09 | Phase 7 | Phase 13 / 未执行 |
| TC-28 | ORDER-03、ORDER-04、ORDER-07 | API-08、API-28 | — | UI-05 | Phase 7 | Phase 13 / 未执行 |
| TC-29 | MERCH-01、ORDER-02、ORDER-06、PROD-02、USER-03 | API-04、API-24、API-27、API-37 | API-13 | UI-03、UI-04、UI-05、UI-07、UI-09、UI-14 | Phase 3、Phase 4、Phase 5、Phase 6 | Phase 13 / 未执行 |
| TC-30 | STAT-01 | API-09 | — | UI-06 | Phase 8 | Phase 13 / 未执行 |
| TC-31 | STAT-01、STAT-02 | API-09、API-32 | — | UI-06 | Phase 8 | Phase 13 / 未执行 |
| TC-32 | STAT-02 | API-32 | — | UI-06 | Phase 8 | Phase 13 / 未执行 |
| TC-33 | USER-01、USER-02、USER-03、USER-04、USER-05、MERCH-01、MERCH-02、PROD-01、PROD-02、PROD-03、PROD-04、ORDER-01、ORDER-02、ORDER-03、ORDER-04、ORDER-05、ORDER-06、ORDER-07、STAT-01、STAT-02（按参数相关性细化） | — | 全部相关参数接口；不将泛称伪称逐一原列 | — | Phase 3、Phase 4、Phase 5、Phase 6、Phase 7、Phase 8 | Phase 13 / 未执行 |
| TC-34 | ORDER-02、ORDER-06 | API-07、API-23、API-42 | — | UI-03、UI-05、UI-16 | Phase 6 | Phase 13 / 未执行 |
| TC-35 | MERCH-01、ORDER-03、ORDER-04、ORDER-07、PROD-02、PROD-03、PROD-04、STAT-01、STAT-02、USER-05 | API-09、API-32 | API-03、API-04、API-05、API-08、API-20、API-21、API-22、API-28、API-29、API-30、API-31、API-36、API-37、API-38、API-40、API-41；包括后台写接口及字面搜索/纯文本展示 | UI-04、UI-05、UI-06、UI-11、UI-14、UI-15 | Phase 4、Phase 5、Phase 7、Phase 8 | Phase 13 / 未执行 |
| TC-36 | USER-01、USER-02、USER-03、USER-04、USER-05、MERCH-01、MERCH-02、PROD-01、PROD-02、PROD-03、PROD-04、ORDER-01、ORDER-02、ORDER-03、ORDER-04、ORDER-05、ORDER-06、ORDER-07、STAT-01、STAT-02 | — | 页面交互涉及的 API 按页面对应范围回归 | UI-01、UI-02、UI-03、UI-04、UI-05、UI-06、UI-07、UI-08、UI-09、UI-10、UI-11、UI-12、UI-13、UI-14、UI-15、UI-16、UI-17 | Phase 9、Phase 10、Phase 11、Phase 12 | Phase 13 / 未执行 |
| TC-37 | USER-01、USER-02、USER-03、USER-04、USER-05、MERCH-01、MERCH-02、PROD-01、PROD-02、PROD-03、PROD-04、ORDER-01、ORDER-02、ORDER-03、ORDER-04、ORDER-05、ORDER-06、ORDER-07、STAT-01、STAT-02 | — | API-01～API-45及初始化（原文泛称“全部接口与初始化”；重建按 ENV-01 使用 Node.js 24.20.0） | — | Phase 1、Phase 2、Phase 3、Phase 4、Phase 5、Phase 6、Phase 7、Phase 8、Phase 10、Phase 11、Phase 12 | Phase 13 / 未执行 |
| TC-38 | ORDER-01、ORDER-06、PROD-02 | API-03、API-04、API-06 | — | UI-04、UI-09 | Phase 5、Phase 6 | Phase 13 / 未执行 |
| TC-39 | MERCH-01 | API-35、API-36、API-37、API-38 | — | UI-14 | Phase 4 | Phase 13 / 未执行 |
| TC-40 | USER-05 | API-39、API-40 | — | UI-15 | Phase 4 | Phase 13 / 未执行 |
| TC-41 | MERCH-02、PROD-01 | API-02、API-16、API-33、API-34 | — | UI-02、UI-12、UI-13 | Phase 4、Phase 5 | Phase 13 / 未执行 |
| TC-42 | ORDER-02、ORDER-03、ORDER-04、ORDER-07、PROD-02、PROD-03、PROD-04、STAT-01、STAT-02 | — | API-03、API-04、API-05、API-07、API-08、API-09、API-17、API-18、API-19、API-20、API-21、API-22、API-27、API-28、API-29、API-30、API-31、API-32、API-41；原文泛称商家商品、分类、订单、统计接口 | UI-04、UI-05、UI-06、UI-11 | Phase 5、Phase 6、Phase 7、Phase 8 | Phase 13 / 未执行 |
| TC-43 | ORDER-01、ORDER-06 | API-06 | — | UI-09 | Phase 6 | Phase 13 / 未执行 |
| TC-44 | ORDER-04、ORDER-07 | API-28、API-41 | — | UI-05 | Phase 7 | Phase 13 / 未执行 |
| TC-45 | MERCH-01、ORDER-01、ORDER-03、ORDER-05、ORDER-06、ORDER-07 | API-06、API-08、API-25、API-38、API-41 | — | UI-03、UI-05、UI-09、UI-14 | Phase 4、Phase 6、Phase 7 | Phase 13 / 未执行 |
| TC-46 | ORDER-02、ORDER-04、ORDER-07、PROD-02、STAT-01、STAT-02 | API-42、API-43、API-44、API-45 | API-04、API-28、API-41 | UI-04、UI-05、UI-16、UI-17 | Phase 5、Phase 6、Phase 7、Phase 8 | Phase 13 / 未执行 |

## 6. 跨模块规则、后台任务与原文差异

### 6.1 无独立接口的超时后台任务

追踪对象为原有 **ORDER-06**，本文件不新建业务需求编号或 HTTP 端点。后端定时任务计划于 Phase 7 实现，Phase 6 下单先保存同一数据库时间计算的 create_time 与 expire_time；Phase 10 的 UI-03、UI-09 展示截止时间与刷新状态。

- 数据库当前时间达到 create_time + 30 分钟即不得支付；后台每 60 秒扫描全部已超时 status=0 订单，中断恢复后补扫，正常扫描处理最多延后 60 秒。
- 每笔超时取消与全量库存回补同事务、仅一次；支付与扫描锁同一订单，按获锁后的状态和数据库时间决定分支。
- API-25 主动检查超时或商家不可用时，先提交取消及回补，再返回 40908 或 40915，不能因业务异常回滚已要求生效的取消。
- API-06 创建并返回 expireTime；API-23、24 返回服务器状态、截止时间及 allowedActions；API-25 主动判断支付资格。前端倒计时仅提示，不能替代数据库判定。
- 专项原文验收 TC-21、22；关联事务回归 TC-17、23、24、27、28、45，以及商家隔离 TC-42。任务没有开放任意触发接口。当前均未实现、未执行。

### 6.2 规则到场景的重点追踪（分析）

这些关系是根据原文规则和场景操作汇总的回归范围，不替代第 5 节原文需求栏。

| 规则范围 | 关联对象 | 原文核心 TC / 分析回归 | 开发及验收阶段 |
| --- | --- | --- | --- |
| BR-01～04、DATA-02、DATA-09：同店下单、精确金额、事务和防超卖 | ORDER-01；API-06；UI-09 | TC-12～17、38、43；TC-42隔离回归 | Phase 6；Phase 10页面；Phase 13全验收 |
| BR-05、06、11：requestId、规范化内容、唯一冲突回滚后新事务读取 | ORDER-01；API-06；UI-09 | TC-16、17、43 | Phase 6 / Phase 13 |
| BR-07、08、PAY-01～04：状态白名单、支付、接单、取消竞争和一次回补 | ORDER-03～07；API-08、25、26、28、41及超时任务；UI-03、05、09 | TC-19～28、44、45 | Phase 7；Phase 10/11页面；Phase 13全验收 |
| BR-09、10：库存条件更新、分类与历史引用保护 | PROD-02～04；API-03～05、19～22、29～31；UI-04、11 | TC-08～11、29、38、42 | Phase 5；Phase 11页面；Phase 13全验收 |
| BR-12、DATA-08、09：商家隔离、启停与角色边界 | MERCH-01、02、USER-05、各经营功能；平台和商家接口 | TC-02、04、18、35、39～46 | Phase 3～8；Phase 10～12页面；Phase 13全验收 |
| DATA-03～07：不可改历史快照与事件时间 | ORDER-01～07、PROD-02、MERCH-01；订单详情及统计 | TC-19、23、25～29、32、39、44、45 | Phase 4～8 / Phase 13 |
| STAT-R01～07：完成时间、半开区间、补零、稳定排行与平台只读 | STAT-01、02；API-09、32、44、45；UI-06、17 | TC-30～32、33、42、46 | Phase 8；Phase 11/12页面；Phase 13全验收 |
| 认证、安全与参数；第7章非功能要求 | 全部保护接口、参数相关接口与UI-01～17 | TC-01～06、33～37、40、42、46 | 逐阶段执行；Phase 13性能/兼容性/重建验收 |

### 6.3 保留的原文关系差异与待确认事项

1. **API-28 的功能关系不完全一致**：第 3.2 节 ORDER-07 明列 API-41、28，页面 UI-05 也有接单/拒单；第 5.3 节 API-28 的“对应功能”只列 ORDER-04。本文件保留两种原列，追踪并集为 ORDER-04、ORDER-07；未修改原始需求。
2. **公开分类的描述和显式 API 归属不同层次**：PROD-04 描述包含公开分类，但第 3.2 节 API 列只列商家分类 API-19～22、31；API-16 的明细归属是 PROD-01。原列照录，不能因此给 PROD-04 擅自替换接口归属。
3. **UI-13 的 API 映射在页面表更完整**：UI-13 原列 API-34、02、16，而 API-02、16 的明细页面只列 UI-02；追踪并集同时保留 UI-02、UI-13。API-19 原文明确同时供 UI-11、UI-04；它是 UI-04 的分类选择依赖，不能误删。
4. **共性场景使用泛称**：TC-33 为“全部相关接口”，TC-35 为“后台写接口与API-09、32”，TC-37 为“全部接口与初始化”，TC-42 为“商家商品、分类、订单、统计接口”；本文件把逐项展开标为分析，测试实现前须按具体请求类型细化，不能虚构原文已经枚举。TC-29 输入包含改昵称，原接口栏未列 API-13，本文件将其列作分析补充；TC-46 的经营写入负测同理。
5. **NFR 引用缺少编号定义**：TC-34～37 引用 NFR-01、02、04、05、06、07；第 7 章仅有类别、描述和验收方式的五行表格，没有定义这些 NFR 编号及对应关系。保留 TC 原文，待用户确认编号解释；不得自行补成既定需求。
6. **API-11 没有独立页面编号**：原文为所有已登录页面的公共导航，不增加 UI-18；API-11 仍计入45项接口，USER-02不因无独立退出页而遗漏。
7. **库存回补上界存在实现风险**：BR-09 允许人工调整至 INT 上限，BR-07 要求取消全量回补；若已有订单占用库存后又把可售库存调至上限，回补可能溢出。原文没有约定该组合的处理方式；关联 API-29、26、28、25及超时任务，TC-11、21、23、24。须等待用户确认，不能自行新增库存表、截断库存或放弃回补；这项风险尚未形成新增 TC 编号。
8. **排行商家标签规则待明确**：STAT-R05明确商品名称/规格取范围内最新完成明细快照，返回 merchantName；店名同时存在订单 merchant_name 历史快照。排行 merchantName 采用哪个完成订单快照未单独明确，关联 API-32、45和TC-29、32、46；不能擅自用当前店名覆盖历史。
9. **测试场景是验收目标**：当前无测试执行记录；TC-15、16、17、21、22、24、28、44 的并发、故障注入与事务验证及 TC-34 的原始性能计时必须待实际工程具备后执行。

## 7. 文档检查结论与后续维护

- 已逐项登记 20 项功能、45 项 API、17 个页面及 46 个验收场景；TC 表的五列原文内容逐格保留。功能表、API 清单、页面表和 TC 表的提取内容已与原 DOCX 对应表逐格核对，无差异。
- API 方法与路径保持源文清单；API 明细的请求、返回、异常及限制保持源文表达，未将设计补充伪装为原文。
- 每项功能均有原文 TC 需求栏直接追踪；每项 API 均有原文数字编号 TC 追踪或全量接口核对场景；17 页均受 TC-36 覆盖，并补充按 API 的页面回归映射。
- 每次后续阶段只更新获授权范围内的实现状态及实际测试证据；新增需求、API 或规则须先获得用户确认并同步原始需求变更记录及本矩阵。
- **Phase 0 的追踪登记完成；系统实现与验收均未开始。停止于 Phase 0，等待用户审核。**

## 8. Phase 4 实施追踪 2026-11-26

用户确认Phase0完成、Phase1有条件通过、Phase2通过、Phase3遗留解决、Phase3.1通过，并仅授权MERCH-01、USER-05、API-35～40和UI-14/15。原文契约不变；历史Phase4的公开商家API-33/34和其他页面不在本轮范围。实现选择和证据详见[管理说明](../admin/PLATFORM_MANAGEMENT.md)及[Phase4报告](../../reports/PHASE_4_REPORT.md)。

| 需求/API/UI | 本轮实现 | 实际验证与边界 |
| --- | --- | --- |
| MERCH-01 / API-35 | ADMIN商家分页，含绑定账号与停用店铺，字面店名/状态筛选 | 真实MySQL分页、通配符字面匹配、权限、空页及参数测试通过 |
| MERCH-01 / API-36 | 固定MERCHANT启用账号和店铺同事务创建，BCrypt，HTTP201 | 正向、三角色重复账号、并发唯一、第二步故障回滚及字段白名单通过 |
| MERCH-01 / API-37 | 仅编辑店铺信息，不改账号/绑定/历史快照 | 40404、敏感字段、历史订单明细和库存保持测试通过 |
| MERCH-01 / API-38 | 店铺启停，同值返回当前对象且无写入副作用 | 账号状态/版本不变、商家仍可认证、历史保护通过；后续公开/下单消费逻辑未实现 |
| USER-05 / API-39 | 固定CUSTOMER，昵称或手机号/状态筛选分页 | 排除ADMIN/MERCHANT、role筛选拒绝、字面搜索和公开返回字段通过 |
| USER-05 / API-40 | 仅CUSTOMER状态维护，状态与版本同SQL同事务 | 非CUSTOMER40405、禁用40301、恢复后旧JWT40102、重复同值/并发/故障回滚通过 |
| UI-14 | `/admin/merchants`查询、创建、编辑、启停确认 | 组件交互及Chrome/Edge，1440×1000和390×844相关检查通过 |
| UI-15 | `/admin/users`查询、筛选、分页、启停确认 | 守卫、字段错误、取消/确认、双浏览器双分辨率及真实JWT行为验证通过 |

本轮新增后端65项，连同原298项共363项全部通过，无失败、错误或跳过；前端原59项加新增26项共85项通过；两端构建成功。测试计数为本轮实际执行结果，不能与Phase0追踪数量相加。

TC-39、TC-40的本阶段接口、事务、权限和页面操作已有证据；TC-29只验证平台修改不回写既有订单/明细，TC-35只验证本轮平台权限/字面搜索/纯文本，TC-36只验证两管理页相关浏览器部分，TC-37未做全系统重建，TC-45未执行下单支付履约消费方联调。它们不整体标为通过。TC-41和其API-33/34本轮未实现。UI-01登录页、正式种子、生产TLS及完整46场景仍未验收；停止于Phase4待审核，不进入Phase5。

## 9. Phase 5 实施追踪 2026-11-28

用户本轮按小组分工授权成员二范围：PROD-01～04、API-02～05、15～22、29～31、UI-02/04/10/11、cake_category、cake_product；另经用户确认协助补齐成员一前置 API-33/34 与 UI-01。原文契约不变；API-06/07/23～28、32～45 及订单、支付、统计页面不在本轮范围。实现选择、测试边界和截图证据见[商品分类库存说明](../catalog/CATALOG_MANAGEMENT.md)、[Phase5报告](../../reports/PHASE_5_REPORT.md)及[成员二报告材料](../catalog/MEMBER_2_REPORT_CONTENT.md)。

| 需求/API/UI | 本轮实现 | 实际验证与边界 |
| --- | --- | --- |
| PROD-01 / API-02、15、16 | 公开分类、商品分页与详情；启用店铺+启用分类+上架三层过滤；售罄可见；40401 与 40404 区分 | 真实 MySQL/HTTP 测试覆盖公开可见性、停用店铺、下架、禁用分类、关键字字面搜索、分页越界；UI-02/10 组件测试与 Chrome 截图通过 |
| PROD-02 / API-03～05、17、18 | 本店分页/详情/新增（默认下架）/编辑（不改库存、状态、归属）/删除（历史引用 40910） | 覆盖他店 404、默认下架、库存保持、订单明细引用、事务回滚；UI-04 表单、编辑、删除确认测试通过 |
| PROD-03 / API-29、30 | delta+expectedStock 条件更新；分类启用才可上架；同值幂等；40911/40913 | 双窗口并发库存只一成功、旧值刷新、分类禁用与上架竞争、事务回滚通过；UI-04 库存弹窗与 40911 刷新测试通过 |
| PROD-04 / API-19～22、31 | 本店分类查询、新增、改名排序、删除、启停；同店重名 40901，仍有商品/上架商品 40909 | 真实库覆盖跨店同名、重名、有商品删除、有上架商品禁用、同值幂等；UI-11 测试通过 |
| UI-02、UI-10 | `/shop/:merchantId`、`/shop/products/:id` 两公开页 | 组件测试 9 项、1440×1000 与 390×844 截图；UI-02 已展示 API-34 的店铺电话/地址/简介 |
| UI-04、UI-11 | `/merchant/products`、`/merchant/categories` 两商家页 | 组件测试 16 项、商家守卫/401/403、表单与确认、截图通过；已由真实 UI-01 登录进入 |
| API-33/34（协助） | 公开商家分页/详情；只返回启用店铺且绑定账号启用的公开字段；不可用 40404 | 13 项契约 + 3 项真实 MySQL/HTTP；分页、字面关键字、停用店铺/账号、40302/40001 |
| UI-01（协助） | `/login` 三角色共用、无角色选择、按服务器角色跳转、安全 redirect、401/403/423 提示 | 11 项组件测试；Chrome 真实登录后进入商家商品/分类页；待成员一评审归属 |
| 后端计数 | 54+19 项 Catalog、13+3 项公开商家；全量 452 项在 MySQL 8.0.46 通过（失败/错误/跳过 0）；package 成功 | 按用户决定把版本断言与 DatabaseTool 放宽为 8.0.x；全量套件已在 8.0.46 实跑；未连接用户数据库 |
| 前端计数 | 原 85 + 新增 66（含登录页 11）= 151 项通过；生产 build 成功 | Node 22.23.1/npm 10.9.8 与 ENV-01 的 24.20.0 不一致；按用户决定待全组升级后复跑 |
| JAR 与接口 | 打包 JAR + 隔离临时库，28 项真实 HTTP 检查全部通过；奶油星球登录、公开 7 件/商家 8 件、API-33/34 验证通过 | 公开浏览、登录、创建/编辑/库存/上下架/分类 CRUD、40302/401/404/409 均实测；验证后服务停止、临时库删除 |
| 照片与演示数据 | 8 张真实照片接入；`database/demo/` 提供奶油星球、4 分类、8 商品（售罄/下架各一） | 截图已用真实照片重拍；演示数据仅本地、不提交、不作为正式种子 |

TC 边界：TC-07～11 的商品分类库存部分、TC-29 的商品快照部分、TC-35 的商家写接口与字面搜索、TC-36 的页面、TC-38 的商品金额部分、TC-41 的 A 店商品与公开店铺部分、TC-42 的商品分类隔离已获得本轮证据；仍未覆盖订单、支付、履约、统计和全 17 页，不将整项标为通过。TC-11 的库存回补上界历史风险继续保留，未擅自截断或新增库存表。

## 10. Phase 6 / 7 实施追踪 2026-12-06

用户明确「先完成成员三任务的内容」，范围为顾客下单、订单查询、模拟支付、取消、超时处理。原文契约不变；商家侧 API-07/08/27/28/41～45、平台订单接口与 UI-05/16 不在本轮范围。实现选择、错误码与测试边界见[Phase 6 报告](../../reports/PHASE_6_REPORT.md)、[Phase 7 报告](../../reports/PHASE_7_REPORT.md)。

| 需求/API/UI | 本轮实现 | 实际验证与边界 |
| --- | --- | --- |
| ORDER-01 / API-06 | `POST /api/orders`：首次 201、重放 200；`OCreate` 白名单；跨店 40001、40401/40902/40903/40913/40915；锁序商家→分类→商品；条件扣库；明细快照；后端计价 | 契约 9 项 + 真实 MySQL/HTTP 7 项：合并去重与规范化哈希、自提/配送地址互斥、数量与受保护价格、20 项上限、重放不二次扣库、混店/下架/禁用分类/库存不足整单拒绝 |
| ORDER-01 / BR-05、06 | `uk_order_user_request` + `request_hash`；同号同内容原单重放；异内容 40907；唯一键竞争回滚后 40912 | 真实库验证重放、40907 与并发冲突分支；处理中复用原号的前端逻辑由 UI-09 测试覆盖 |
| ORDER-02 / API-23 | `GET /api/orders`：强制本人；QOrder 七项筛选 AND 组合；`create_time DESC, id DESC` 分页；`allowedActions` 后端计算 | 本人隔离、分页偏移、半开区间、成对日期、366 天跨度、`userId` 40302 通过 |
| ORDER-02 / API-24 | `GET /api/orders/{id}`：`id + user_id` 双条件；越权统一 40402；明细取全部下单快照 | 真实库验证本店/他人订单与明细快照；`requestId`/`replayed` 仅创建响应输出 |
| ORDER-05 / API-25 | 单事务支付：状态与截止时间判定；`success` 0→7 且只写一次 `pay_time`；`fail` 40914 不变；超时/停店先提交取消回补再 40908/40915 | 真实库验证 40904、40906、40908、40914、40915 与 `accept_time` 为空；`ck_order_expire` 时间构造 |
| ORDER-04 / API-26 | 仅 status=0 可取消；`cancel` 条件更新影响 1 行后才逐行回补；原因 1～200；40905/40906 | 取消后每行按原数量回补一次、重复取消不再回补、非待付款拒绝通过 |
| ORDER-06 | `@Scheduled(fixedDelay=60000)`，候选上限 500，单笔独立事务重锁复核；支付入口主动检查超时 | 超时支付用例同时验证 40908、status=4、库存回补与 `UNPAID_TIMEOUT`；调度间隔在测试配置置 3600000 避免干扰 |
| UI-09 | `/checkout`：选购明细、数量增减、配送/自提、自提隐藏地址、requestId 内容变化才换号、40907 换号、成功跳转高亮 | 组件测试 3 项：后端计价请求、请求号复用、空选购不发请求 |
| UI-03 | `/orders/mine`：七项筛选、分页、明细展开、按 `allowedActions` 显示支付/取消、原因弹窗、失败刷新 | 组件测试 3 项：动作按 allowedActions 渲染、查询参数、未登录 redirect、非顾客拒绝 |
| 后端计数 | 新增 9 + 7 = 16 项；全量 468 项在 MySQL 8.0.46 通过（失败/错误/跳过 0）；package 成功 | 真实库开关 `CAKE_MYSQL_TEST_ENABLED=true` + `_test` 库名 + 随机 `JWT_SECRET_BASE64` |
| 前端计数 | 新增 6 项，12 文件 157 项通过；生产 build 成功 | Node 22.23.1/npm 10.9.8，与 ENV-01 的 24.20.0 不一致，待全组统一后复跑 |

TC 边界：TC-12～14、16～24 及 TC-45 的顾客侧部分已获本轮证据；TC-15 并发抢最后一件库存未做真实并发压测，TC-25～28 商家接单与履约、TC-29 平台只读订单、TC-36 全 17 页、TC-43 平台视角仍未覆盖，不将整项标为通过。REQ-Q04（超时与停店错误码优先级）、BR-07/09（回补 INT 上界）继续保留为待确认项，未擅自写成规则。

## 11. 本次 Phase 8 商家专项实施追踪 2026-12-08

唯一目录 D:\study\cake。本次授权名称为“Phase 8 商家订单管理与履约”，覆盖原计划 Phase 6/7/11 的相应条目，不改变正式计划或扩充统计范围。第 10 节为历史快照，其商家“未实现”状态由本节补充，原文编号、路径和请求契约不变。

| 需求/API/UI | 本轮实现 | 已执行证据与边界 |
| --- | --- | --- |
| ORDER-02 / API-07、27 | MERCHANT 本店分页/详情，QOrder + userId，全部 AND，经营 VO 含 userId | MerchantOrderHttpMySqlTests：分页、组合、半开时间、超大页、快照、跨店/匿名/角色、merchantId 注入；Summary 不增加 items |
| ORDER-07 / API-41 | 专用 7→1，expectedStatus=7，acceptTime 一次，不扣库 | 正常/重复/非7、双接单、停店处理、时间和库存不覆写通过 |
| ORDER-04 / API-28 | 0/7/1→4，reason、保留支付/接单事件、原明细全部回补同事务 | 多商品回补、重复取消、制作及以后拒绝、三路取消竞争、真实第二商品溢出整单回滚通过；REQ-Q05 仍未解决 |
| ORDER-03 / API-08 | 1→5；配送5→2→3；自提5→6→3，类型/原状态/时间条件更新 | 配送和自提生命周期、跳级/回退/重复/expectedStatus 错误、双制作及观察状态竞争通过 |
| UI-05 | /merchant/orders，筛选分页、摘要/详情、allowedActions、二次确认、理由、自提核验、防重入/错误恢复 | 前端 API 5 + 页面 28 新增；Chrome/Edge 各25检查，桌面/窄屏及弹窗截图；自提核验不扩请求字段 |
| BR-08 / TC-44 | 基于同一原状态的接单/取消竞争只一方成功；接单后新观察状态1仍可合法取消 | latch 仅同步测试线程，真实 Mapper/事务/数据库执行；旧观察状态返回40906且不回补 |
| TC-25～28、44 | 商家状态推进、取消和事务并发相关部分 | 本轮真实MySQL测试覆盖；库存INT边界保留未决，不把完整业务冲突标为解决 |
| TC-35、42、45、46 | 商家接口角色/本店隔离，停店历史履约，ADMIN写拒绝 | 本轮相关部分通过；平台查询、统计、全17页和整项最终验收未覆盖 |
| 回归与构建 | 后端486项/0失败/0错误/0跳过，test/package成功；前端190项通过、build成功 | MySQL8.0.19隔离新_test库；Node24.20.0/npm11.19.0；证据见 reports/PHASE_8_REPORT.md |

本次结论 **PARTIAL、待审核**：功能及技术验证完成，REQ-Q05 成功回补规则仍待确认。原 DOCX、DDL、需求基线、正式阶段计划保护不变。未新增SKU/退款/流水/统计功能；不进入 Phase 9。

## 12. Phase 8.2 库存边界专项追踪 2026-12-08

负责人已批准方案 A，记为[需求基线补充 DEC-01](REQUIREMENTS_BASELINE.md)：任意商品回补超过 INT 非负范围时整单失败回滚；只允许有真实库存变动依据的 API-29 调整，调整与取消各自提交，不保证后续重试成功。第 11 节及历史报告保留 Phase 8 当时的 REQ-Q05/PARTIAL 结论，本节记录本次补充和实现，不将新决策写入原始 DOCX，也不改变原 API、状态码或六表结构。

| 需求 / 接口 / 页面 | 本次实现与约束 | 具体覆盖及证据位置 |
| --- | --- | --- |
| DEC-01 / REQ-Q05 / BR-07、09 / ORDER-04 | 复用共享 `OrderInventoryRestorer`，同一商品数量以 long 聚合；按商品 ID 升序锁库存，检查容量，SQL 同时限制正回补量及 0～2147483647；任一失败整单回滚 | `backend/src/test/java/com/cake/platform/service/order/OrderInventoryRestorerTests.java`：正常与恰好上限、越界、重复商品累计和锁序；`MerchantOrderHttpMySqlTests`：真实第二商品失败且第一商品已经更新时回滚，比较订单生命周期及全部库存 |
| ORDER-04、07 / API-28 / TC-23、24、27 | 商家状态 0/7/1 的取消或拒单仍按原状态与归属条件更新，保留 payTime、acceptTime；重复取消不再次回补 | `MerchantOrderHttpMySqlTests`：各合法状态的上限回补、重复取消、状态竞争，已有停店历史履约与权限回归保留 |
| ORDER-04、06 / API-26、25 / TC-21、22、23、24、28、45 相关部分 | 顾客取消、超时与支付发现超时/店铺不可用的共享回补失败均回滚；原支付分支优先级与扫描行为不变 | `MerchantOrderHttpMySqlTests`：共享调用方的容量失败及恢复、扫描跳过失败单继续处理其他订单；长期容量不足业务处置仍待确认 |
| BR-09 / PROD-03 / API-29 / TC-11 | 后端原契约不改：`PATCH /api/merchant/products/{id}/stock` 仅 `delta`、`expectedStock`，条件更新；真实库存依据的减库与后续取消分属两事务 | `MerchantOrderHttpMySqlTests`：真实 API-29 合法减库后重试、仍不够容量时继续失败、锁等待中并发调整返回 40911、先提交的增库被取消锁后读到；不以 Mock 代替事务证据 |
| UI-04 / API-29 / TC-11、36 相关部分 | 修复负数 delta 误拦截；安全整数及上下界校验；正负含义、结果范围说明；成功取服务器库存，失败保留输入，40911 刷新原库存并防重复提交 | `frontend/src/catalog/validation.test.js`：授权的完整 12 行矩阵、空值/小数/非数字/NaN/Infinity/非安全整数/非法 expectedStock；`merchantCatalog.test.js`：负数请求、减至零、范围拒绝、真实返回值刷新、40911、网络及加载防重 |
| UI-05 / API-28 / 公共错误响应 / TC-23、24、36 相关部分 | 沿用 HTTP 500/50001，容量失败固定安全提示、data.requestId 沿原诊断契约；只精确放行该获批文案，其余系统错误隐藏内部文本；失败不乐观取消、不发成功提示，保留原因与详情并刷新、恢复按钮 | `frontend/src/api/http.test.js`：安全提示及未知系统文本保护；`merchantOrders.test.js`：0/7/1 三种状态的溢出失败、无虚假成功、详情保持、真实状态刷新、重复提交、加载恢复及重试成功 |
| BR-11 / TC-24、28、44 相关部分 | 沿用订单锁和原状态条件；商品按 ID 升序，检查与更新同事务；无新锁顺序或不必要嵌套事务 | 真实 MySQL 的 API-29/取消竞争与已有接单、制作、顾客/商家/超时取消竞争回归；具体执行结果见本轮报告 |

本节列出已编写的实现与测试覆盖范围，最终完整回归数量、失败/错误/跳过数、构建、真实 MySQL 启用证据及 Chrome/Edge 实际验证以[Phase 8.2 报告](../../reports/PHASE_8_2_REPORT.md)为准；没有执行的检查不得计为通过。详见[商品库存说明](../catalog/CATALOG_MANAGEMENT.md)第 7 节及[订单管理说明](../order/ORDER_MANAGEMENT.md)第 10 节。未涉及统计、平台订单或 Phase 9，Phase 8 最终验收仍由负责人决定。

## 13. Phase 8.2.3 历史负责人决策归档追踪 2026-12-09

本节保留 Phase 8.2.3 当时的决策和验收状态，第 14 节承接本次最新负责人决定；不改写第 1～12 节的历史需求、实现和测试记录。正式决定见[Phase 8.2.3 决策归档](../../reports/PHASE_8_2_3_DECISION_ARCHIVE.md)，原始证据见[Phase 8.2 报告](../../reports/PHASE_8_2_REPORT.md)及[Phase 8.2.1 专项审计](../../reports/PHASE_8_2_1_DEVIATION_AUDIT.md)。REQ-Q04 当前已确认，不再列为当前待确认事项；REQ-Q05 的方案 A 已批准，长期容量不足的最终业务处置仍待确认。

| 需求 / 接口 / 页面 / 阶段 | 当前决策与约束 | 状态与证据边界 |
| --- | --- | --- |
| 11 条 ALTER TABLE 执行偏差 / Phase 8.2.1 | 负责人接受本轮追查的 11 条 ALTER TABLE 偏差，不要求回滚；目标限定为 `127.0.0.1:3319/cake_order_system_phase8_2_test` | 原审计结论 A 只针对这 11 条 SQL；保留原始偏差及审计证据，不能描述为完全符合原执行要求。接受范围不扩大到 CREATE DATABASE、CREATE TABLE、CREATE INDEX 或 ALTER USER，其他初始化操作仍按原审计单独说明 |
| DEC-01 / REQ-Q05 / BR-07、09 / ORDER-04、06 | 已批准方案 A 保持：回补结果超过 `0～2147483647` 时整笔取消或拒单回滚；不丢弃、不截断、不伪造库存损耗、不绕过库存约束 | 数据一致性处理已确认；长期容量不足时自动取消的最终业务处置仍待确认，不新增自动放弃回补、重试、延期、终止或人工干预规则，不能将 REQ-Q05 整体标为已解决 |
| REQ-Q04 / PAY-01 / API-25 / TC-21、45 相关部分 | 付款超时与店铺停用或商家账号禁用同时发生时，付款超时优先，返回现有 `40908`，不改为 `40915` | 已确认业务决策；保留现有支付判断，无需重新开发，不新增错误码。共享回补容量失败仍执行既有方案 A 与 `50001`，不绕过容量约束 |
| ORDER-04、07 / API-28 / TC-23、24、27 | 既有状态 0/7/1 的取消或拒单及原归属规则保持；任一商品回补溢出时订单生命周期与全部相关库存同事务回滚 | Phase 8.2 技术验证已完成；历史测试证据引用原报告，本轮不修改取消状态机或回补实现 |
| BR-09 / PROD-03 / API-29 / UI-04 / TC-11、36 相关部分 | UI-04 合法负数 delta 误拦截修复已完成；正数和合法负数允许，零值、小数及越界结果拒绝；API-29 后端原契约不变 | 历史完整 12 行边界矩阵、组件及真实浏览器证据见 Phase 8.2 报告；库存有真实变动依据才可调整，调整与后续取消分属两个事务，不保证重试成功 |
| Phase 8.2 技术验证 / 测试与构建 | 原报告记录后端 test 与 package 各 503 项、失败/错误/跳过均 0；前端 14 文件 250 项通过且 build 成功；Chrome、Edge 各 69 项真实检查通过 | 均为 2026-12-08 的历史结果，本轮未运行测试、构建或数据库操作，不作为本轮复跑，也不将相关部分证据扩大为完整 46 场景验收 |
| Phase 8.2.1 / Phase 8.2.2 / Phase 8.2.3 / Phase 8 | 执行偏差专项审计已完成，负责人决策已确认，本次完成决策归档；长期容量不足处置与 Phase 8 最终验收仍待确认 | Phase 8 整体继续 **PARTIAL**；历史报告与原始 DOCX、需求基线保持原样，本阶段结束后停止，等待负责人审核，不进入 Phase 8.3 或 Phase 9 |

## 14. Phase 8 Final Acceptance 当前追踪 2026-12-09

本次仅验收商家订单管理与履约专项及获批补充修复，不改变正式阶段计划或原始需求；第 13 节当时的长期处置待确认和 PARTIAL，由本节最新决定承接。专项状态 **PASS（Codex 建议，待负责人最终确认）**，Phase 8.2 技术交付完成，完整判定见[最终验收报告](../../reports/PHASE_8_FINAL_ACCEPTANCE.md)。

| 需求 / API / UI / 场景 | 最终验收归类与证据 |
| --- | --- |
| ORDER-02 / API-07、27 / UI-05 / TC-18 商家部分、TC-42 | 本店筛选分页、详情、快照及归属保护有 Phase 8 实现及真实库/浏览器历史证据；不将平台查询部分标为通过 |
| ORDER-03、07 / API-08、41 / UI-05 / TC-25、26、44 相关部分 | 接单及配送/自提合法状态链、时间、类型、expectedStatus、竞争保护有历史证据；TC-25 统计可见部分仍属范围外 |
| ORDER-04 / API-28、26 / TC-23、24、27、44 相关部分 | 正常回补、重复保护、任一商品溢出后整单回滚、生命周期和全部库存保持、多商品与真实并发有 Phase 8/8.2 历史证据 |
| DEC-01 / REQ-Q05 / BR-07、09 / ORDER-04、06 | 方案 A 已落实；长期库存容量不足为已接受的已知业务边界，不作为 Phase 8 最终验收阻断项，长期业务处置尚未解决，不写成技术已解决 |
| ORDER-06 / TC-21、22、45 相关部分 | 保持默认 60 秒 fixedDelay、每轮最多 500 笔、expire_time/id 原排序、单笔失败回滚及后续扫描重试；历史真实库验证扫描隔离和恢复，本轮仅静态核对配置，不宣称实际等待 60 秒调度已实测 |
| BR-09 / PROD-03 / API-29 / UI-04 / TC-11、36 相关部分 | 正负 delta、安全整数、上下界、40911、网络及防重复提交证据完整；接口后端不变，库存调整与取消独立事务且不保证重试成功 |
| UI-05 / API-28 / TC-23、24、36 相关部分 | 沿用 50001 和 data.requestId，安全提示、原因/详情保留、无虚假成功、刷新/加载恢复有组件及最终 JAR 双浏览器历史证据 |
| REQ-Q04 / API-25 / TC-21、45 相关部分 | **已确认**：付款超时优先于店铺停用或商家账号禁用，取消提交后返回 40908；回补无法提交时保留 50001。并存条件优先级有源码依据，不声称存在专门历史并存条件实测 |
| 11 条 ALTER TABLE / Phase 8.2.1 | **负责人已接受的已记录执行偏差，不要求回滚**；保留分类 A、原违反当轮禁令事实，接受仅限指定 11 条，不扩至 CREATE DATABASE/TABLE/INDEX 或 ALTER USER |
| 历史测试与构建 | Phase 8：后端 486、前端 190、Chrome/Edge 各 25；Phase 8.2：后端 test/package 各 503、前端 250、真实 MySQL 227（503 子集）、最终 JAR Chrome/Edge 各 69。均为历史结果，不相加，本轮未重跑，chunk 提示保留 |
| 本次范围与未验收项 | 未发现本专项其他未完成强制需求；统计、平台订单、TC-15、TC-34 万单性能、完整 46 场景和全 17 页保留后续验收，不能由专项 PASS 覆盖 |

保留原自动取消机制，不新增异常状态、表、API、管理员异常处理页面、复杂调度或独立库存审计模块；不再要求 Phase 8.4 额外异常处理开发。本轮仅文档验收，历史报告、原始 DOCX、SQL、源码和测试保持原样，不进入 Phase 9，不执行 Git 写操作。

## 15. Phase 9.1 成员四后端追踪（2026-12-10）

本轮仅授权统计与平台订单查询六个后端接口及其测试、指定五份现有文档、已有架构方案中的统计设计同步和阶段报告；基线分支为 `lihaideyonghu-dev`、HEAD 为 `ecc526c190a884c45da4ea4973c9ada2038b7509`。六接口后端专项验证通过，**PASS（Codex 建议，待负责人审核）**，下面登记实现与测试对应关系；实际命令、通过/失败/跳过、真实 MySQL、构建、独立 JAR/HTTP 及保护证据统一见[Phase 9.1 报告](../../reports/PHASE_9_1_REPORT.md)。既有历史结论不回写，`MEMBER_4_REMAINING_SCOPE_AUDIT.md` 保留为开发前审计。

| 需求 / 接口 / 场景 | 本轮后端实现与验证对应 |
| --- | --- |
| STAT-01 / API-09、44 / STAT-R01～04、06、07 / TC-30、31、35、42、46 相关部分 | 共享 StatisticsRequests / StatisticsService / StatisticsMapper / SalesView；仅完成订单、complete_time 北京半开日期，366 天、月初最多 12 月、主表独立金额与订单数、只读一致性、日/月补零。专项 Requests/Service/Mapper/Controller 及隔离 MySQL HTTP 测试，实际结果见报告 |
| STAT-02 / API-32、45 / STAT-R01～03、05～07 / TC-31、32、35、42、46 相关部分 | 按 product_id 汇总 quantity/subtotal，销量降序→销售额降序→商品 ID 升序，固定前十、连续 rank；产品名与规格取范围内 complete_time、order_id、明细 id 降序的同一最新完成快照；merchantName 遵循已批准 REQ-Q08，空 items=[] |
| ORDER-02 / API-42 / TC-18、34、46 相关部分 | ADMIN QOrder 分页加 merchantId/userId，全部条件 AND、create_time 半开范围、最多 366 天、createTime/id 降序、越界页空数组；含 userId，allowedActions=[]；TC-34 万单性能计时不由本轮普通功能测试替代 |
| ORDER-02 / API-43 / DATA-09 / TC-29、46 相关部分 | 复用现有订单详情与映射，含顾客联系、商家/商品历史快照、地址备注和生命周期时间，allowedActions=[]；不存在 40402，非 ADMIN 40302；无平台接单、取消或履约写接口 |
| REQ-Q08 / API-32、45 / TC-29、32、46 相关部分 | **负责人已批准方案 A**：原 V1.1 的历史商家名称展示口径与当前决定不同，仅热销 merchantName 改取当前 cake_merchant.name；不按商家历史名称分组，改名不拆分同商品，销量和金额不变，停用商家历史保留。产品名称/规格最新完成明细快照不变；普通订单详情的 merchantName 仍为历史订单快照；不改原始 DOCX 或数据库结构 |
| UI-06、UI-16、UI-17 / 原计划 Phase 9～13 / 完整 TC-01～46 | 本轮均不标为页面或整阶段完成；未开发 ECharts 或前端统计封装，完整性能、页面和全系统验收仍按后续明确授权执行 |

Sales.series.period 的日格式 `YYYY-MM-DD`、月格式 `YYYY-MM` 属本轮公开契约细化，原文仅称“日或月”；平台不筛商家时 Sales/HotProducts 顶层 merchantId 返回 null。第 7 节历史 REQ-Q08 待确认分析由本节批准变更承接，其原始记录保留；其他未确认问题不随本轮自动关闭。完成后停止等待负责人审核，不自动进入下一阶段，不执行 Git 写操作。

## 16. Phase 11 商家四页与订单自动刷新追踪（2026-12-11）

本轮负责人明确允许 Phase 10 保持 PARTIAL 后直接执行 Phase 11。下表 COMPLETE 仅指源码、前端测试和 Mock 浏览器覆盖，不能代替真实后端/数据库验收；阶段整体仍为 **PARTIAL**。原需求转录、Phase 8/9/9.1/10 历史报告和批准决策保持，完整审计矩阵、命令、证据及剩余真实验收见[Phase 11 报告](../../reports/PHASE_11_REPORT.md)。

| 需求 / 页面 / 接口 / 场景 | 当前实现与测试对应 | 本轮验证边界 |
| --- | --- | --- |
| PROD-02～04 / UI-04 / API-03～05、17～19、29、30 / TC-08～11、36相关部分 | 原 ProductsView；分页搜索分类状态、图片规格、表单回显白名单、上下架/删除、独立delta/expectedStock；40911刷新失败只允许重新获取，成功后再次确认 | catalog API/validation/merchantCatalog测试，双浏览器Mock；普通编辑不传stock/merchantId，真实业务写入未执行 |
| 分类 / UI-11 / API-19～22、31 / TC-08～10、42相关部分 | 原 CategoriesView；名称排序启停删除；重复名、关联商品/上架约束、并发404/409、安全字段反馈和防重；API未提供商品数，不伪造 | 后端约束静态核对、组件Mock与浏览器；真实分类约束竞争未重跑 |
| ORDER-02～04、07 / UI-05 / API-07、27、41、28、08 / TC-18、23～28、42、44相关部分 | 复用Phase8订单页；本店QOrder+userId、快照、生命周期；仅allowedActions、二次确认、拒单取消原因、自提核验、expectedStatus和错误刷新 | merchantOrders原34项回归保留，API/新轮询测试与浏览器Mock；方案A及真实库存事务未改，历史实测不计本轮 |
| 本轮新增授权：UI-05订单自动刷新/提醒 | orderMonitor/orderSound + OrdersView；3秒周期、跨页status=7队列、首轮历史基线、稳定ID一次提醒/一次声音、0→7才提醒、显式开启声音、行内错误/恢复、隐藏暂停/显示立即、取消/不重叠/版本及会话保护 | orderMonitor/orderRefresh/orderSound专测、HTTP静默/取消/40102/40301与旧会话测试、Chrome/Edge实际定时观察；offset分页无跨页原子快照，瞬时状态不承诺捕获 |
| STAT-01/02、STAT-R01～07 / UI-06 / API-09、32 / TC-30～32、35、42、46相关部分 | 入场Dashboard及已有ECharts适配ChartContainer；StatisticsRange构建北京时间半开日期；卡片/日月双趋势/补零表/前10，金额直接取API；空态与重试会话校验 | statistics API/charts/merchantStatistics专测33项、双浏览器Mock；后端聚合规则静态核对，不自行重算金额或增加指标 |
| REQ-Q08 / UI-06 / API-32 | 保持已批准当前merchantName、商品历史名称/规格；不以当前商品接口覆盖快照 | 完整10行排行、规格和大额金额字符串测试；实际数据库改名/聚合验收未重跑 |
| 权限 / TC-42、44相关部分 | merchant API白名单忽略URL归属；布局会话变化卸载旧页；后端JWT/当前账号/绑定与资源归属独立校验保持；40301禁用与40102失效清当前会话并停轮询，旧响应不清新会话 | 前端Mock及源码静态审计；A/B真实商家、三角色直调仍待另行授权验证 |

最终前端 29 文件、550 项全部通过、生产构建成功；浏览器精确数量以本轮报告和session-browser结果为准。未修改原始 DOCX、六核心表、后端契约、原SQL或依赖文件；未运行后端测试/数据库初始化/测试数据写入，也无Git写操作。完成后停止，不进入Phase12。
