# Phase 13 补充需求：顾客端「我的订单」实时更新报告

日期：2026-12-11（Asia/Shanghai）。项目：`D:\study\cake`。范围：**Phase 13 补充分项——顾客端 UI-03 我的订单实时更新**。

**结论：本轮补充分项建议 PASS（仅限本补充需求，待负责人审核）。** 完整 Phase 13 系统总验收（TC-01～46 全量、17 页总验收、1 万订单性能、生产部署等）未在本轮授权与执行范围内，不提前通过；Phase 10 原报告及其 PARTIAL 验收结论保持原文，未被提前修改或回写；Phase 11/12 历史 PARTIAL 结论与真实联调欠项同样保持。

## 1. 授权、基线与边界

负责人以“Phase 13 补充需求：顾客端我的订单实时更新”单独授权本轮，明确要求：默认每 3 秒自动刷新、复用现有顾客订单查询接口、不新增后端 API、不修改数据库结构、不引入 WebSocket/SSE/Redis/消息队列、状态变化只提醒一次、首屏建立历史基线、只查询本人订单、继续使用 JWT 与认证上下文、不自动支付/取消/改状态、金额/快照/状态以服务器为准、40908 时刷新状态且禁止继续超时支付、付款超时与 REQ-Q04 规则不变，并完成与 Phase 11 商家端自动刷新的真实双端联调。

- 实际分支 `lihaideyonghu-dev`，HEAD `f3e679bb3781be3d7b916da8d79eacc44c74956c`；入场时工作区已有 Phase 12 未提交成果，全部保留，未被覆盖、删除或清理。
- 本轮未修改 `backend/src`、`database/`、任何 DDL、依赖文件或历史报告；未安装依赖；未执行 Git 写操作（无 add/commit/push/merge/rebase/reset/checkout）。
- 真实联调使用负责人运行时提供的本机 MySQL 凭据，仅连接专用测试库 `cake_order_system_phase2_test`；开发库 `cake_order_system` 未连接、未修改。凭据与明文密码未写入源码、配置、报告或任何证据文件。

## 2. 实现内容

### 2.1 自动刷新

- 复用 `API-23 GET /api/orders`（本人订单分页）与 `API-24 GET /api/orders/{id}`（本人详情），前端默认 **3000ms** 只读轮询；仓库中实际路径、参数与返回结构未改。
- 自动刷新覆盖：订单列表、当前打开的订单详情、本次提交订单（`?created=` 独立结果）、订单状态、订单生命周期时间线。
- 页面显示：最近刷新时间、手动「立即刷新」入口、自动刷新状态（自动刷新中/刷新中/页面不可见已暂停）、网络失败行内提示。
- 轮询周期内串行读取列表与本页缺失摘要/打开详情，任一时刻最多一个在途轮询周期；`AbortSignal` 主动取消、`listVersion`/`detailVersion`/每订单读取版本拒绝旧响应，旧请求不能覆盖较新响应。
- 页面隐藏暂停并中止在途读取，恢复可见立即刷新（不等下一周期）；路由离开、组件卸载、退出登录或身份变化时清理定时器、取消在途请求并清空提醒。
- 自动刷新只使用最近一次成功查询的已应用参数，**不重置分页/筛选**、不覆盖用户正在填写的筛选草稿；不关闭已打开详情；不覆盖取消原因/支付选项等填写内容；支付或取消动作期间暂停轮询，写结果不被旧读响应覆盖。
- 网络异常时轮询使用 `silentError`，只显示单一持久行内提示，不逐次弹全局消息；恢复后继续轮询并清除错误。
- 客户端倒计时仅用于展示与禁用超时支付；到期待付款订单由轮询读取服务器最终状态，客户端不自行写状态。

### 2.2 状态变化提醒

- 首屏/首次成功读取建立历史基线，已有订单静默登记，不误判为状态变化；基线后新出现的订单（如另一标签页创建）静默登记，不算既有订单变化。
- 状态变化按“订单 ID + 状态迁移”去重，同一笔订单的同一次状态变化只提醒一次；同一订单不同状态变化分别提醒；本端自己的支付/取消结果静默同步，避免重复提醒。
- 提醒文案中的状态名称优先使用服务器返回的 `statusName`（后端 `OrderStatus.java` 真实枚举：待付款/待接单/待制作/制作中/配送中/待自提/已完成/已取消），并附带“商家已接单/商家开始制作/开始配送/商品已备妥/已完成/已取消或被拒绝”等语义；本地状态字典仅作旧响应缺少 `statusName` 时的展示兜底。
- 提醒显示在订单页 `aria-live` 区域，可逐条关闭，最多保留 5 条；同一状态变化在后续所有轮询中不再重复出现。

### 2.3 权限与业务保护

- 继续使用现有 JWT 与认证上下文：所有请求复用统一 Axios 实例与认证 Store，40102 等既有会话失效处理保持不变；前端不新增任何身份参数。
- 顾客接口只调用 `/api/orders`、`/api/orders/{id}`、支付/取消既有封装，请求中不发送 `customerId`/`userId` 等归属参数；后端本人隔离、40302/40402 规则未改。
- 不自动支付、不自动取消、不自动修改订单状态：自动刷新周期只做 GET；支付/取消只能由用户确认后触发既有接口，且按钮严格来自服务器 `allowedActions`。
- 金额、商品历史快照、订单状态、生命周期时间全部采用服务器返回；前端不乐观改写订单状态或库存。
- 40908（付款超时）：错误后关闭确认框并刷新服务器真实状态，不重试、不继续发起已超时支付；后端按 REQ-Q04 先提交超时取消再返回 40908 的规则保持不变；30 分钟付款截止与 60 秒后台扫描规则未改。

### 2.4 与商家端联调（Phase 11 UI-05）

顾客真实 UI 下单并模拟支付成功（0→7 待接单）→ 商家 `/merchant/orders` 既有 3 秒自动刷新发现待接单订单 → 商家接单（7→1 待制作）→ 顾客页不手动操作自动看到待制作并提醒 → 商家开始制作（1→5 制作中）→ 顾客自动更新 → 商家确认配送（5→2 配送中）或备妥自提（5→6 待自提）→ 顾客自动更新 → 商家确认送达/自提完成（2/6→3 已完成）→ 顾客自动显示已完成。自提链路另外通过真实 HTTP 完成 7→1→5→6→3 验证。

## 3. 文件清单

### 3.1 修改的既有文件

| 文件 | 变更 |
| --- | --- |
| `frontend/src/views/shop/MyOrdersView.vue` | UI-03 增加轮询刷新状态区、状态提醒区、data 属性；实现列表/详情/本次提交订单轮询、基线/提醒、隐藏暂停/恢复、手动刷新、40102/退出清理、写操作期间暂停与竞态保护；+329/−96 行 |
| `frontend/src/api/orders.js` | `listMyOrders`/`getMyOrder` 增加可选 `{signal, silentError}` 参数，向后兼容；既有路径/参数白名单不变 |
| `frontend/src/merchant/orderMonitor.js` | 通用只读轮询调度抽取到 `composables/orderMonitor.js` 后保留兼容 re-export；`readWaitingOrders` 与商家 Phase 11 行为不变 |
| `PROJECT_STATUS.md`、`TODO.md`、`docs/plan/PHASE_PLAN.md`、`docs/requirements/TRACEABILITY_MATRIX.md` | 增加 Phase 13 补充分项当前状态/待办/计划/追踪，保留历史章节与结论原文 |

### 3.2 新增文件

| 文件 | 用途 |
| --- | --- |
| `frontend/src/composables/orderMonitor.js` | 通用订单只读轮询调度：单在途周期、可见性暂停/恢复、取消与清理（Phase 11 逻辑抽取，商家/顾客共用） |
| `frontend/src/shop/orderRefresh.js` | 状态名称/语义提示、历史基线与去重观察器、列表/详情合并优先级 |
| `frontend/src/shop/orderRefresh.test.js` | 17 项纯逻辑测试（状态名、提醒文案、基线、去重、静默同步、合并优先级） |
| `frontend/src/shop/ordersRefresh.test.js` | 21 项页面级测试（3 秒轮询、基线、各状态更新与提醒、去重、隐藏/恢复、竞争、网络恢复、筛选分页、详情、退出、40908、allowedActions、越权请求边界、草稿保护、动作期间暂停、`?created=` 回归） |
| `frontend/src/shop/phase13-browser.mjs` | 真实浏览器 CDP 联调脚本（真实 Vite + 真实 JAR + 真实 MySQL，无 Mock adapter；不进入生产构建） |
| `reports/PHASE_13_REPORT.md` | 本报告 |
| `reports/phase13-evidence/**` | 本轮测试日志/JSON/截图/真实联调证据副本；`backend/target/phase13-evidence/**` 保存 HTTP 脚本、夹具、数据库审计与运行清理证据（target 为既有忽略目录） |

### 3.3 保护与未改内容

入场前已有的 Phase 12 未提交前端成果、Phase 0～12 历史报告、原始 DOCX（2 份）、`AGENTS.md`、`README.md`、全部 `backend/src`、`database/`、依赖与锁文件均未被本轮写入。`reports/PHASE_10_REPORT.md` 未修改（SHA-256 `6589C2EC…57ADDF`），Phase 10 PARTIAL 结论保持原文。`reports/phase13-evidence/file-protection.json` 记录 186 个受保护文件的本轮末哈希与本轮变更清单。另：会话早期修复 Windows 文件夹权限时由诊断脚本生成工作区根目录 `.acl-recovery/`（ACL 备份/回滚材料，非项目产物），未纳入交付、未删除。

## 4. 自动化测试与构建

执行目录 `D:\study\cake\frontend`，Node v24.20.0、npm 11.19.0、Vite 7.3.8、Vitest 4.1.12；未安装依赖、未改锁文件。

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 修改前基线 `npm.cmd test` | 34 文件、624 项通过（2026-12-11 19:08） | 基线记录同报告 |
| 最终 `npm.cmd test -- --reporter=default --reporter=json --outputFile=../reports/phase13-evidence/final-tests.json` | **36 文件（103 个 describe 分组）、662 项全部通过，0 失败/跳过；exit 0** | [final-tests.json](phase13-evidence/final-tests.json)、[final-tests.log](phase13-evidence/final-tests.log) |
| 最终 `npm.cmd run build` | **BUILD SUCCESS，2358 模块，7.32s；exit 0**；既有 >500kB 提示保留 | [build.log](phase13-evidence/build.log) |
| `git diff --check` | 通过（仅 Git 的 LF/CRLF 提示） | 收尾静态检查 |

净增 2 个测试文件、38 项测试（624→662）；原有 34 文件/624 项全部保留并通过，无删除或弱化既有断言。定向轮询测试 `orderRefresh.test.js`（17）+ `ordersRefresh.test.js`（21）= 38 项，是净增数量的全部来源。

### 4.1 需求测试项映射

| # | 测试要求 | 前端自动化 | 真实 HTTP | 真实浏览器 |
| --- | --- | --- | --- | --- |
| 1 | 首次加载历史订单基线 | orderRefresh 基线/静默登记；ordersRefresh 1 | 本人列表/详情 | R1 基线（商家基线 0，顾客历史订单不误报） |
| 2 | 每 3 秒自动刷新 | ordersRefresh 2 + 共享 monitor 测试 | — | R8/R9 轮询请求时间线 |
| 3 | 商家接单后顾客状态更新 | ordersRefresh 3（含后端 statusName/提醒） | 7→1 accept 后顾客详情/列表 | R2b/R3（接单→待制作 1636/1700ms） |
| 4 | 制作状态更新 | ordersRefresh 4 | 1→5 PATCH 后顾客交叉验证 | R4（start→制作中 697/696ms） |
| 5 | 配送及自提状态更新 | ordersRefresh 5、14（配送/自提两单） | 2 配送链 + 自提 6 链 | R4（dispatch→配送中 1217/1327ms） |
| 6 | 订单完成状态更新 | ordersRefresh 6 | 2/6→3 完成及 completeTime | R4（complete→已完成 310/553ms） |
| 7 | 订单取消和拒绝状态更新 | ordersRefresh 7 | 顾客取消 4；商家取消/40908 场景 | R11（40908 后已取消） |
| 8 | 同一状态变化只提醒一次 | ordersRefresh 8、21；纯逻辑去重 | — | R5（4 次变化各 1 条，多等 6.5s 无重复） |
| 9 | 页面隐藏暂停 | ordersRefresh 9 + monitor 隐藏测试 | — | R7（hidden 4s 内 0 条 `/api/orders`） |
| 10 | 页面恢复立即刷新 | ordersRefresh 10 + monitor 恢复测试 | — | R7（visible 后 5ms 新请求） |
| 11 | 请求竞争保护 | ordersRefresh 11 + monitor 单在途/取消测试 | — | 脚本网络审计未出现轮询写/并发重复（R10） |
| 12 | 网络失败恢复 | ordersRefresh 12 | — | R8（唯一行内错误 1.06/1.10s，恢复 326/2195ms） |
| 13 | 分页筛选保留 | ordersRefresh 13 | — | R6（status=3 跨 ≥2 轮询保留，参数一致） |
| 14 | 订单详情保持打开 | ordersRefresh 14 | — | R4（详情不关闭、时间线新增开始配送/订单完成） |
| 15 | 退出登录清理定时器 | ordersRefresh 15 | — | R13（退出后 4.2s 零 `/api/orders`） |
| 16 | 40908 超时处理 | ordersRefresh 16 | 40908 三连：409/40908→状态4/UNPAID_TIMEOUT→再付 409/40906 | R11（真实 Bearer 探针 409/40908，刷新后已取消且无支付按钮） |
| 17 | allowedActions 正确显示 | ordersRefresh 17 | 待付款 [pay,cancel]；支付/取消/完成后 [] | R10（支付后无支付/取消按钮；写请求审计） |
| 18 | 非本人订单访问拒绝 | ordersRefresh 18（请求边界/安全错误） | 40402/40302/40102 真实码 | R12（customer2 访问 40402、列表隔离） |

## 5. 真实接口与数据库联调

### 5.1 环境与数据

- 前端：真实 Vite dev server `http://127.0.0.1:5173`（`/api` 代理到真实后端），真实业务 View，无 Mock/内存 adapter。
- 后端：既有可执行 JAR `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`（SHA-256 `1FAF9498CAE37BDF1B009987D34679BB9C1B53CF566DBAF01DCBD8CF9852F159`），dev profile，`127.0.0.1:8080`；后端源码未改。为使“超时未付订单”在浏览器 40908 用例前不被后台 60 秒扫描先行取消，仅在本次测试进程启动参数中把超时任务 `initialDelay/fixedDelay` 临时设为 2 小时（`--cake.order.timeout-initial-delay-ms=7200000 --cake.order.timeout-scan-ms=7200000`），生产默认 60 秒配置与代码未改。
- 数据库：本机 MySQL 8.0.19（MySQL80 服务，来自负责人运行时提供的 root 凭据），仅使用专用测试库 `cake_order_system_phase2_test`；开发库 `cake_order_system` 未连接、未修改。
- 夹具（全部为本轮新建，记录精确主键）：3 个账号（CUSTOMER×2、MERCHANT×1，BCrypt 使用本地既有演示哈希）、1 店 1 分类 2 商品、3 笔已超时未付款订单；随后真实 HTTP/浏览器流程再创建订单。夹具由 Lead 写入，浏览器/HTTP 联调后按订单 337～348、商品 233/234、分类/商家/账号精确主键清理，未使用 `TRUNCATE`/`DROP`/DDL，未重置 `AUTO_INCREMENT`。

### 5.2 真实 HTTP 断言

`backend/target/phase13-evidence/phase13-http.mjs`（Node 24 原生 fetch、零第三方依赖）通过真实 `POST /api/auth/login` 获取 JWT（未伪造），完成 **69 项断言全部 PASS**（HTTP 层 69/69；审计合并 10/10）：

- 三角色真登录；错误密码/不存在账号真实错误码。
- 顾客创建配送订单：HTTP 201、后端金额 256.00、状态 0、allowedActions=[pay,cancel]；同 `requestId` 重发返回 HTTP 200 幂等重放。
- 支付 0→7；商家列表发现待接单 → accept 7→1 → PATCH 1→5→2→3；顾客列表与详情逐步交叉验证，生命周期时间由服务器写入且保持。
- 自提订单 7→1→5→6→3，`readyTime` 非空、`deliveryTime` 为 null。
- 顾客取消：状态 4、原因保存、库存回补；重复取消真实 409/40905。
- 40908 三连：过期未付订单支付返回 HTTP 409/code 40908；随后该单状态 4、`cancelReason=UNPAID_TIMEOUT`、`payTime` 仍为空、allowedActions=[]；再次支付返回 409/40906，未支付成功。
- 归属/权限：第二顾客访问第一顾客订单 404/40402；列表携带 `userId` 参数 403/40302；匿名 401/40102；顾客与商家角色互调 403/40302；不存在订单 404/40402；allowedActions 边界全部符合契约。

证据：[http-checks.json](phase13-evidence/integration/http-checks.json)、[http-db-audit.json](phase13-evidence/integration/http-db-audit.json)、[http-run.log](phase13-evidence/integration/http-run.log)。

### 5.3 数据库审计与清理

| 时点 | sys_user | cake_merchant | cake_category | cake_product | cake_order | cake_order_item |
| --- | --- | --- | --- | --- | --- | --- |
| 夹具写入后（HTTP 前） | 3 | 1 | 1 | 2 | 3 | 3 |
| 真实 HTTP 后 | 3 | 1 | 1 | 2 | 6 | 6 |
| 浏览器联调后（清理前） | 3 | 1 | 1 | 2 | 12 | 12 |
| 最终清理后 | 0 | 0 | 0 | 0 | 0 | 0 |

- HTTP 后相对夹具仅 +3 订单/+3 明细（真实创建的配送、自提、取消单），无删除、无既有数据异常；已发生业务字段变化（订单 337 取消、库存按真实扣减/回补）逐项记录在 [db-audit-after-http.json](phase13-evidence/integration/db-audit-after-http.json)。
- 浏览器新增订单 347/348 均完成全链路，345/346 为浏览器 40908 探针真实取消；最终按本轮记录主键精确清理，六表复核 0 行；开发库 `cake_order_system` 行数不变（6/3/16/18），未连接、未写入。
- 证据：[db-audit-before.json](phase13-evidence/integration/db-audit-before.json)、[db-audit-final.json](phase13-evidence/integration/db-audit-final.json)、[cleanup-fixtures.sql](phase13-evidence/integration/cleanup-fixtures.sql)、[runtime-cleanup.json](phase13-evidence/integration/runtime-cleanup.json)。

## 6. 真实双端浏览器联调（Chrome / Edge）

真实无头浏览器、真实源码页面、真实 Vite、真实 JAR、真实 MySQL；证据明确标注 `apiMode` 为 `REAL HTTP backend + REAL MySQL isolated test DB; no mock adapter`。Chrome 158.0.8127.108 与 Edge 158.0.4370.61 **各 120 项检查 PASS、35 张截图、0 JS 异常、0 console 警告/错误**。

| 浏览器 | 结果 | checks | 失败 | 截图 | 证据 |
| --- | --- | --- | --- | --- | --- |
| Chrome 158.0.8127.108 | **PASS** | 120 | 0 | 35 | [chrome-checks.json](phase13-evidence/browser/chrome-checks.json) |
| Edge 158.0.4370.61 | **PASS** | 120 | 0 | 35 | [edge-checks.json](phase13-evidence/browser/edge-checks.json) |

双端实测关键数据（Chrome / Edge，毫秒）：

| 观察点 | Chrome | Edge |
| --- | --- | --- |
| 商家 3 秒轮询发现顾客支付后的待接单订单 | 2194 | 2183 |
| 商家接单完成 → 顾客 DOM 显示「待制作」 | 1636 | 1700 |
| 商家开始制作 → 顾客「制作中」 | 697 | 696 |
| 商家确认配送 → 顾客「配送中」 | 1217 | 1327 |
| 商家确认送达 → 顾客「已完成」 | 310 | 553 |
| 页面隐藏 4s 窗口内 `/api/orders` 请求 | 0 | 0 |
| 恢复可见 → 新请求 | 5 | 5 |
| CDP 离线 → 唯一行内错误出现 | 1064 | 1096 |
| 恢复在线 → 错误消失并继续刷新 | 326 | 2195 |

其余真实浏览器断言：每单 4 次状态变化各恰好 1 条提醒、再等 ≥6.5s 仍为 4 条；打开详情后 dispatch/complete 详情不关闭且 `.cake-timeline` 新增「开始配送」「订单完成」及服务器时间；`status=3` 筛选跨 ≥2 个轮询周期保留、自动刷新请求继续携带 `status=3`；断网期间 0 条全局错误消息、仅 1 条行内提示；每侧恰好 11 条非 GET `/api` 请求（2 登录 + 1 下单 201 + 1 支付 200 + 商家 accept 1 + 3 次 status PATCH + 40908 支付探针 409 + customer2 登录 + 退出登录），无轮询触发的写请求；customer2 访问 customer1 订单 404/40402 且 `data=null`；退出登录后 4.2s 内 0 条 `/api/orders`；390×844 顾客端截图正常。

截图样例：[顾客订单已支付（Chrome）](phase13-evidence/browser/chrome-R1b-order-paid.png)、[商家接单弹窗（Chrome）](phase13-evidence/browser/chrome-R2b-merchant-accept-dialog.png)、[顾客提醒去重（Chrome）](phase13-evidence/browser/chrome-R5-customer-dedupe.png)、[顾客 390×844（Chrome）](phase13-evidence/browser/chrome-R14-customer-orders-390x844.png)、[Edge 断网行内提示](phase13-evidence/browser/edge-R8-customer-offline.png)、[Edge 40908 后已取消](phase13-evidence/browser/edge-R11-customer-expired-cancelled.png)。全部 70 张截图见 [浏览器证据目录](phase13-evidence/browser/)，运行日志见 [browser-run.log](phase13-evidence/browser-run.log)。

### 6.1 联调中发现并修复的真实前端缺陷

修复前 Edge 89 checks/4 失败、Chrome 83 checks/4 失败（失败证据在修复复跑后被删除，不复用为最终证据）。根因：本次提交订单的 `createdOrder` 在支付后仍停留于首次读取的 status=7；`mergeOrderObservations` 让 `createdOrder` 覆盖 `records`/`detail` 的新状态，导致后续轮询观察始终看到 7→7，订单卡状态能更新但**不产生状态提醒**。

修复：合并优先级改为「详情 > 当前列表 > 本次提交独立结果」，`createdOrder` 只补列表缺失订单；新增单元回归（旧 createdOrder 不覆盖新状态）与页面级回归（`?created=` 订单进入列表后仍产生提醒且去重）。修复后前端全量 662 项通过，双浏览器复跑各 120 项 PASS。

## 7. 已知限制与未执行项

1. **完整 Phase 13 未执行**：TC-01～46 全量、全 17 页总验收、1 万订单性能（≤2s）、生产部署/重建说明、完整故障与并发注入均不在本轮授权范围；本轮不构成系统总验收，不修改 Phase 10/11/12 历史 PARTIAL 结论。
2. **非强实时**：API-23 为 offset 分页、无跨请求一致性快照或事件游标；3 秒轮询不承诺推送或强实时，两轮之间的瞬时状态可能未被捕获，大量订单时轮询成本随页数增长。
3. 页面隐藏/恢复使用真实浏览器内 `document.visibilityState`/`visibilitychange` 的 DOM 模拟证据，不是操作系统切窗人工验收；离线/在线使用 CDP 网络模拟，均为真实浏览器行为但需按此口径理解。
4. 浏览器联调脚本为避免 CDP 离线时 Vite dev server HMR 重连刷新清空内存登录态，注入了仅作用于 dev-server ping 的惰性拦截；不改变任何业务请求与产品代码。
5. 40908 夹具依赖受控测试环境：仅本次测试进程把后台超时扫描延后 2 小时以确保过期订单仍待付款；生产默认 60 秒扫描与 REQ-Q04 代码未改。生产环境不会出现该测试配置。
6. 测试库清理为按本轮记录主键的精确删除，保留 `AUTO_INCREMENT` 现值（不重置），未污染开发库；真实 MySQL/HTTP/浏览器证据依赖负责人提供的本机凭据，凭据未入交付物。
7. 既有大 chunk 构建提示保留，未为本需求调整依赖或分包；未做性能/弱网/多浏览器版本矩阵的完整兼容验收。
8. 入场时既有的 Phase 12 未提交成果与本轮改动共同出现在工作区，本轮未提交/推送/合并；最终 Git 核对见第 8 节。

## 8. Git、文件保护与停止点

- 分支 `lihaideyonghu-dev`、HEAD `f3e679bb3781be3d7b916da8d79eacc44c74956c` 未变；仅执行只读 Git 命令，无暂存、提交、推送、合并、reset、rebase、checkout、clean。
- `reports/PHASE_10_REPORT.md` 未修改（SHA-256 `6589C2EC87374984BC8298AF50A4F9CF76CC6452EBF737158EBF4B2CC057ADDF`），Phase 10 PARTIAL 原文保持；Phase 11/12 报告同样未回写。
- 186 个受保护文件（原始 DOCX、`AGENTS.md`、`README.md`、全部 `backend/src`、`database/`、依赖与锁文件、公共文档、Phase 0～12 历史报告）未被本轮写入，哈希与变更清单见 [file-protection.json](phase13-evidence/file-protection.json)。
- 收尾状态：JAR（pid 13344）与 Vite（5173）已停止、无残留监听；浏览器临时 profile 已清理；本机 MySQL80 服务保持运行（本轮未启动/停止该服务）；测试库六表 0 行，开发库行数不变。运行清理证据见 [runtime-cleanup.json](phase13-evidence/integration/runtime-cleanup.json)。
- **本轮补充分项建议 PASS，等待负责人审核。** 完成后停止；完整 Phase 13 最终验收需另行明确授权，不自动进入其他阶段，不自动提交、推送或合并。
