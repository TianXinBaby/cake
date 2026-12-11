# Phase 8.2：库存回补溢出规则实施与商品库存调整修复

日期：2026-12-08（Asia/Shanghai）。项目名称：基于 Spring Boot 与 Vue 的蛋糕店订单管理系统。

**交付状态：PARTIAL（功能、回归、构建及双浏览器验证通过；存在一项执行偏差，待负责人审核）**。本轮仅实施负责人批准的方案 A 和 UI-04 合法负数 delta 修复。新隔离空库初始化实际执行了原约束脚本中的 11 条 ALTER TABLE，与本轮命令禁令不符，详见第 15 节；不能以技术测试通过覆盖该偏差。不代负责人宣布 Phase 8 最终验收通过，不进入 Phase 9。

## 1. 项目、Git 与授权基线

| 项目 | 开发前实查 |
| --- | --- |
| 唯一项目路径 | `D:\study\cake` |
| 当前分支 | `lihaideyonghu-dev` |
| 基线 HEAD | `7b40745e7877b8e05d30bce5e2d99a87f0e952b4` |
| 远程 | `https://lihaideyonghu@github.com/TianXinBaby/cake.git`，fetch/push 地址一致 |
| 工作区 | `git status -sb` 显示当前分支跟踪 origin 同名分支，无未提交修改 |
| 最近提交 | `7b40745 feat(order): 实现商家订单管理与履约`；Phase 8 报告、Phase 8.1 提案及现有实现已存在于此基线 |
| 本地提交身份 | 只读核对为用户指定开发账号，未修改配置 |

执行了用户指定的 branch/status/remote/log/config 只读检查及 `git rev-parse HEAD`。未执行 fetch、分支切换、初始化、暂存、提交、推送、合并、PR 或其他 Git 写操作；没有使用旧项目目录。

已阅读 AGENTS、README、PROJECT_STATUS、TODO、阶段计划、需求基线及追踪矩阵、数据库设计/字典/索引约束、商品和订单说明、Phase 5/6/7/8 报告及 Phase 8.1 提案。根目录实际需求文件是《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》，与旧基线文件名不同；只读提取正文/表格并核对 ORDER-04/06、BR-07～12、API-25/26/28/29、50001、库存字典和相关验收场景。原件不改，历史转录漂移不在本轮全量修订。

AGENTS 仍保留 Phase 0 当时的授权和 Git 勘察记录；本轮以用户明确的 Phase 8.2 授权为执行边界，未改写该历史文件或正式阶段计划。

## 2. 负责人批准的方案 A

在需求基线现有补充表单列 **DEC-01（2026-12-08）**，保留原 DOCX 和历史提案。

任一商品取消回补后的库存超过 `2147483647`，拒绝本次取消或拒单，整笔事务回滚。订单状态、取消原因、取消时间、支付时间、已发生的接单时间及全部相关商品库存保持此次尝试前原值。恰好达到上限可以成功；不截断、不少补、不部分提交、不跳过商品、不异步补库、不把失败当成功。

只有真实业务依据支持的库存变化，才可使用既有 API-29 调整后重新请求取消；不得虚构损耗、伪造库存或直接改开发库绕过上限。调整与取消是两笔独立事务，已提交调整不会因后续取消失败撤销，也不能保证重试一定成功。没有实施扩容方案 B 或预留容量方案 C。

## 3. 原有代码检查结果与复用

原 Phase 8 已有取消状态条件、外层事务、原明细回补、升序处理与失败整体回滚，全部优先复用。缺口是共享恢复器没有显式 long 容量检查，回补 UPDATE 没有结果范围条件；原逻辑依赖数据库越界失败，无法提供准确的容量提示。

| 对象 | 本轮结果 |
| --- | --- |
| `MerchantOrderService.cancel` | 原观察状态、订单锁、身份复核、0/7/1 条件取消及同事务回补保留 |
| `OrderService.cancelLocked` | 顾客取消、超时与支付触发取消仍复用同一恢复器；原 status=0 限制保留 |
| `OrderTimeoutService` | 原逐单事务、异常隔离和下轮扫描重试保留 |
| API-29 | DTO/服务/SQL 已支持负 delta、long 计算及 expectedStock 条件更新，完全未改 |
| 全局异常处理 | 保留原公共响应和未知故障安全处理，未重写 Handler |
| UI-05 | 已有失败保留详情/原因、防重入及刷新机制，页面生产文件未重写 |

## 4. 共享库存回补实现

仅修改 `OrderInventoryRestorer` 和 `OrderMapper` 两个后端生产文件。原明细仍在取消事务内读取并锁定；以 `TreeMap<BigInteger,Long>` 按商品累计回补数量，随后依商品 ID 升序读取 `stock FOR UPDATE`。计算 `long restoredStock = (long) currentStock + restoreQuantity`，验证允许范围后才执行回补。

数据库仍原子执行 `stock=stock+quantity`，并增加 `quantity>0` 与 `stock+quantity BETWEEN 0 AND 2147483647` 条件。影响行数必须为 1；缺失商品或其他更新失败沿原通用失败回滚。Java 检查没有替代数据库条件，没有修改库存字段类型或约束。

同单同商品仍受 `uk_item_order_product(order_id,product_id)` 唯一约束，明细 quantity 为 1～99。long 聚合只提供防御性累计保护，不新增明细模型、表或业务规则。

## 5. 事务与真实并发安全

沿用原 `TransactionTemplate`，没有新增嵌套事务。订单条件更新、商品行锁、预检查和更新均在同一取消事务内；运行时异常传播到原事务边界，后商品失败会撤销前商品已经执行的 UPDATE 和订单生命周期修改。

订单锁及身份锁的原先后关系保留；回补商品继续按 ID 升序，没有引入反向锁顺序。真实 MySQL 两方向竞争分别验证：取消持商品锁时 API-29 等待，取消提交后旧 expectedStock 返回 40911；API-29 先持锁增到上限时，取消等待后读取已提交库存，返回 50001 并回滚前商品及订单。闩锁仅安排线程时序，SQL/事务均真实执行，`Future.get(200ms)` 超时验证竞争未完成；未采集数据库锁等待表，不将其写成已采集证据。

保留原拒单与接单/制作竞争、顾客/商家/超时三路取消一次回补，以及停店历史订单规则。不改变支付超时与停店同时发生时的既有优先级。

## 6. 错误码与响应

明确容量不足沿用需求及提案已有的 **HTTP 500 / code 50001**，公共结构仍为 `code/msg/data`，`data` 沿原系统失败契约保留唯一的 `requestId`（UUID）。恢复器私有静态描述符委派原 `CommonErrorCode.INTERNAL_ERROR` 的 HTTP 和业务码，使用既有 `BusinessException` 返回固定安全文案，没有新增公共错误码：

> 库存回补超出系统允许范围，本次取消未执行，订单及库存均未发生变化，请核实实际库存后重新尝试。

SQL 故障、死锁、缺失商品等其他失败仍走原通用提示，不误判容量不足，不变成参数错误，不暴露 SQL、堆栈或内部诊断。前端原先屏蔽所有 50001 文本，本轮只精确放行上面这句获批安全提示，其余 50001 仍显示原通用安全文本。

## 7. 任务 B：UI-04 合法负数 delta 修复

实际缺陷在 `catalog/validation.js`：delta 复用了非负整数解析器，合法 `-10` 在请求前被拒。输入组件原来没有 `min=0`，无需更换组件。

现在只有 delta 使用有符号整数解析，并使用 `Number.isSafeInteger`；delta 非零、范围 `-2147483647～2147483647`，expectedStock 为 `0～2147483647`，结果在相同非负 INT 范围。拒绝小数、空值、非数字、NaN、Infinity、非安全整数和非法 expectedStock，不使用 parseInt 截断。

完整覆盖用户 8.3 的 12 行矩阵，包括 100±10、减至 0、负结果、零、小数、0+1、上限前+1、上限+1、上限-1 和 0+2147483648。页面补充正数增加、负数减少与允许结果范围，保持原组件和样式；成功仍使用服务器返回库存，失败不伪造变化，40911 刷新后确认重试，网络错误及重复提交保护保留。

API 路径、delta/expectedStock 字段、增减量模型、条件更新和 40911 契约不变。

## 8. 任务 A：UI-05 失败提示与恢复

通过请求层的受控文案透传复用既有 OrdersView 行为，无乐观取消，无虚假成功通知。容量失败保留理由和当前详情，重新查询显示服务器真实状态，释放 loading，保留取消/拒单重试入口。

新增状态 0/7/1 的组件测试验证延迟失败期间重复点击仅一次请求、失败后原状态/原因/详情保留、服务器刷新、无成功通知、加载恢复及后续重试。Chrome 和 Edge 均真实验证状态 7 拒单和状态 1 取消的失败→不足容量重试仍失败→恰好上限成功→重复取消不回补；同时核对原 data.requestId 契约。

## 9. 新增、修改与删除文件

手写交付文件实查 **新增 2、修改 17、删除 0，共 19 个**。生成证据、截图、JAR、dist、测试库数据及本地助手均在忽略目录，不纳入该计数；最终清单见 `backend/target/phase8_2-evidence/file-manifest.json`。

| 区域 | 新增 | 修改 |
| --- | --- | --- |
| 后端生产 | 无 | `backend/src/main/java/com/cake/platform/service/order/OrderInventoryRestorer.java`、`backend/src/main/java/com/cake/platform/mapper/OrderMapper.java` |
| 后端测试 | `backend/src/test/java/com/cake/platform/service/order/OrderInventoryRestorerTests.java` | `backend/src/test/java/com/cake/platform/order/MerchantOrderHttpMySqlTests.java` |
| 前端生产 | 无 | `frontend/src/catalog/validation.js`、`frontend/src/api/http.js`、`frontend/src/views/merchant/ProductsView.vue` |
| 前端测试 | 无 | `frontend/src/catalog/validation.test.js`、`frontend/src/api/http.test.js`、`frontend/src/merchant/merchantCatalog.test.js`、`frontend/src/merchant/merchantOrders.test.js` |
| 文档 | 本报告 `reports/PHASE_8_2_REPORT.md` | README、PROJECT_STATUS、TODO、`docs/catalog/CATALOG_MANAGEMENT.md`、`docs/order/ORDER_MANAGEMENT.md`、`docs/requirements/REQUIREMENTS_BASELINE.md`、`docs/requirements/TRACEABILITY_MATRIX.md` |

## 10. 后端完整回归与构建

进程级 JAVA_HOME=`D:\study\jdk18`，JDK 18.0.2.1；Maven Wrapper / Maven 3.9.11；Spring Boot 3.5.16；MyBatis-Plus 3.5.18。没有安装、升级依赖或修改系统环境。

最终真实执行时启用 `CAKE_MYSQL_TEST_ENABLED=true`，DB_TEST_NAME=`cake_order_system_phase8_2_test`，DB_NAME 保持不同开发库名称用于安全隔离校验；实际测试连接始终为 3319 的独立测试库。凭据只由子进程环境注入。

| 在 backend 执行的实际命令 | 最终结果 | 本轮日志 |
| --- | --- | --- |
| 先行 `.\mvnw.cmd -B '-Dtest=MerchantOrderHttpMySqlTests,OrderInventoryRestorerTests' test` | 29 项，失败/错误/跳过 0，11.052 秒；随后诊断数据契约调整由最终全量重跑覆盖 | `backend/target/phase8_2-evidence/backend-targeted.log` |
| `.\mvnw.cmd -B test` | **503 项，失败/错误/跳过 0，BUILD SUCCESS**，43.476 秒 | `backend/target/phase8_2-evidence/backend-test.log` |
| `.\mvnw.cmd -B package` | 再执行 **503 项，失败/错误/跳过 0**，JAR 打包成功，36.556 秒 | `backend/target/phase8_2-evidence/backend-package.log` |

历史 486 + 新增 17 = 503，没有删除旧测试。新增为 MerchantOrderHttpMySqlTests 13 个展开场景（原 12 保留，现 25）及 OrderInventoryRestorerTests 4 项；原第二商品溢出测试增强，明确记录前商品真实 UPDATE 返回 1 后再失败回滚。定向算术/请求/全局异常的 75 项亦通过，但不代替上述全量结果。

执行过程如实保留：辅助子进程最初缺少 Windows 的 ComSpec/PATHEXT，空输出未计为测试；只补进程环境后执行。首次真实定向运行因初始化沿用的 DB_NAME 与 DB_TEST_NAME 相等，被既有隔离守卫拒绝（29 项中 25 错误、4 通过，见 `backend-targeted-initial-guard.log`），未连接开发库；区分两名称后重跑，得到表中最终结果，未放宽测试守卫或隐藏失败。新 MySQL 初次连接曾早于实例就绪而被拒，确认 ready 后才设置本地临时凭据和执行空库初始化。

## 11. 前端完整回归与构建

Node v24.20.0、npm 11.19.0，使用已有依赖和 `npm.cmd`，未安装或改锁文件。

| 在 frontend 执行的实际命令 | 结果 | 本轮日志 |
| --- | --- | --- |
| `npm.cmd test` | **14 文件、250 项通过**，12.48 秒，exit 0 | `backend/target/phase8_2-evidence/frontend-test.log` |
| `npm.cmd run build` | 成功，1717 modules，4.77 秒，exit 0 | `backend/target/phase8_2-evidence/frontend-build.log` |

历史 190 + 新增 60 = 250；新增校验 43、HTTP 2、UI-04 组件 12、UI-05 组件 3。没有删除原测试。保留既有主 chunk 大于 500 kB 的体积提示，未调整阈值、拆分无关模块或增加依赖。

## 12. 真实 MySQL 事务与边界验证

仅本轮全新 MySQL 8.0.19 实例 `127.0.0.1:3319`，库 `cake_order_system_phase8_2_test`，utf8mb4_0900_as_cs，会话 +08:00，严格模式。初始化只对新空库执行既有 DatabaseTool 和三份原脚本，无正式或演示种子。实例数据目录：`D:\study\cake\backend\target\phase8_2-runtime\mysql-data`；进程和停止结果记录在本轮 `runtime-processes.json`。

| 用户 9.1 场景 | 真实 MySQL 测试方法（MerchantOrderHttpMySqlTests） |
| --- | --- |
| 单商品正常、多商品正常 | `singleProductNormalAndExactUpperBoundaryRestoreWithoutDuplicateStock`；`cancellingEveryAllowedStateRestoresAllLinesOncePreservesPaymentAndAcceptance` |
| 恰好上限、超过上限 | `exactIntLimitRestorationSucceedsForEveryMerchantCancellableState`（0/7/1）；`realApi29AdjustmentAllowsRetryOnlyWhenEveryProductHasEnoughCapacity` |
| 任一商品溢出、前商品更新后回滚 | `secondLineRestockOverflowRollsBackCancellationReasonTimesAndFirstLineStock`；重试方法另覆盖第一商品越界 |
| 状态/取消原因/取消时间/支付时间/全部库存保持 | 失败后完整详情相等并逐商品断言；已付已接单订单包含原 payTime/acceptTime |
| 重复取消不重复回补 | 正常、单商品、精确上限和重试方法均断言 40905 与库存不变 |
| 合法 API-29 后重试、调整后仍不足 | 重试方法通过真实 HTTP 负 delta 独立提交，M/M−1 均失败，M−2 加回 2 后成功 |
| 数据库原子边界 | `atomicRestockStatementRejectsOverflowEvenWithoutJavaPrecheck` 独立验证 M+1、0/负 quantity 拒绝 |
| 并发调库与取消 | `cancellationHoldsLockedStockAgainstConcurrentApi29AndLaterAdjustmentGets40911`；`concurrentCommittedStockIncreaseIsReadAfterProductLockAndCancellationRollsBack` |
| 拒单与状态操作竞争 | `sameObservedStateCancellationLosesToAcceptanceOrStartButLaterStateCancellationRemainsLegal` |
| 顾客/超时/支付超时/停店支付共享路径 | `sharedCancellationPathsRejectOverflowAndPreserveTheirExistingSuccessfulOutcomes` 四参数 |
| 自动扫描隔离与重试 | `timeoutScanDefersOnlyOverflowingOrderAndCanRetryAfterLegalInventoryCorrection`；原三路取消竞争回归保留 |
| 停店历史单 | `acceptWritesTimeOnceDoesNotDeductStockAndAllowsDisabledStorePaidOrders` 验证停店后接单/制作；正常取消方法验证停店已付拒单/取消；完整履约回归保留 |

四项算术 Mock 单测仅用于重复明细防御、long 聚合、排序和普通错误提示，不冒充 MySQL 证据。最终 503 项中有 **7 类、227 项真实 MySQL 测试**，开关实际启用，没有将 skipped 计入通过。完整 test 与 package 后六表均为 0 行，六表 SHOW CREATE TABLE 的规范化 SHA-256 前后相同：`61d3891e3ce9c36ebd973e536ebdd1ce1a9805112cc5b97618da9abe8ebf121d`（忽略自增计数，仅比较结构）。

另在最终 JAR 上补充停店历史订单的真实 HTTP/MySQL 验证：先通过真实 API 下两笔付款订单，再仅将本轮具名合成店铺设为停用夹具，分别完成配送 `7→1→5→2→3` 和自提 `7→1→5→6→3`；支付时间保留，推进期间库存不再增减，停店新下单返回原 40915 且库存不变。共 5 项检查通过，记录为 `disabled-store-http.json`；这是 HTTP/真实库回归，不冒充浏览器或平台启停 UI 验证。夹具状态随后恢复，最终统一精确清理。

## 13. Chrome 实际验证

Chrome **158.0.8127.108**，headless + CDP，真实 JAR、Vite 代理、真实隔离 MySQL、真实账号登录和 DOM 点击/输入，**69 项检查通过**，无未捕获运行时异常。没有静态业务页或接口 Mock。

覆盖 `/merchant/products` 的增库、负数减库、减至 0、非法输入、上限、40911 刷新重试、网络错误和重复提交；`/merchant/orders` 的配送/自提全程、正常取消/拒单、409/断网恢复、容量失败保留详情/原因/loading 恢复、全字段和全部库存不变、服务器刷新一致、调整后仍失败、精确上限后成功及重复取消。

实际截图和 checks：`backend/target/phase8_2-browser/chrome-checks.json`、`chrome-products-*.png`、`chrome-orders-*.png`、`chrome-overflow-{reject,cancel}-before-after.json`。脚本与原始日志在 `phase8_2-evidence/browser-check.mjs`、`chrome-browser.log`。最终 JAR 完整重跑 69 项通过，22 张真实截图；已查看负数输入、上限拒绝、容量失败弹窗等关键场景，字段错误、安全文案及原状态清晰可见，不声称完成整站视觉验收。

## 14. Edge 实际验证

Edge **158.0.4370.61**，在最终 JAR 上 **69 项真实业务检查全部通过**，无未捕获运行时异常；场景与 Chrome 相同。最终 22 张截图均通过只读 PNG 空白保护，最后一轮无截图重试；查看了负数输入、上限错误、取消溢出保留详情与原因、窄屏等关键截图。22 张 Chrome 加 22 张 Edge 图像的 PNG 文件头、尺寸、文件大小和哈希另记录在 `final-screenshot-audit.json`；这项文件检查不替代人工视觉判断。

最终证据为 `backend/target/phase8_2-browser/edge-checks.json`、`edge-screenshot-attempts.json`、`edge-*.png`、两份 `edge-overflow-*-before-after.json` 以及 `phase8_2-evidence/edge-browser.log`。

取证失败历史不隐藏：前两轮分别在完成 16 项检查后遇到截图 CDP 超时；第三轮改视图捕获后产生空白图并再次超时，不能作为视觉证据；第四轮完成 14 项后，工作区文本格式归一化触发 Vite reload，内存登录态丢失；第五轮完成 58 项后，脚本在列表仍加载时点击禁用查询按钮。记录分别归档为 `edge-first/second/third/fourth/fifth-attempt-*`，空白取证保存在 `edge-invalid-view-attempt/`。生成脚本最终恢复正常表面截图，等待真实绘制、检查空白图并记录有限局部重试，同时点击前等待实际控件可用；冻结前端文件后完整重跑得到最终通过结果。未修改产品 DOM/CSS 或用静态页替代取证。

## 15. 数据库、来源与其他成员成果保护

仅新实例内创建合成测试账号、店铺、分类、商品和订单；浏览器和新增 API-29 恢复闭环的边界由真实 API-29 形成，原回滚故障测试仍用夹具 SQL 设置第二商品上界。测试调库 ledger 单列，不能视为真实经营减库依据。未连接正常开发库、未修改正常数据、未删除历史业务订单；没有对任何已有库执行 ALTER/DROP/TRUNCATE，未改变原六表字段、CHECK、外键、唯一键或索引设计。

**执行偏差，须负责人审核：用户本轮明确禁止 `ALTER TABLE`，但在本轮全新空测试库首次初始化时，复用的 `DatabaseTool init` 执行了原 `03_data_constraints.sql` 中 11 条 `ALTER TABLE`，用于建立原有外键/CHECK。** 执行范围仅为新建的 3319 隔离实例及空库，不是开发库或其他已有库；初始化后六表结构指纹保持不变。不能将其表述为“本轮从未执行 ALTER TABLE”。该步骤不符合本轮字面命令禁令，已在会话说明；不再执行初始化或类似结构命令。本轮即使功能和技术验收全部通过，仍因此将整体交付保留 **PARTIAL**，不通过事后更改文档把偏差写成获授权。

原需求 DOCX SHA-256：`6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7`。前后哈希复核见 `protected-before.json`、`protected-after.json`，**17 份受保护文件均相同**；两份历史报告、AGENTS、两份 DOCX、database 原文件、pom/前端依赖清单和锁均列入保护清单。需求基线的 SRC:B001～B462 原转录与历史 REQ-Q05 行逐字保留。

Phase 8 遗留的被拒删除目录未重启、未尝试删除、未换命令绕过审批。本轮新数据目录和浏览器临时配置保留为本地生成物，不做递归删除。两批本轮夹具已按准确商家/用户/商品归属精确清理：先行批次 8 笔订单/16 明细，最终批次 26 笔订单/52 明细；每批均删除本批 2 账号、1 店铺、1 分类、2 商品，最终六表全部 0 行。没有删除非本轮历史订单。

最终 JAR PID 15648、Vite PID 27048 已停止；新 MySQL 通过连接到 3319 的 `SHUTDOWN` 正常停止（console PID 14064、server PID 37028），命令 exit 0。3319/8080/5173 无监听，相关进程已退出；证据见 `database-final.json`、`browser-final-fixture-cleanup.json`、`mysql-shutdown.log`、`runtime-processes.json`、`stopped-processes.json`。没有密码、JWT 密钥或本地凭据进入 Git 跟踪，19 个手写交付文件已检查本轮实际临时秘密，命中 0。配置、依赖、认证、API-29 及其他成员后端模块逻辑保持不变。

## 16. 文档与追踪更新

README/PROJECT_STATUS/TODO 更新当前授权和审核边界；商品说明记录负数校验与 API-29 契约；订单说明记录共享边界、事务、错误响应和 UI-05；需求基线单列 DEC-01；追踪矩阵追加 ORDER-04/06、BR-07/08/09、API-25/26/28/29、UI-04/05、TC-11/21/23/24/44/45 的本轮证据。

Phase 8 报告和 Phase 8.1 提案保持原文及历史测试/PARTIAL 结论；本轮批准不回写为过去已确认。正式 Phase 0～13 计划不变，未将原计划统计模块或 Phase 9 写成已实现。

## 17. 遗留与验收边界

1. 方案 A 保证失败安全，不能保证所有合法状态订单最终都能取消。没有真实减库依据而容量持续不足时，订单可继续停留原状态。
2. 自动取消持续容量不足的长期处置、调度新策略、特殊状态/错误码及与原超时及时性承诺的协调仍待负责人确认；保留原逐单安全回滚与后续扫描重试。
3. REQ-Q04 的超时与停店同时发生优先级仍按历史实现，不在本轮擅改。
4. DOCX 与旧需求转录来源漂移保留说明；正式种子、TC-15 压测、平台订单/统计、其余页面、整站 17 页/完整 46 场景和生产部署仍在原边界之外。
5. 前端大 chunk 体积提示保留。测试、构建、真实数据库、浏览器业务操作和截图检查分别记录，不互相替代。
6. Edge 曾有取证工具和脚本时序失败，均已归档；最终完整 69 项通过。来源保护、清理、停服已完成，不将旧失败轮次计入通过数量。
7. 第 15 节的新空测试库约束初始化实际执行 11 条被本轮禁止的 ALTER TABLE，是执行偏差，尽管未影响已有库或改变设计，仍须单独审核；不能以测试通过覆盖该限制。

## 18. AC-01～AC-20 验收

| 编号 | 内容 | 当前证据与状态 |
| --- | --- | --- |
| AC-01 | 正常回补 | PASS，单/多商品及旧回归 |
| AC-02 | 恰好上限 | PASS，真实库 0/7/1 和 Chrome |
| AC-03 | 超限失败 | PASS，50001 及安全提示 |
| AC-04 | 多商品全部回滚 | PASS，第一商品真实 UPDATE 后第二商品溢出 |
| AC-05 | 状态及生命周期保持 | PASS，完整详情和库存前后对照 |
| AC-06 | 不重复回补 | PASS，40905 与库存不变 |
| AC-07 | 并发一致性 | PASS，真实事务两方向竞争及原状态竞争 |
| AC-08 | UI-04 正负 delta | PASS，测试矩阵和 Chrome DOM |
| AC-09 | 非法调整拒绝 | PASS，整数/范围/非法 expectedStock、网络与冲突 |
| AC-10 | UI-05 失败提示 | PASS，组件与 Chrome 真实容量失败 |
| AC-11 | API-29 契约 | PASS，后端路径/DTO/服务/SQL未改 |
| AC-12 | 六表结构保持 | PASS，真实结构指纹及现有字典/约束测试 |
| AC-13 | 后端完整回归 | PASS，503/0/0/0 |
| AC-14 | 前端完整回归 | PASS，14文件250项 |
| AC-15 | 前后端构建 | PASS，package再跑503项、Vite成功 |
| AC-16 | 真实 MySQL | PASS，隔离实例、实际开启集成测试 |
| AC-17 | Chrome 与 Edge | PASS，最终JAR上各69项，实际截图与前后数据对照 |
| AC-18 | 文档报告 | PASS，指定文档、DEC-01与本报告完成，历史报告不改 |
| AC-19 | 其他成员成果保护 | PASS，保护清单、原转录、六表设计及无关模块保持 |
| AC-20 | 无Git提交推送合并 | PASS，仅只读Git检查 |

以上技术与文件验收项通过，但用户第十一节的 ALTER TABLE 命令禁令未全部遵守，因此**整体交付仍为 PARTIAL**，不把此执行偏差移出总体验收。

## 19. 本阶段交付结论与收尾

**整体 PARTIAL。** 方案 A、负 delta 修复、真实并发/回滚、前后端完整回归与构建、Chrome/Edge 各69项业务验证均通过，指定文档完成。17份原件保护、六表结构指纹及原文转录检查通过，所有本轮夹具已精确清理，验证服务已停止。新增2、修改17、删除0，均未暂存；HEAD和分支保持基线，未提交/推送/合并。

保留 PARTIAL 的明确原因是第15节所列的新空测试库约束初始化命令偏差；功能通过不能替代遵守执行边界。后续审核所需代码、原始测试和浏览器证据已可复查，不再执行数据库结构操作或扩大开发范围。

## 20. 是否建议 Phase 8 转为 PASS

**暂不建议直接将 Phase 8 转为 PASS。** 功能与技术证据支持提交 Phase 8 最终审核，但须先由负责人审核本轮初始化命令偏差；是否接受该偏差及是否最终通过由负责人决定。历史 Phase 8 PARTIAL 不改写。

本轮已停止在 Phase 8.2 审核交付，不进入 Phase 9，不执行 git add/commit/push，不自动合并 main。自动取消长期容量不足、REQ-Q04等后续业务决定仍须另外授权。
