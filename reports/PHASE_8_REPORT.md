# Phase 8 商家订单管理与履约报告

日期：2026-12-08（Asia/Shanghai）。唯一项目目录：`D:\study\cake`；分支：`ydy-dev`。

**验收结论：PARTIAL，交付负责人审核。** 五个商家接口、UI-05、自动化测试、前后端构建及 Chrome/Edge 业务操作已完成并通过。保留既有 REQ-Q05：库存已加到 INT 上限时，无法同时满足全量回补和现有字段上限；本次证明失败会整单回滚，未擅自制定该极端场景的成功取消规则。因此不将这项未决边界写成已解决，也不自动进入 Phase 9。

## 1 目标、授权与需求证据

本次仅实现 ORDER-02/03/04/07 的商家侧、API-07/08/27/28/41、UI-05。顾客支付后商家可以接单、拒单、制作，按配送或自提完成订单，也可取消状态 0/7/1 的未制作订单。统计、排行、平台订单、真实支付、退款审批、外部物流均不在授权范围。

本轮名称采用用户更新任务指定的“Phase 8 商家订单管理与履约”。原 `docs/plan/PHASE_PLAN.md` 中 API-07/27 属 Phase 6，API-08/28/41 属 Phase 7，UI-05 属 Phase 11，原计划 Phase 8 为销售统计。本次不修改该计划、不把统计标为完成。旧 AGENTS 中 Phase 0 限制由本次明确授权覆盖，其余保护规则继续遵守。

已阅读根规则、README、状态、TODO、计划、订单说明、需求基线和追踪矩阵、Phase 6/7 报告，并核对实际需求 DOCX 全部正文和表格。实际文件为《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》，旧 `_V1.1.docx` 名称在当前目录不存在。当前文件为 460 个正文/表格块、24 表，版本/分工/环境文字等与旧基线的 462 块、25 表快照有漂移；本次商家接口、对象、状态机、UI-05 和相关验收内容一致。没有改写原文或全量重写需求基线，没有进行 DOCX 版式渲染验收。

## 2 Git 与实施前检查

- 开始时 `git status --short --branch`：`ydy-dev`，工作区干净。
- 获授权执行 `git fetch origin`；`git rev-list --left-right --count HEAD...origin/main` 为 `0 2`，可快进。
- 执行 `git merge --ff-only origin/main` 成功，由 `ebc9ed6` 快进至 `8b842a8`，未切换分支。
- 当前保留 `ydy-dev`、远程地址和提交历史。没有 reset、clean、stash、rebase、强制合并、commit 或 push。
- 未在旧目录 `D:\study\蛋糕店订单管理系统` 开发；其已有未提交修改未触碰。

实施方案采用独立商家 Controller/Service/请求/经营 VO，扩展已有订单 Mapper，提取原库存回补循环供三类取消共用；前端复用现有请求层、路由守卫、商家布局、分页和错误组件，不搭建新工程、不新增依赖。

## 3 五个 API 的实际实现

| API | 方法与路径 | 实际结果 |
| --- | --- | --- |
| API-07 | GET `/api/merchant/orders` | 仅 MERCHANT；服务器身份 merchantId；QOrder + 可选 userId，全部 AND，倒序分页，返回经营 OrderSummary |
| API-27 | GET `/api/merchant/orders/{id}` | 本店 OrderDetail，含 userId、商品快照、联系方式、地址、生命周期；不存在与他店统一 40402 |
| API-41 | POST `/api/merchant/orders/{id}/accept` | expectedStatus 必填且为 7；7→1；条件更新 id+merchant_id+status，acceptTime 只写一次，不再次扣库 |
| API-28 | POST `/api/merchant/orders/{id}/cancel` | reason trim 后 1～200 字；仅 0/7/1→4；状态 7 为拒单；状态/原因/时间/全量回补同事务；保留 payTime 和 acceptTime |
| API-08 | PATCH `/api/merchant/orders/{id}/status` | expectedStatus/status 必填；仅 1→5、配送 5→2→3、自提 5→6→3；校验归属、原状态、类型和时间未写入 |

QOrder 不新增顾客昵称或电话 keyword；“顾客查询”对应规定的 userId。orderNo 精确匹配、最长 32；startTime/endTime 成对、start<end、跨度不超过 366 天，筛选 create_time 半开区间。所有 ID 保持十进制字符串，金额两位小数字符串，时间 `+08:00` 毫秒格式。OrderSummary 不展开 items，经营 VO 加 userId，既有顾客响应保持不变。

错误继续复用 40402、40905、40906 和现有统一异常。可定位参数错误为 `data.fieldErrors` 字符串数组，无可靠归属时 data=null，无 `_global`。客户端 merchantId 或受保护字段不允许切换归属。

## 4 状态机与生命周期

编码仍为 0 待付款、7 待接单、1 待制作、5 制作中、2 配送中、6 待自提、3 完成、4 取消；orderType=1 配送、2 自提。状态编码不作大小比较。

接单独立写 accept_time；开始制作写 start_time；配送写 delivery_time；备妥自提写 ready_time；完成写 complete_time。所有事件以数据库 `CURRENT_TIMESTAMP(3)` 为准，条件更新避免覆盖已有时间。API-08 不能支付、接单或取消；终态不能改写。

商家 allowedActions：0→cancel，7→accept/cancel，1→start/cancel，5 按类型 dispatch 或 ready，2/6→complete，3/4→空数组。店铺 status=0 不阻止已付款订单处理，账号禁用仍拒绝。

## 5 UI-05 实际实现

路由 `/merchant/orders`，商家导航及登录默认入口已接入。列表显示订单号、顾客 receiver/phone/userId、商品名称规格数量、金额、类型、状态、创建时间及服务器允许动作。支持分页、订单号、顾客 ID、状态、类型及日期范围组合查询。

为遵守 Summary 不展开明细的契约，页面对当前页详情最多四个并发请求生成商品摘要；失败单独提示和重试。详情展示完整快照、单价/数量/小计、总额、联系信息、地址或自提说明、备注、取消原因及全部生命周期时间。

接单、拒单、取消及履约均需确认；理由必填。自提完成须输入并匹配完整订单号和顾客 phone，核验失败确认按钮禁用；API-08 不新增核验字段。页面按 allowedActions 显示按钮，前端仅选择已授权动作的目标值，后端独立复核合法性。

提交加载及入口锁防止连续点击；成功刷新列表和已打开详情；409 关闭过期确认并刷新，500 保留原因；网络错误提供重试。列表和详情各有响应版本保护，切换失败清除旧详情。刷新使用上次生效查询，未提交的无效筛选草稿不阻断操作后更新。未改整站风格、Axios 错误层或依赖。

## 6 数据库、事务与库存

六表、字段、索引、外键和 CHECK 未修改。所有写操作有事务保护。原顾客/支付/超时取消 SQL 仍固定 status=0；商家新增独立条件取消，避免放宽顾客权限。

共享 `OrderInventoryRestorer` 是从原循环提取的相同机制：原订单明细按 product_id 升序锁定，逐件原子加库存，任一回补失败整笔事务回滚。重复取消只返回 40905，不再次回补。

商家取消先读取本次观察状态，再锁订单复核和条件更新。两个操作基于同一旧状态竞争时，状态变化使旧操作返回 40906。接单完成后新发起并观察到状态 1 的取消仍合法；不擅自给 API-28 增加 expectedStatus 请求字段。真实库同步测试验证旧状态取消输给接单/制作时不写订单也不回补。

验证仅使用新建临时 MySQL 实例 `127.0.0.1:3318`、库 `cake_order_system_phase8_test`。通过现有 DatabaseTool 在该空测试库执行既有三份脚本，建六表 74 字段，未重建/清空任何已有数据库，未执行正式或演示种子。浏览器仅用该库中的临时合成商家和顾客。测试及浏览器完成后按本轮准确归属清理夹具，再停止自持服务。

## 7 权限与安全验证

复用 JWT、Spring Security、AuthPrincipal 和数据库当前身份校验。写事务另锁账号复核 role、status、tokenVersion 和 merchant_id 绑定。商家 ID 来自服务器，订单查询、锁单及条件更新均限定本店。

真实测试覆盖匿名、ADMIN/CUSTOMER 访问五商家接口拒绝、跨店查询和操作统一 40402、merchantId 注入拒绝、账号启停/角色/版本/绑定在事务内改变后的拒绝。管理员没有订单经营写入口。无持久明文凭据或 JWT 密钥；随机测试凭据只在验证子进程环境/父进程内存中。

## 8 后端测试及构建

环境：JDK 18.0.2.1（进程 JAVA_HOME=`D:\study\jdk18`）、Spring Boot 3.5.16、MyBatis-Plus 3.5.18、Maven Wrapper / Maven 3.9.11、MySQL 8.0.19、utf8mb4_0900_as_cs、会话 +08:00。没有升级或安装。

| 实际命令（backend 目录） | 结果 | 原始记录 |
| --- | --- | --- |
| `.\mvnw.cmd -B "-Dtest=MerchantOrderRequestsTests,MerchantOrderHttpMySqlTests" test` | 18 执行，失败 0、错误 0、跳过 0；20.872 秒 | `backend/target/phase8-evidence/merchant-order-tests.log` |
| `.\mvnw.cmd -B test` | 486 执行，失败 0、错误 0、跳过 0；34.226 秒，BUILD SUCCESS | `backend/target/phase8-evidence/backend-test.log` |
| `.\mvnw.cmd -B package` | 再执行 486 项全部通过；36.061 秒，BUILD SUCCESS；可执行 JAR 33,999,696 字节 | `backend/target/phase8-evidence/backend-package.log` |

新增 MerchantOrderRequestsTests 6 项、MerchantOrderHttpMySqlTests 12 项，每项含多条件/状态分支。覆盖任务列出的查询、AND、隔离、角色、详情、接单、重复、停店、0/7/1 取消、多商品回补、重复取消、禁止制作后取消、类型分支、状态不匹配、非法迁移、生命周期及 allowedActions。

并发/事务实证包括：双接单、双开始制作各只成功一次；顾客/商家/超时三路取消只回补一次；基于同一观察状态的接单/制作与取消竞争；第二件商品真实 INT 溢出使第一件已回补库存、订单状态、取消原因和时间全部回滚。完整套件含 Phase 1～7 回归，真实库开关已开启，没有以 skipped 代替通过。Surefire XML/TXT 位于 `backend/target/surefire-reports/`。

辅助启动最初一次 Node→cmd 命令包装出现语法错误，未启动 Maven；改用同一 PowerShell 调用现有 Wrapper 后完成上述真实执行。没有为此修改 Wrapper 或系统环境。

## 9 前端测试及构建

环境：Node v24.20.0、npm 11.19.0，已有依赖，未执行安装或修改锁文件。

| 实际命令（frontend 目录） | 结果 | 证据 |
| --- | --- | --- |
| `npm.cmd test -- --reporter=dot` | 14 文件、190 项通过，exit 0，8.86 秒；原 157 + 新增 33 | `backend/target/phase8-evidence/frontend-test.log` |
| `npm.cmd run build` | exit 0，1717 modules，4.91 秒 | `backend/target/phase8-evidence/frontend-build.log` |

新增 API 契约 5 项、页面交互 28 项，覆盖加载/空数据、分页筛选、详情、所有动作确认、理由、自提核验、失败提示、防重复、角色守卫及响应竞态。构建仍有既有主 chunk 超过 500 kB 提示，未为消除提示修改阈值或引入依赖。

## 10 Chrome、Edge 实际浏览器验证

打包 JAR + 真实隔离 MySQL + Vite 代理，使用本机 headless 浏览器及 CDP 真实 DOM 点击、输入和请求，登录页真实 MERCHANT 认证；无接口模拟。Chrome 158.0.8127.38、Edge 158.0.4370.61。

两浏览器各 25 项检查通过：匿名跳登录、真实登录进入 UI-05、商品摘要/顾客信息、完整详情、配送接单→制作→配送→送达、自提接单→制作→备妥→核验完成、错误单号/电话禁止完成、拒单理由必填和取消、保留支付记录、待付款及待制作取消、真实并发 409 提示及刷新、CDP 断网失败与重试、空查询、窄屏无文档横向溢出、无未捕获运行时异常。生命周期完成后再次通过真实 API 核对持久字段。

1440×1000 与 390×844 截图已检查：桌面表格、完整详情、自提核验、拒单确认及窄屏；窄屏表格在卡片内横向滚动，文档本身不横溢。自动化高速操作的短时消息曾叠在截图上，等待消息自然消退后重新取证，未通过隐藏产品元素修饰截图。

证据：`backend/target/phase8-browser/chrome-checks.json`、`edge-checks.json`；各浏览器 `orders-desktop.png`、`detail.png`、`pickup-verification.png`、`reject-confirmation.png`、`orders-mobile.png`，以及 `phase8-evidence/chrome-browser.log`、`edge-browser.log`。验证脚本保留在生成目录 `phase8-evidence/browser-check.mjs`，凭据由进程环境注入，无内置密码。

## 11 新增和修改文件

| 区域 | 新增 | 修改 |
| --- | --- | --- |
| 后端生产 | `controller/order/MerchantOrderController.java`、`dto/MerchantOrderRequests.java`、`entity/MerchantOrderLockRecord.java`、`service/order/MerchantOrderService.java`、`service/order/OrderInventoryRestorer.java`、`vo/MerchantOrderSummaryView.java`、`vo/MerchantOrderDetailView.java` | `mapper/OrderMapper.java`、`service/order/OrderService.java`（只提取原回补循环） |
| 后端测试 | `order/MerchantOrderRequestsTests.java`、`order/MerchantOrderHttpMySqlTests.java` | 无旧测试删除 |
| 前端 | `views/merchant/OrdersView.vue`、`api/orders.test.js`、`merchant/merchantOrders.test.js` | `api/orders.js`、`router/index.js`、`layouts/MerchantLayout.vue`、`views/auth/LoginView.vue`、`auth/login.test.js`、`merchant/merchantCatalog.test.js`、`application.test.js` |
| 文档 | `reports/PHASE_8_REPORT.md` | README、PROJECT_STATUS、TODO、`docs/order/ORDER_MANAGEMENT.md`、`docs/requirements/TRACEABILITY_MATRIX.md` |

后端生产路径相对 `backend/src/main/java/com/cake/platform/`，测试路径相对 `backend/src/test/java/com/cake/platform/`，前端路径相对 `frontend/src/`。共 27 个手写文件有本轮变更，生成目录不提交。

保护：原 DOCX SHA-256 为 `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7`；三份 DDL 的前后哈希分别为 `CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902`、`0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667`、`5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4`，均保持不变。AGENTS、需求基线、正式阶段计划、DDL/种子、应用配置、pom/Wrapper、依赖锁、认证实现和 Axios 核心未改。

## 12 遗留、未通过项目与验收边界

1. **REQ-Q05 未解决，因此阶段 PARTIAL**：INT 上界后成功取消的业务处理需要负责人决定。当前只交付安全回滚，不截断库存、不丢失回补、不擅改增库上限/字段/表。该负向测试通过不等于这项业务矛盾解决。
2. REQ-Q04 的“超时和停店同时发生”错误优先级仍沿用历史实现，本轮不修改顾客支付规则。
3. 当前 DOCX 与旧基线快照存在来源漂移，已明确记录；本轮不擅自更新整份需求转录。
4. 前端既有大 chunk 提示仍保留；生产 TLS、部署、整站 17 页/46 场景及 TC-15 抢最后库存压测不在本轮新增验证中。
5. 本轮无最终失败或跳过的自动化测试；Chrome/Edge 检查均通过。功能实现、源码复审、真实库测试、浏览器操作和视觉检查分别列证，不互相替代。
6. 浏览器四次取证共创建24笔合成订单，完成8笔、取消12笔、4笔保留待制作以验证409冲突；两件商品均从100变为88，与未取消的12笔占库一致。随后按本轮商家ID精确清理，六表恢复0行；JAR、Vite、浏览器及临时MySQL已停止，8080/5173/3318无监听。
7. 自动审批拒绝递归删除临时MySQL目录，仅返回“blocked by policy”，未提供更细原因。本轮没有重试或绕过；`C:\Users\xiaochao\AppData\Local\Temp\cake-phase8-oUFrAA` 保留，实例已停止，库内合成业务夹具已精确清理。该事项不属于测试通过，也未伪称目录已删除。

## 13 下一步及停止边界

请负责人审核商家专项实现、测试、浏览器证据和库存上界待确认项，再决定后续处理。销售统计仍是原计划的后续工作，不因本次报告名而视为已实现或获授权。

**停止于本次 Phase 8 审核交付状态；不进入 Phase 9，不自动提交或推送 Git，不执行正式账号/演示种子。**
