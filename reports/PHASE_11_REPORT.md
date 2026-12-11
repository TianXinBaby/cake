# Phase 11：商家管理端开发与订单自动刷新报告

日期：2026-12-11（Asia/Shanghai）。项目：`D:\study\cake`。结论：**PARTIAL（建议，待负责人审核）**。

UI-04、UI-05、UI-06、UI-11 的前端增量交付、自动刷新和提醒、单元/API Mock/组件测试、生产构建及 Chrome/Edge Mock 浏览器检查已完成。真实数据库业务接口联调及真实多商家直调没有执行，不能建议整阶段 PASS。Phase 10 继续保持 PARTIAL。完成后停止，等待负责人审核，不进入 Phase 12。

## 1. 授权、实际基线与文件保护

本轮依据负责人粘贴的完整 Phase 11 任务执行。负责人已接受 Phase 8、Phase 9.1、文档基线同步及 Phase 9 为 PASS，并特别授权不等待 Phase 10 转 PASS 而直接进入 Phase 11。这是本轮明确例外，不追溯改写原阶段顺序、原始需求或历史报告。

执行了全部要求的只读 Git 检查：`git branch --show-current`、`git status -sb`、`git rev-parse HEAD`、`git log -5 --oneline`、`git diff --stat`、`git diff --cached --stat`、`git ls-files --others --exclude-standard`。

| 检查 | 本轮实际结果 |
| --- | --- |
| 分支 | `lihaideyonghu-dev`，未切换 |
| HEAD | `968c87b0f1283ac2cf5b9e5dd833bf45d73ac7ff`，Phase 10 提交；并非旧 `25b17e1` |
| 最近历史 | `968c87b`、`25b17e1`、`ecc526c`、`7b40745`、`8b842a8` |
| 入场工作区 | 12 个受跟踪文件已修改，另有统计模块、页面、样式、测试、浏览器脚本及 evidence 未跟踪；不是干净工作区 |
| 入场依赖差异 | package.json/lock 已有 ECharts 6.1.0 差异和可用实现，本轮只复用，未安装/升级或修改这两份文件 |
| 暂存区 | 入场与收尾均无差异，无 Git 写操作 |
| 环境 | Node v24.20.0、npm 11.19.0，符合 ENV-01；未改系统环境或 ExecutionPolicy |

入场 461 份既有文件的 SHA-256 见 [本轮文件基线](phase11-evidence/session-file-baseline.json)。该清单针对本轮入场工作树，包含未提交成果，不能与 HEAD 差异混为一谈。收尾 **445 份不变、16 份授权文件增量修改、0 份缺失**；逐文件变更新增清单见 [保护结果与文件清单](phase11-evidence/session-file-protection.json)。没有删除既有文件；本轮只增量修改授权前端及四份同步文档并新增报告/证据。原 DOCX 当前 SHA-256 仍为 `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7`。

团队按分块方式完整阅读指定 AGENTS、README、PROJECT_STATUS、TODO、阶段计划、需求基线、追踪矩阵、DESIGN_SYSTEM、架构、订单、商品分类说明及 Phase 8 最终验收、9、9.1、10 报告。原 DOCX《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》的商家商品、分类、库存、状态、接口、页面、统计与验收正文和相关表格通过只读 ZIP/XML 核对；历史转录未替代原件。需求基线 B001～B462 及批准 ENV-01/DEC-01/REQ-Q08 保持。

## 2. 四页开发前审计矩阵

COMPLETE 表示对应审计项完整；PARTIAL 表示已有主体但存在交互或验收缺口；MISSING 表示没有实现；MISMATCH 表示与已确认要求不符。页面是否有文件不决定完成状态。

| 页面 | 实际 Vue / 路由 | API 与已有功能 | 缺失、差异与原测试 | 权限与开发前结论 |
| --- | --- | --- | --- | --- |
| UI-04 商品管理 | `frontend/src/views/merchant/ProductsView.vue`；`/merchant/products` | API-03/04/05/17/18/19/29/30；分页搜索、分类/状态、商品字段、新增编辑、上下架删除、独立库存和公共弹窗已存在 | 40911 后最新库存读取失败仍可能沿旧 expectedStock 重提（MISMATCH）；详情等待期间写入口互斥、旧会话写响应及分页证据待补。与 UI-11 共用 merchantCatalog 入场 42 项，其中 1 失败 | 前端 MERCHANT 守卫、API 白名单、后端绑定店铺资源校验；页整体 PARTIAL |
| UI-05 订单管理 | `frontend/src/views/merchant/OrdersView.vue`；`/merchant/orders` | API-07/27/41/28/08；Phase 8 的本店查询筛选、详情商品快照、生命周期、allowedActions、接单/拒单/履约与自提核验已存在 | 自动刷新/提醒/声音 MISSING；不重写既有履约。入场 merchantOrders 34 项及 orders API 5 项通过 | 无客户端 merchantId 入口；本店 API、后端独立校验；页整体 PARTIAL |
| UI-06 数据统计 | 入场未跟踪 `frontend/src/views/merchant/DashboardView.vue`；`/merchant/dashboard`，路由/导航已接入 | API-09/32；日月范围、服务器卡片/零桶、双趋势、前十、当前店名及商品快照、既有 ECharts/ChartContainer 适配已存在 | 重试未统一检验会话可用性（MISMATCH）；补明确零完成订单空态。入场 API 4、图表 4、页面 19，共 27 项通过 | 参数仅日期/粒度，不发送 merchantId；页整体 PARTIAL，不能因文件齐全视为真实后端已验收 |
| UI-11 分类管理 | `frontend/src/views/merchant/CategoriesView.vue`；`/merchant/categories` | API-19/20/21/22/31；名称排序状态、增改启停删除、40901/40909、防重复与公共弹窗已存在 | 旧会话写响应隔离、并发重名/删除/后端错误证据待补；商品数量接口未提供，页面未伪造 | 同 UI-04 绑定及资源约束；页整体 PARTIAL |

API-30 商品上下架、API-31 分类启停均为原 DOCX 与现有后端已有接口。粘贴任务的简写接口列表未列出两者，但功能要求明确包含，故继续调用已有接口，不新增 API。

## 3. 原计划逐项验收映射

| 原 Phase 11 计划项 | 本轮交付及证据 | 状态 |
| --- | --- | --- |
| 本店商品分页、编辑回显、上下架、独立库存增减 | 原 ProductsView 增量修复；catalog API/validation/页面测试及浏览器操作 | 前端 COMPLETE，真实接口 MISSING |
| 分类名称排序启停删除、关联约束反馈 | 原 CategoriesView；409/404、重复提交/错误回显、浏览器 Mock | 前端 COMPLETE，真实约束联调 MISSING |
| 订单筛选详情、接单拒单制作配送备妥完成、取消原因、自提核对 | 原 Phase 8 履约原样复用并回归；只按 allowedActions、确认后写 | 前端 COMPLETE，真实履约链本轮 MISSING |
| 本店日/月销售、热销前十 | API-09/32 原契约、服务器金额/零桶、StatisticsRange/StatCard/ChartContainer | 前端 COMPLETE，真实统计联调 MISSING |
| 三角色/双商家隔离、资源归属 | 前端 Mock、布局会话测试、接口白名单；后端安全链和归属 SQL 静态核对 | PARTIAL，真实 A/B 及三角色直调未执行 |
| 确认操作、异常/并发、视觉和生产构建 | 单元及 Mock 竞争测试、双浏览器三尺寸、生产 build | 授权前端验证 COMPLETE；数据库真实并发未重跑 |
| 原计划真实 API/E2E：TC-08～11、18、23～28、30～32、42、44/45 商家部分 | 测试定义/历史报告/前端相关断言保留，不将相关部分扩大为完整场景验收 | PARTIAL |
| 本轮新增订单实时更新与提醒 | 3 秒前端轮询、全队列、去重、声音及生命周期清理，见第 6～8 节 | 前端 COMPLETE；现有 API 限制保留 |

## 4. UI-04 与 UI-11 交付

商品列表和表单保留原业务结构，继续使用分页、名称搜索、分类/状态筛选、图片、名称、规格、金额、库存及状态。普通编辑仍通过 PEdit 白名单，仅商品字段，不提交 stock、merchantId 或后端管理字段；新建可选初始库存仍遵循既有 PCreate，不把新建与普通编辑混同。

库存独立入口继续使用 `{delta,expectedStock}`。正负非零整数、安全整数及结果 0～2147483647 校验、零/小数/越界拒绝、库存不足、40911 均保留。修复冲突刷新失败路径：标记商品基准已过期，保留 delta，确认按钮改为“重新获取库存”；此动作只 GET，成功显示最新库存后仍须再次确认才 PATCH。关闭重开也不能绕过过期标记。不静默重试写入，不修改方案 A：任一商品库存回补溢出时整笔取消事务回滚。

编辑详情读取等待期间禁用其他写入口，避免并列弹窗。商品/分类写成功及错误响应先核对发起会话，旧账号响应不能提示新商家成功或触发新商家刷新。分类继续按后端处理重复名、已关联商品不可删、存在上架商品不可停用；未新增商品计数接口或绕过约束。

最终 catalog 定向 `merchantCatalog.test.js`、`validation.test.js`、`api/catalog.test.js` 为 3 文件 131 项通过，其中页面 57 项；入场页面实际 42 项，净增 15，数字以入场 JSON 为准。商品/分类 Mock 不证明真实库约束与锁竞争。

## 5. UI-05 既有订单履约保护

继续使用 API-07 `GET /api/merchant/orders` 的 QOrder+userId 和 API-27 `GET /api/merchant/orders/{id}`；Summary 不含 items，因此从本页详情生成商品摘要。普通前台加载最多四个摘要读取；轮询周期内串行读取，避免轮询请求重叠。筛选按 create_time 北京时间半开范围，结束日转为下一日零点；保留用户当前分页及已应用条件。

接单 `POST /{id}/accept` 仅 expectedStatus；拒单/取消 `POST /{id}/cancel` 仅 reason；履约 `PATCH /{id}/status` 仅 expectedStatus/status。操作入口严格来自 allowedActions，所有重要动作确认，取消/拒单 1～200 字原因，自提核对订单号和顾客电话。状态规则由后端验证，不在轮询中执行写操作。订单详情包含历史商品名规格金额、地址或自提、备注、取消原因和全部生命周期时间。

保留原 34 项 merchantOrders 回归，包含完整配送/自提链、重复提交、409 状态冲突、50001 整笔回补失败下的原因和详情保留。测试夹具仅补独立待接单扫描；原履约断言仍针对屏幕列表，未删除、跳过或削弱业务断言。

## 6. 自动刷新与新待接单提醒

`merchant/orderMonitor.js` 负责默认 3000 毫秒周期、单个在途周期、可见性与取消；`OrdersView.vue` 复用原请求/列表/详情。完成一个周期前后续定时 tick 不排队、不重叠；网络慢时实际更新间隔可以超过 3 秒，不承诺硬实时。

首次加载屏幕列表，再独立顺序扫描 `{page,size:100,status:7}` 的全部待接单队列，按稳定字符串订单 ID 去重。size=100 为后端现有上限。计数来自完整扫描的 total，校验各页 total 一致、去重 ID 数等于 total；变化或不完整时保留上次已确认数量并显示失败，不伪造新数。

状态编码已核对原 DOCX 3.3.1、后端 OrderStatus 和支付/接单实现：0 待付款，支付成功 0→7 待接单，商家接单 7→1。只有待接单队列中的新 ID 才提醒。首次完整队列只建立历史基线；待付款不加入已提醒集合，后续变为 7 仍能提醒。同一 ID 在分页、筛选、状态刷新、关闭提醒或暂离待接单后返回时均不重复提醒或播放声音。

提醒展示编号、服务器金额、API-27 商品历史摘要及查看入口；可关闭提醒，不清除去重记录。摘要网络失败或读取被取消时收束为“商品摘要暂不可用，请查看订单。”，不会永久加载，也不影响查看完整订单。

自动刷新使用已应用的查询参数，不重置页码/筛选输入；不关闭详情，不清空拒单/取消草稿，不覆盖未提交表单。写操作开始先中止在途读取并递增版本，写完成复用原刷新；写入期间不轮询。列表/详情分别维护取消和版本，旧响应不能覆盖新请求或重开后的详情。

**既有 API 能力边界：** API-07 是 create_time/id 排序的 offset 分页，没有跨请求一致性快照或事件游标。校验可发现部分翻页变化，但同 total 的成员替换仍可能跨页漏读；下轮继续扫描。两轮之间进入又离开 7 的瞬时状态可能无法捕获。不能称为推送、强实时或绝不漏报。大量待接单需要约 ceil(total/100) 次队列读取，另有当前页详情；本轮没有增加接口或做大数据压测。

## 7. 提示音、网络与生命周期安全

项目公共资源没有既有订单音效。本轮 `orderSound.js` 使用浏览器 Web Audio 生成短提示，不加资源下载或依赖。只有用户点击“开启提示音”才创建/恢复 AudioContext；默认不开启。一个新 ID 一次短声调度；开启失败、浏览器 suspended、播放/关闭异常均安全降级为页面提示。没有物理音箱听验，浏览器证据仅证明 API 调度和降级。

轮询与相关背景详情使用现有 Axios 实例、Bearer 和白名单，显式传递 AbortSignal/silentError。主动取消不弹系统错误，背景网络错误只在行内显示且自动恢复，不连续弹全局消息。40102 与后端 AuthErrorCode 的 40301 已禁用账号均只清理发起请求的当前会话，触发布局卸载和停轮询；旧账号迟到错误不能清新登录。普通非轮询错误仍沿用原提示。

隐藏时中止并暂停，恢复可见立即读；用户手动暂停保持暂停，允许主动手动刷新；路由离开、卸载、退出或身份/角色/启停变化时停止定时器、取消读取、清通知和音频资源。若可见性恢复时旧请求尚未结束，先等待旧周期收束再立即续刷，旧 valid 已为 false。

## 8. UI-06 统计及权限隔离

API-09 `GET /api/merchant/stats/sales` 仅 granularity/startDate/endDate；API-32 `GET /api/merchant/stats/hot-products` 仅 startDate/endDate。两者共用公共 StatisticsRange 的北京时间半开范围，日/月/366 天及十二月规则由现有规范与后端约束决定。totals/series/items 全部直接取后端，不在前端汇总金额覆盖返回值，不添加新指标。

仅完成订单、complete_time、主订单金额不重复和服务器补零均通过服务/Mapper 静态核对，本轮没有重跑后端聚合。页面保留零桶和图表文字表格，零完成订单增加明确 EmptyState；TOP10 展示排名、商品名称/规格、销量和已有金额。REQ-Q08 继续是当前商家名和历史商品快照，普通订单商家名仍是订单历史快照。统计所有查询/刷新/重试统一验证当前可用商家会话。统计定向 3 文件 33 项通过。

前端不提供或发送 merchantId 切店，URL 参数被白名单排除，布局在身份变化时卸载旧页；匿名、ADMIN、CUSTOMER 的路由和请求交互由 Mock 覆盖。后端独立证据：MerchantOrderController 的 MERCHANT 要求；AuthenticationService 每请求读取当前账号/启停/tokenVersion/角色；MerchantOrderService 重验绑定，OrderMapper 强制 merchant_id；统计请求拒绝客户端 merchantId。以上为静态及历史证据，不能当本轮真实直调通过。

## 9. 本轮测试、构建及浏览器

所有命令均在 `D:\study\cake\frontend` 实际执行，无安装依赖、无后端或数据库测试。

| 命令 / 检查 | 结果及证据 |
| --- | --- |
| 修改前 `npm.cmd test -- --reporter=json --outputFile=../reports/phase11-evidence/session-baseline-tests.json` | 26 文件、472 项；470 通过、2 失败、0 跳过，exit 1。初始化路由测试漏统计路由；旧会话分类测试误期望已卸载的 select 仍有空选项 |
| catalog 定向测试 | 3 文件、131 项全通过；商品/分类相关新增及原边界回归 |
| statistics 定向测试 | 3 文件、33 项全通过；金额/日期/零桶/前十/快照及重试权限 |
| monitor/sound 定向测试 | 2 文件、38 项全通过；周期/并发/可见性/清理、分页不一致和音频降级 |
| 最终 `npm.cmd test -- --reporter=json --outputFile=../reports/phase11-evidence/session-final-tests.json` | **29 文件、550 项通过，失败/跳过 0，exit 0**；见[最终 JSON](phase11-evidence/session-final-tests.json) |
| 最终 `npm.cmd run build` | **成功，exit 0**；见[构建日志](phase11-evidence/session-build.log)；保留 >500kB chunk 提示，未为消提示扩展优化范围 |
| `npm.cmd run dev -- --host 127.0.0.1 --port 5182 --strictPort`；`node.exe src/merchant/session-phase11-browser.mjs` | Chrome 158.0.8127.108、Edge 158.0.4370.61 **各154项通过、37张最终截图、0失败/JS异常/console警告错误**；各77份生产源码前后哈希不变。内存 Axios Mock，详见[浏览器说明](phase11-evidence/session-browser/README.md)、[Chrome JSON](phase11-evidence/session-browser/chrome-checks.json)、[Edge JSON](phase11-evidence/session-browser/edge-checks.json) |
| `git diff --check`、保护哈希与链接核对 | 收尾静态检查通过；精确清单见保护结果；Git 的既有 LF/CRLF 提示不表示执行 Git 写操作 |

测试计数不累计多次运行，Phase 10 历史 417 及 Phase 8/9/9.1 后端测试不计入本轮。修改前 472 含未提交 Phase 11 测试，不能伪称为 Phase 10 的纯基线。原 merchantCatalog 旧会话断言改为“页面卸载或空选项均可，但不存在任何非空旧分类选项，且不能打开表单”，保留安全目标；初始化测试仍精确断言完整路由列表，仅补已有 dashboard。

新增 15 项 OrdersView 集成测试、24 项监控器和 14 项音频测试，配合既有回归验证待付款/待接单、提醒和声音唯一、跨 100 条分页、已应用条件与草稿/详情保留、手动/暂停、网络失败恢复、请求不重叠、旧列表/详情竞争、履约写入期间停读、离开/退出/40301停读、摘要中断收束及 merchantId 不进入请求。API/HTTP 测试验证 signal/静默、取消与新旧会话。

浏览器覆盖 UI-04/05/06/11 在 1366×768、1920×768、390×844；页面无整体横向溢出，表格在容器内滚动，窄屏长表单在弹窗内纵向滚动，导航可折叠，操作及焦点可用。检查真实既有 ECharts SVG、商品/分类/库存/履约和提醒。隐藏/恢复采用明确模拟 visibilityState/visibilitychange，不冒充操作系统切窗人工验收。音频拒绝由夹具模拟，普通点击/AudioContext 确在真实浏览器运行。

准备过程中库存回补失败脚本在错误文案出现后过早断言按钮 disabled，发生时序失败；仅增加等待恢复，保留失败证据。源码变化期间的中间结果不算最终稳定版本；最终浏览器比较生产 Vue/JS/CSS 前后哈希，报告以最终 JSON 为准。未修改产品规则或放宽断言来获得通过。最终[运行清理证据](phase11-evidence/session-browser/runtime-cleanup.json)确认本轮 Vite 5182 已停、最终自有浏览器 profile 进程均结束；未停止其他开发服务。

## 10. 本轮文件清单与旧成果保护

相对入场新增/修改以保护清单为准；`git diff` 同时包括上一轮尚未提交成果，不能全部归为本轮新写。

- 修改既有前端 12 份：`src/api/http.js`、`http.test.js`、`orders.js`、`orders.test.js`；`src/application.test.js`；`src/merchant/merchantCatalog.test.js`、`merchantOrders.test.js`、`merchantStatistics.test.js`；`src/views/merchant/ProductsView.vue`、`CategoriesView.vue`、`OrdersView.vue`、`DashboardView.vue`。
- 新增前端 8 份：`src/merchant/orderMonitor.js`、`orderMonitor.test.js`、`orderSound.js`、`orderSound.test.js`、`orderRefresh.test.js`；独立 DEV 验收 `session-phase11-preview.html/js`、`session-phase11-browser.mjs`，不进入生产入口。
- 修改文档 4 份：PROJECT_STATUS、TODO、docs/plan/PHASE_PLAN、docs/requirements/TRACEABILITY_MATRIX。新增本报告。
- 新增 evidence：session 文件哈希、前后测试 JSON、定向 JSON、构建日志、session-browser 的最终/尝试结果、稳定哈希、观察值、截图与说明；完整路径逐项列在保护清单。没有删除文件。

原 package.json/lock、Phase 9 公共组件与当前布局/路由的入场版本、原统计 API/图表适配、Phase 10 用户页面/专测/报告、全部原 DOCX/SQL/DDL/后端源码与历史证据均保持入场哈希。共享 HTTP 仅做本轮必要的背景读取/取消/失效会话处理，原回归全部通过。此前已修改的 ChartContainer、MerchantLayout、router、package/lock 和旧 browser 证据既未回滚，也未由本轮继续修改。

## 11. 未执行的真实验收及后续精准授权范围

本轮没有启动后端或 MySQL、没有连接 3306 或线上库、没有初始化/DDL/ALTER、没有账号密码修改、没有测试业务数据写入/清理，也没有通过关闭鉴权绕过 Phase 10 的 1045。1045 是 Phase 10 报告记录的历史事实，本轮未重试连接，不声称已经解决。

后续若负责人单独授权真实验证，需先确认正常鉴权连接、唯一目标库及测试窗口；优先使用可用的既有隔离库。若指定仍为 `127.0.0.1:3306/cake_order_system`，必须明确授权本轮测试商品/库存/分类/订单/模拟支付字段的业务写入与精确清理后才能执行。当前以下只是待批计划，未执行：

| 所需数据 / 动作 | 影响范围 | 精确清理约束 |
| --- | --- | --- |
| 两个专用测试商家账号及绑定、两个顾客，或负责人提供的专用可重置账号 | 六核心表中的本轮专用账号/商家；不改其他成员账号或真实密码 | 先确认专用性，登记创建返回ID；复用账号不删除、不记录密码 |
| 每店一个专用分类、两件独立规格商品，库存与状态变更 | 仅本轮 ID、测试名称前缀和所属商家一致的记录 | 记录所有写前/写后及返回ID，不按名称模糊匹配，不重置AUTO_INCREMENT |
| 配送/自提完成、拒单/取消、待付款→待接单、库存和状态冲突 | 仅登记的本轮订单/明细及本轮商品库存；模拟支付是既有订单字段，没有新增支付表 | 只按本轮订单ID先删明细后删订单；再删除本轮商品、分类，最后删除仅本轮新建商家/账号；每级核对创建记录和归属，异常不扩大删除 |
| A/B 店和三角色直调、真实统计与浏览器 | 本轮测试资源及只读 API；不启用旧的全库超时扫描测试夹具 | 测试结束核对非本轮行与结构指纹不变；若复用专用商品则仅在确认无外部依赖后恢复事先登记状态，不能覆盖并发真实业务变更 |

该计划不构成执行授权；未得到单独授权前不连接/写入/清理。缺少真实接口、真实约束竞争和多商家/角色直调是本轮 **PARTIAL** 的强制验收缺口。Phase 10 的手机号 DTO 静态差异、已接受的长期库存容量业务边界和其他成员待办保持，未顺便修后端、扩展平台页面或进入 Phase 12。

## 12. 最终建议与停止点

授权前端交付和可执行验证已完成。阶段建议 **PARTIAL**，等待负责人审核四页、自动刷新、Mock 浏览器证据及未执行的真实验收。Phase 10 不转 PASS。分支和 HEAD 保持，未暂存、提交、推送、合并、重置、清理、切换或 stash。完成后停止，不自动进入 Phase 12。
