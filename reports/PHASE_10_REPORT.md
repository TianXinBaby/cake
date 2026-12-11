# Phase 10：用户端页面开发与功能补齐报告

日期：2026-12-10（Asia/Shanghai）。项目：`D:\study\cake`。结论：**PARTIAL（建议，待负责人审核）**。

九个授权页面的源码补齐、前端回归、生产构建和模拟 API 双浏览器检查已经完成。强制要求的真实接口联调未执行：正常启动的既有隔离 MySQL 拒绝本轮提供的凭据（1045），没有进入业务 SQL 或夹具阶段。因此本报告不建议整阶段 PASS，不把真实浏览器中的模拟 API 检查计为真实后端联调。完成后停止，不进入 Phase 11。

## 1. 授权、基线与需求依据

负责人已正式接受 Phase 8、Phase 9.1、文档基线同步及原计划 Phase 9 为 PASS。本轮先在 PROJECT_STATUS、TODO、阶段计划中同步该决定；历史报告原始结论和阶段编号保留。

入场执行 `git branch --show-current`、`git status -sb`、`git rev-parse HEAD`、`git log -3 --oneline`：分支 `lihaideyonghu-dev`；HEAD `25b17e1a05046597e35a797788e1a8d4a6a2826b`；工作区干净。最近提交依次为 `25b17e1`、`ecc526c`、`7b40745`，符合用户指定基线。修改前为全部 **294 个受跟踪文件**建立 SHA-256 清单，见 [文件基线](phase10-evidence/file-baseline.json)。

团队完整读取任务列出的 AGENTS、README、PROJECT_STATUS、TODO、阶段计划、需求基线、追踪矩阵、DESIGN_SYSTEM、架构方案、ORDER_MANAGEMENT，以及 Phase 9 基线同步、Phase 9、Phase 9.1 报告。当前实际需求原件《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》的完整正文和 24 张表已只读核对，包括功能、数据字典、接口明细、页面及 46 场景表；没有用旧报告替代源码检查。历史来源文件名和修订日期差异保持原有记录，原件未改。

环境实查为 Node v24.20.0、npm 11.19.0；沿用既有 JDK 18.0.2.1、MySQL 8.0.19、Vue/Vite/Vitest 和 Maven Wrapper。本轮没有安装依赖或软件，没有更改系统环境变量、ExecutionPolicy、认证规则或依赖版本。数据库密码仅用于临时进程环境，未写文件或报告。

## 2. 开发前页面覆盖矩阵

路径均相对项目根目录。COMPLETE/PARTIAL/MISSING/MISMATCH 根据实际功能判定，文件存在不代表完成。

| 页面 | 基线 Vue / 路由 | 既有功能与接口 | 权限 / 原页面测试 | 差异及本轮决定 | 开发前 |
| --- | --- | --- | --- | --- | --- |
| UI-01 登录 | frontend/src/views/auth/LoginView.vue；/login | 账号密码、必填/格式、loading、JWT、禁用/锁定、三角色及安全 redirect；API-01 | 公开；login.test.js 11项 | 顾客默认跳 /orders/mine 与本轮及原文 /merchants 冲突；无注册入口。保留表单与认证逻辑，修跳转并增入口 | MISMATCH |
| UI-02 本店商品 | frontend/src/views/shop/ShopProductsView.vue；/shop/:merchantId | 店名电话地址、分类/搜索/分页、图片/名称/规格/价格/库存/售罄、详情；API-02/16/34 | 公开；shop.test.js 中5项 | 旧店铺/分类请求可覆盖新店；切店仅有提示。保留列表，补请求竞争、错误重试及全局切店约束 | PARTIAL |
| UI-03 我的订单 | frontend/src/views/shop/MyOrdersView.vue；/orders/mine | 本人分页/筛选、明细、allowedActions、成功支付和取消；API-23/24/25/26 | CUSTOMER；orders.test.js 中3项 | 缺演示失败/统一确认、倒计时、时间线、摘要快照与请求竞争；结束日末毫秒遗漏。保留原业务入口补齐 | PARTIAL |
| UI-07 个人中心 | 无 / 无 | API-12/13/14封装已有，但无页面 | 三角色本人；无页面测试，原API测试保留 | 新增唯一 /profile 页面；复用本人接口与角色布局 | MISSING |
| UI-08 注册 | 无 / 无 | API-10白名单封装已有，但无页面 | 公开固定CUSTOMER；无页面测试 | 新增 /register，手机号昵称密码确认、重复手机号、回登录 | MISSING |
| UI-09 确认订单 | frontend/src/views/shop/CheckoutView.vue；/checkout | 单店明细、数量、配送/自提、联系信息、幂等号、后端下单、成功去我的订单；API-06，后续复用24/25/26 | CUSTOMER；orders.test.js 中3项 | cart.add旧行为自动清异店；缺独立混店防御、跨页幂等保留、迟到成功保护；结果依赖第一页。保留成员三下单流程补齐 | PARTIAL |
| UI-10 商品详情 | frontend/src/views/shop/ProductDetailView.vue；/shop/products/:id | 图片/商品/商家/规格/金额/库存/描述、数量和结算入口；API-15 | 公开，选购流程CUSTOMER；shop.test.js 中4项 | 缺晚响应隔离、严格数量/角色限制、统一确认与错误返回入口。保留详情补齐 | PARTIAL |
| UI-12 商家列表 | 无 / 无 | API-33后端已有，无公开列表前端封装/页面 | 公开；无页面测试 | 新增唯一封装、页面 /merchants | MISSING |
| UI-13 店铺详情 | 无 / 无 | API-34封装已有，02/16可复用 | 公开；无页面测试 | 新增 /merchants/:id，当前店分类/商品预览、资料及入口 | MISSING |

原有五页全部保留，没有重建重复模块。没有基线 COMPLETE 页面被无理由重写。新增四页沿用实际 views/shop 结构，没有为了候选路径再建立 customer 工程。

## 3. 页面完成后的覆盖与复用

下表 COMPLETE **仅表示源码、前端测试及模拟 API 浏览器覆盖完成**。九页的真实后端验收均未执行，阶段总判定仍为 PARTIAL。

| 页面 | 最终路径与路由 | 实际补齐 | 前端覆盖 |
| --- | --- | --- | --- |
| UI-01 | 原 LoginView.vue；/login | 顾客默认商家列表；保留ADMIN商家管理、MERCHANT订单管理；注册入口、注册/改密成功提示；排除认证页循环 redirect | COMPLETE |
| UI-02 | 原 ShopProductsView.vue；/shop/:merchantId | 本店查询及归属过滤、旧请求失效、店铺/分类错误重试、明确选购入口及返回商家列表 | COMPLETE |
| UI-03 | 原 MyOrdersView.vue；/orders/mine | 历史商品摘要/明细、时间线、模拟成功/失败确认、原因取消确认、倒计时禁付与受控刷新、409读取真实状态、统一新详情动作、查询及会话竞争 | COMPLETE |
| UI-07 | 新 frontend/src/views/profile/ProfileView.vue；/profile | 三角色本人资料、账号手机号角色只读、昵称/密码互斥修改、原密码及新密码确认、字段反馈、改密清会话重登录；商家只读绑定ID | COMPLETE |
| UI-08 | 新 frontend/src/views/auth/RegisterView.vue；/register | 四个有标签字段、格式/一致性、重复手机号、保留失败输入、防重、成功回登录；提示商家账号由平台创建 | COMPLETE |
| UI-09 | 原 CheckoutView.vue；/checkout | 白名单、同店/数量/手机号校验、配送及自提、精确字符串估价、防重复、跨页面重试复用requestId、迟到响应保护；原有成功跳订单流程保留，独立API-24结果可见 | COMPLETE |
| UI-10 | 原 ProductDetailView.vue；/shop/products/:id | 数量整数/库存校验、售罄/非顾客阻断、匿名登录回跳、公共切店确认、防重复、错误重试及旧详情隔离 | COMPLETE |
| UI-12 | 新 frontend/src/views/shop/MerchantsView.vue；/merchants | 公开启用店铺卡片、关键词搜索、分页、详情入口、加载/空/错误/重试 | COMPLETE |
| UI-13 | 新 frontend/src/views/shop/MerchantDetailView.vue；/merchants/:id | 名称电话地址简介、当前merchantId分类/商品预览、进入本店、不可用店铺及返回入口 | COMPLETE |

个人中心的 User 契约只返回 merchantId，没有店名。页面明确只读显示绑定店铺 ID，没有自造管理接口，也没有把停用店公开资料 404 误判为本人资料不可用。

## 4. 接口与请求/返回结构

沿用统一 Axios 实例、`code/msg/data` 响应、`RequestError` 和 `data.fieldErrors`。以下路径含 /api；封装中的相对路径仍由公共 baseURL 管理。

| API / 页面 | 方法与路径 | 请求白名单 | 使用的 data |
| --- | --- | --- | --- |
| 01 / UI-01 | POST /api/auth/login | username、password | token、tokenType、expiresAt、user；后端角色决定默认跳转 |
| 10 / UI-08 | POST /api/auth/register | phone、nickname、password；无role/status/merchantId/tokenVersion/确认密码 | HTTP201 User，不自动登录 |
| 11 / 公共退出 | POST /api/auth/logout | 既有退出封装 | 既有会话失效行为，复用useSignOut，不改变JWT规则 |
| 12/13/14 / UI-07 | GET/PATCH /api/users/me；PATCH /api/users/me/password | GET无他人ID；PATCH仅nickname；改密仅oldPassword/newPassword | User只读身份信息；改密成功清理旧会话 |
| 33 / UI-12 | GET /api/merchants | page、size、keyword≤60 | Page：records、total、page、size；Merchant名称/简介等公开字段 |
| 34 / UI-13、02 | GET /api/merchants/{id} | 路径十进制字符串ID | Merchant：id/name/phone/address/description/status等公开字段 |
| 02/16 / UI-02、13 | GET /api/products；GET /api/categories | 商品merchantId/page/size/categoryId/keyword；分类merchantId | Product分页、Category数组，当前店铺归属；售罄仍可见 |
| 15 / UI-10、切店探测 | GET /api/products/{id} | 路径ID；不用商家经营API | Product：商家、名称、规格、价格字符串、库存、图片、描述 |
| 06 / UI-09 | POST /api/orders | requestId、merchantId、items[{productId,quantity}]、orderType、receiver、phone、address、remark | 后端OrderDetail；201新建/200重放，金额以服务器为准 |
| 23/24 / UI-03、09结果 | GET /api/orders；GET /api/orders/{id} | page/size/orderNo/status/orderType/startTime/endTime；详情路径ID | OrderSummary分页；详情含商品历史快照、事件、allowedActions、金额 |
| 25/26 / UI-03、09后续 | POST /api/orders/{id}/payment；POST /api/orders/{id}/cancel | 支付仅result=success/fail；取消仅reason | 后端真实状态和动作；失败或409后重新读API-24 |

UI-13 按原页面表保留 API-34/02/16 的映射并集。没有改45个后端接口、六表或新增SKU。所有ID保持字符串；价格和估价均为两位小数字符串，购物车用BigInt分计算，未用Number转换ID或浮点计算估价。

## 5. 关键业务与异常边界

- 切店路由确认取消时 return false，保留原路由/选购；确认后显式清空。store自身拒绝异店追加；结算再次检查所有item.merchantId。旧确认遇到新导航或选购变化不会清空新状态。全局沿用既有 Element Plus 确认；详情防守和订单动作复用 Phase 9 ConfirmDialog。
- requestId及内容签名保存在内存cart。网络、500、40912及跨页面同内容重试复用；提交内容改变或40907时换号。POST白名单排除价格、总额、状态、userId等服务器字段，处理中禁用表单和防重入。迟到成功不会清后来选购、跳转新会话。
- 保留成员三的“成功后转我的订单”流程，不复制支付模块。独立按createdId读取API-24，即使幂等重放旧单不在第一页或列表失败，也可展示后端金额、店名、明细、截止及合法动作；失败可重试。
- 订单摘要接口无items，最多4个并发读取本人详情作历史商品摘要。只用订单快照，不拿当前商品/店名覆盖；新详情同步对应列表状态，避免已支付仍显示旧取消。REQ-Q08排行店名变更不用于普通订单。
- 支付确认明确“模拟支付，不发生真实扣款”，可演示成功/失败；失败与409刷新后端状态。取消原因必填且二次确认；按钮只从allowedActions产生。页面未乐观写订单状态或库存；后续进入店铺/详情会重新查询实际商品库存。
- 截止时间与展示按后端+08:00；计时只禁支付，不自作取消状态。仍待付款时每5秒受控读取详情，单ID不并发、终态停止，失败后可继续取最终状态；这不是修改后端60秒扫描。日期筛选结束日转换为次日00:00，遵循[start,end)并保留366天上限。
- 查询版本、每订单读取版本、卸载及会话快照防止旧响应覆盖新结果。当前会话40102清态并跳登录，公开页携带过期Bearer也适用；原密码错误40101仍保留会话。400字段、403权限、404不可用、409竞争、423锁定、500/网络反馈沿用原安全错误层。未展示散列、真实JWT、凭据或内部堆栈。

## 6. 测试基线、最终回归与构建

执行目录为 `D:\study\cake\frontend`，先读取package.json确认test=vitest run、build=vite build。以下仅统计最后一次有效结果，不累加定向/多次运行。

| 命令 | 实际结果 | 证据 |
| --- | --- | --- |
| 修改前 npm.cmd test | 19文件、339项通过，0失败；20:19:23开始，15.09秒，与Phase9历史数字一致 | file-baseline.json、本轮基线记录 |
| 最终 npm.cmd test -- --reporter=default --reporter=json --outputFile=node_modules/.cache/phase10-evidence/final-tests.json | **22文件、417项通过**，0失败/跳过；20:33:53开始，12.43秒 | [完整日志](phase10-evidence/frontend-tests.log)、[JSON](phase10-evidence/frontend-tests.json) |
| 最终 npm.cmd run build | 成功；1747模块，4.54秒；CSS403.37kB、JS1258.19kB（gzip412.22kB） | [构建日志](phase10-evidence/build.log) |
| git diff --check | 收尾检查通过，LF/CRLF提示单独处理为Git提示 | 收尾静态检查/文件清单 |

净增78项：新accountPages 24、新catalog.phase10 16、新orders.phase10 33、登录原文件增4、catalog API原文件增1。原339项全部保留；原订单测试补模拟确认步骤、以未来截止时间明确测试“可支付”前提，并按真实列表/详情状态一致性修正fixture，没有删除/弱化断言。路由/布局测试按实际四条新增路由和新增本人导航更新。

覆盖账号校验/提权白名单/角色跳转/本人字段/改密会话竞争；双店筛选、售罄、归属及切店；配送与自提、价格白名单、幂等、防重、迟到下单、支付成功失败、取消、actions、超时持续刷新、409、历史快照/时间线、日期半开、大小ID精度、旧查询及新详情同步状态。已有商家、平台、认证、公共组件测试全部随完整回归通过。

开发中出现过旧路由/菜单断言、旧订单fixture、异步测试等待时序失败，逐项修正并重跑。曾一次全量为415通过/1失败，原因是迟到支付测试把新商家页正常GET误算为额外订单请求，改为明确统计订单请求，保留“无新订单查询/无成功提示”断言。最终417项无失败。本轮未重跑后端622项或Maven package，不把历史622项当新结果。

构建仍有大于500kB的chunk提示，未为消除提示重构已验公共基础或升级依赖；生产构建成功不等于性能验收。

## 7. 真实接口联调与数据库保护

初查仅3306有监听，不在本轮隔离授权内，未连接。既有最终JAR存在，但8080/8089及隔离3319均无运行实例；进程中没有数据库/JWT受控配置。用户后续提供凭据后，仅在已获授权的 `backend/target/phase8_2-runtime/mysql-data` 正常启动既有MySQL8.0.19，绑定127.0.0.1:3319，未执行初始化。

连接探测固定 `cake_order_system_phase8_2_test`，要求TLS（sslMode=REQUIRED）、allowPublicKeyRetrieval=false；未用skip-grant-tables、未重置账号或ALTER USER。认证返回 **SQLState28000 / 1045**，因此隔离目标SQL复核和全部业务SQL均未到达，未创建夹具，没有清理任何已有行。没有启动JAR去撞未知数据库，没有执行DDL、正式种子、清库或修改六表。该认证失败不能用来推断正式3306凭据是否可用。

| 本轮要求的真实流程 | 结果 |
| --- | --- |
| 1匿名商家浏览、2顾客注册登录、3进入指定店、4商品规格 | 未执行：无可用隔离连接 |
| 5配送下单、6自提下单、7模拟支付成功、8模拟支付失败 | 未执行；模拟测试有覆盖，不能替代真实HTTP/扣库 |
| 9本人订单、10合法待付款取消、11跨店阻断、12非本人订单拒绝 | 未执行；不借用历史权限/回补证据充本轮联调 |
| 至少两家商家的真实数据 / 真实后端浏览器 | 未执行；浏览器只用了两店模拟数据 |

本轮启动的MySQL包装进程16088及经父PID/命令行确认的子进程29928已停止；最终两PID不存在，3319无监听。因无法认证，使用限定PID终止，**不是凭据认证后的正常shutdown**。没有连接或停止原3306服务。数据目录正常启动/终止会产生运行文件变化，无法在认证失败时证明现有六表内容及结构指纹前后一致；本报告只确认没有执行本轮业务SQL/夹具/DDL，不伪报库内容校验通过。详见 [联调阻塞记录](phase10-evidence/integration-blocker.json)。

## 8. Chrome、Edge与视觉验收

使用真实Chrome/Edge，独立DEV夹具挂载实际业务View，通过内存Axios adapter返回两店数据。**apiMode明确为MOCK，没有连接后端/数据库。** 公共奶油莓红Tokens、图片、卡片、分页、表单、状态/时间线、确认、错误及空态保持既有设计；商家/平台蓝灰定位未重新设计。

| 浏览器 | 尺寸与页面 | 最终结果 | 最终截图 / 运行异常 |
| --- | --- | --- | --- |
| Chrome158.0.8127.108 | 九页全部1366×768及390×844 | 122项PASS | 30张；JS异常0，console警告/错误0 |
| Edge158.0.4370.61 | 同上 | 122项PASS | 30张；JS异常0，console警告/错误0 |

验证唯一h1、横向溢出、长店名/商品名、图片比例、表单错误、路由与角色、分页、弹窗可操作/不超视口、Tab焦点、圈定/ Escape/恢复、加载/空态、两店归属、幂等与金额、模拟支付成功失败、取消、超时、401/403/404/500。逐页双尺寸图片和交互截图由最终JSON的screenshots数组列出；额外早期failure截图保留，不计最终60张。脚本开发时序/转义失败和Edge扩展干扰在说明中记录；最终以禁用外部扩展的自有临时profile重跑，不改产品行为来绕过检查。

生产源码锁定后完整重跑两浏览器；[源码稳定性](phase10-evidence/browser/source-stability.json)核对69份生产源码，运行期间及收尾0变化。执行 `npm.cmd run dev -- --host 127.0.0.1 --port 5180 --strictPort` 与 `node.exe src/shop/phase10-browser.mjs`，自启Vite5180已停止。DEV预览不进入生产入口，且有DEV保护。

原始结果：[Chrome](phase10-evidence/browser/chrome-checks.json)、[Edge](phase10-evidence/browser/edge-checks.json)、[浏览器说明与全截图索引](phase10-evidence/browser/README.md)。代表截图：[商家列表桌面](phase10-evidence/browser/chrome-ui12-1366.png)、[手机长商品名](phase10-evidence/browser/chrome-ui02-390.png)、[个人中心](phase10-evidence/browser/chrome-ui07-1366.png)、[手机订单确认](phase10-evidence/browser/chrome-ui09-390.png)、[手机模拟支付弹窗](phase10-evidence/browser/edge-payment-dialog-390.png)、[订单时间线](phase10-evidence/browser/chrome-orders-paid-390.png)。均为模拟API截图。

## 9. 文件清单、原成果保护与Git

修改22个既有文件；原294个基线文件中272个SHA-256不变，无删除。完整前后哈希见 [文件保护结果](phase10-evidence/file-protection.json)，所有新增/修改/删除路径见 [完整变更清单](phase10-evidence/file-changes.json)。

收尾[静态检查](phase10-evidence/static-checks.json)确认变更均在授权范围、暂存区为空、无删除、本报告链接有效、diff --check通过，自有3319/5180均无监听。新增共89个路径，包含11个前端生产/测试/DEV验收文件、本报告及77个证据文件；其中最终60张截图和早期6张脚本失败截图分别记录，不以截图文件总数虚增验收数量。

上述89为Git非忽略新增路径口径。frontend-tests.log、build.log两份本地完整日志按既有*.log规则被忽略，未改.gitignore或强制暂存；它们在本地可读，另有已列清单的frontend-tests.json及本报告构建结果。证据目录物理文件总数79，未把忽略日志与Git新增路径混算。

| 类别 | 修改的既有文件（相对项目根） |
| --- | --- |
| 当前状态/追踪与使用说明（5） | PROJECT_STATUS.md、TODO.md、README.md、docs/plan/PHASE_PLAN.md、docs/requirements/TRACEABILITY_MATRIX.md |
| API（3） | frontend/src/api/catalog.js、catalog.test.js、orders.js |
| 认证入口（2） | frontend/src/views/auth/LoginView.vue、frontend/src/auth/login.test.js |
| 路由/布局/Store及测试（8） | frontend/src/application.js、application.test.js；frontend/src/router/index.js；frontend/src/layouts/CustomerLayout.vue、RoleLayout.vue、layouts.test.js；frontend/src/stores/cart.js；frontend/src/shop/orders.test.js |
| 已有业务页（4） | frontend/src/views/shop/ShopProductsView.vue、ProductDetailView.vue、CheckoutView.vue、MyOrdersView.vue |

新增生产文件5个：RegisterView.vue、views/auth/validation.js、views/profile/ProfileView.vue、views/shop/MerchantsView.vue、views/shop/MerchantDetailView.vue；新增测试3个：auth/accountPages.test.js、shop/catalog.phase10.test.js、shop/orders.phase10.test.js；新增DEV验收文件3个：shop/phase10-preview.html、phase10-preview.js、phase10-browser.mjs。上述前缀均为frontend/src/。

另新增本报告及reports/phase10-evidence中的日志/JSON/截图/说明。backend/target/phase10-evidence内只有被忽略的临时探测源和运行证据，不属于后端工程源码，未打包或改JAR。frontend/dist及node_modules缓存为既有忽略生成物，没有安装或改锁文件。

原始DOCX、所有原SQL/DDL、AGENTS、DESIGN_SYSTEM/Tokens、全部backend受跟踪文件、Phase8/UI04/UI05、Phase9.1六接口、商家/平台业务View、依赖文件及所有历史报告均哈希不变。直接相关的公共布局只增加已实现的本人资料/商家导航与失效跳转，公共视觉体系保留。没有删除既有测试或历史验收证据。

最终分支仍为lihaideyonghu-dev，HEAD仍为25b17e1a05046597e35a797788e1a8d4a6a2826b；暂存区为空，工作区为本轮上述修改及新增文件。只执行只读Git，没有add/commit/push/merge/rebase/reset/clean/checkout、切分支或init。

## 10. 已知问题、未执行项与审核结论

1. **强制真实联调缺失**：需要可用的获授权隔离后端/数据库受控连接，补齐第7节12步、两店真实数据和真实后端浏览器证据后才能复核PASS。本轮到此交付PARTIAL，不自行放宽数据库安全或改接3306。
2. **范围外后端静态差异**：原始需求phone为大陆手机号；OrderRequests.create仅调用text(phone,20,false)，而03_data_constraints.sql的ck_order_phone有对应CHECK。非法phone='abc'可穿过DTO，推测会在数据库CHECK失败后返回50001而非40001/data.fieldErrors.phone；未真实请求复现，不能写成已实测或可落库。本轮前端已正则阻断，后端未改。建议另行授权补DTO及真实回滚/字段错误测试。
3. 大chunk构建提示保留；未执行生产部署、全46场景、万单性能、真实并发防超卖或本轮真实库存回补。历史后端测试不代替这些项目。
4. 个人中心绑定店铺仅显示本人User契约已有ID；不自造店名或新增接口。原本长期库存容量不足、DEC-01整单回滚、REQ-Q04超时优先均按已有批准规则保留，不额外开发处置。
5. UI-06/16/17、Phase11/12剩余功能、评价/优惠券/积分/收藏/真实支付退款等均未开发。Phase9.1后台统计与平台查询成果受保护。

**建议：PARTIAL。** 九页前端实现与模拟验证完成，真实联调未完成，交负责人审核。本轮工作停止于Phase10，不自动进入Phase11，不提交、推送或合并。
