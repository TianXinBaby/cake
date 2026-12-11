# Phase 9.1：成员四统计与平台订单查询后端报告

日期：2026-12-10（Asia/Shanghai）。项目：`D:\study\cake`。本轮依据负责人粘贴的 Phase 9.1 完整授权实施。

**验收结论：PASS（仅本轮六个后端接口，待项目负责人审核）。** API-09、32、42、43、44、45 已实现；新增 119 项测试通过，全量后端 test 与 package 均为 622 项、失败/错误/跳过均为 0；其中真实 MySQL 测试 263 项。打包后的 JAR 独立启动，32 次真实 HTTP 请求及业务断言通过。数据库结构、原始 DOCX、既有 SQL、其他成员代码和既有审计报告保持。本轮结束停止，不进入页面开发或其他阶段，不暂存、提交、推送或合并。

本结论不代表 UI-06/16/17、完整 46 场景、全部 17 页、TC-34 万单性能或整个项目已验收。Phase 8 原报告及其历史结论未回写。

## 1. 开发前检查、来源与保护

已先执行以下只读命令，均符合指定基线，无切换、重置或覆盖：

```powershell
Set-Location -LiteralPath 'D:\study\cake'
git branch --show-current
git status -sb
git rev-parse HEAD
```

| 检查项 | 实查结果 |
| --- | --- |
| 分支 | `lihaideyonghu-dev` |
| HEAD | `ecc526c190a884c45da4ea4973c9ada2038b7509` |
| 开始时状态 | 唯一未跟踪文件为 `reports/MEMBER_4_REMAINING_SCOPE_AUDIT.md`，已保护并原样保留 |
| 暂存区 | 开始及结束均为空 |
| 环境 | Java 18.0.2.1；Node.js v24.20.0；npm 11.19.0；既有 Maven Wrapper / Maven 3.9.11；真实测试 MySQL 8.0.19 |
| 依赖与环境 | Maven 使用 `-o` 离线模式；无安装、升级、依赖清单改动、系统环境变量或 ExecutionPolicy 改动 |

编码前已阅读 AGENTS、README、PROJECT_STATUS、TODO、需求基线与追踪矩阵、ORDER_MANAGEMENT、成员四剩余范围审计及 Phase 8 最终验收报告；检查既有 OrderMapper、订单服务、Summary/Detail、分页、认证链、商家绑定、测试规范及六表结构。实际需求 DOCX 全部 461 个正文块及表格已按顺序读取，覆盖数据字典、45 个接口、17 个页面和 46 个验收场景。

实际需求源为 [第5组+肖琳+蛋糕店订单管理系统需求说明书.docx](../第5组+肖琳+蛋糕店订单管理系统需求说明书.docx)，SHA-256：`6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7`。该文件 V1.1 修订表为 2026-11-26，环境表已写 Node.js 24.20.0；根目录没有旧 AGENTS 所写的 `_V1.1.docx` 文件名。五份当前文档注明实际来源与历史转录差异，原 DOCX 未修改，历史需求基线的 462 个来源块逐字保持。

根 AGENTS 的“仅 Phase 0”“无 Git 仓库”为历史文字；本轮执行负责人最新明确授权的 Phase 9.1 范围，AGENTS 本身保持原样。未将本轮授权扩大至前端或下一阶段。

## 2. 六个接口与实现

| 编号 | 接口 | 实现与权限 |
| --- | --- | --- |
| API-09 | `GET /api/merchant/stats/sales` | MERCHANT 仅本店；身份从认证绑定取得，并复核数据库当前绑定；任何客户端 merchantId 参数均拒绝 40302；无数据返回完整补零序列 |
| API-32 | `GET /api/merchant/stats/hot-products` | MERCHANT 仅本店；固定前十；历史商品快照、当前店名、连续 rank；无数据 items=[] |
| API-44 | `GET /api/admin/stats/sales` | ADMIN；不传 merchantId 为全平台且响应 merchantId=null；指定不存在商家 40404；停用商家历史保留 |
| API-45 | `GET /api/admin/stats/hot-products` | ADMIN；全平台或指定商家，口径与商家端共用；不存在商家 40404；每项含 merchantId/merchantName |
| API-42 | `GET /api/admin/orders` | ADMIN；复用 QOrder，加可选 merchantId/userId；分页记录含 userId，全部 allowedActions=[] |
| API-43 | `GET /api/admin/orders/{id}` | ADMIN；复用现有详情对象和安全映射，保留历史商家/商品快照、联系信息、金额、地址备注及全部生命周期字段；不存在 40402，allowedActions=[] |

平台四个接口的 MERCHANT/CUSTOMER 调用均为 40302；商家两个接口的 ADMIN/CUSTOMER 调用均为 40302；未登录为 40102。沿用既有安全链每请求重新读取账号角色、启停与 tokenVersion，不依赖前端守卫。没有平台支付、接单、拒单、取消、制作或配送写入口。

### 2.1 统计规则

- 统计仅使用 `status=3`，按 `complete_time` 过滤；不使用创建或支付时间，不写订单。
- startDate/endDate 严格 `YYYY-MM-DD`，解释为 Asia/Shanghai 零点，范围 `[startDate,endDate)`；起点早于终点且所有统计不超过 366 天。月统计另要求两端均为月初、最多 12 个月。非法日期、范围、粒度或筛选均为 40001。
- 销售 SQL 只查询订单主表，按时间桶 `SUM(total_amount)` 与 `COUNT(id)`；一个多商品订单只计一次。totals 从同一 SELECT 返回的桶求和，不另发汇总 SQL，避免 totals/series 读取不同结果。
- 统计服务使用只读 REPEATABLE_READ 事务。日 period 为 `YYYY-MM-DD`，月 period 为 `YYYY-MM`，升序生成完整桶；缺数据金额 `"0.00"`、数量 0，全无数据也有完整 series。
- 金额使用 BigDecimal、数据库 DECIMAL；输出人民币元固定两位字符串，无 double/float。
- 热销单 SQL 使用实测 MySQL 8.0.19 支持的窗口函数，按 product_id 汇总明细 quantity 和 subtotal；最新标签按 complete_time DESC、order_id DESC、明细 id DESC，从同一行取得 productName/productSpec；销量 DESC、金额 DESC、product_id ASC，固定 LIMIT 10。
- 不按当前店铺/账号启用状态、商品上下架、分类状态排除历史完成订单；不引入报表表或依赖。

### 2.2 平台订单查询复用

新增 AdminOrderRequests 仅为平台拆出 merchantId/userId 后调用既有 OrderRequests.list/id；顾客与商家原参数白名单不变。默认 page=1、size=10，size 1～100；orderNo 最长 32 且精确匹配；状态沿用 0～7，类型仅 1/2。时间成对、严格先后、最多 366 天，按 create_time 左闭右开；全部条件 AND，排序 create_time DESC、id DESC，越界页空 records。

AdminOrderService 使用只读 RR 事务，复用 MerchantOrderSummaryView、MerchantOrderDetailView 和 OrderItemView，这些既有对象已包含平台所需 userId。只显式传入空动作集合，不复用商家经营动作计算。OrderMapper 仅追加平台列表、计数、详情三条 SELECT，原有订单及库存语句未变。SQL 条件使用 MyBatis 参数绑定，无用户 SQL 拼接。

## 3. REQ-Q08 批准变更记录

负责人本轮已明确选择方案 A，作为对原 V1.1 的批准变更：

| 项目 | 当前批准与实施规则 |
| --- | --- |
| 原文与当前决定 | 原 V1.1 的热销历史商家名称展示口径与本次决定不同，原始来源保留 |
| merchantName | API-32、45 统一读当前 `cake_merchant.name`，在商品聚合后关联，不用历史商家名称分组 |
| 商品名称/规格 | 仍取查询范围内最新完成订单明细快照，顺序 complete_time/order_id/明细 id 倒序；当前商品改名不覆盖快照 |
| 商家改名 | 历史排行显示当前名；同商品仍一行，销量及销售额不变 |
| 停用 | 停用商家及禁用商家账号的历史完成数据仍可由平台统计，显示当前店名 |
| 普通订单 | API-42 摘要及 API-43 详情 merchantName 仍读订单历史快照 |
| 不变边界 | 只改变热销店名展示，不改销量金额、原 DOCX、六表结构或原始 SQL |

已经登记于 [需求基线](../docs/requirements/REQUIREMENTS_BASELINE.md)、[追踪矩阵](../docs/requirements/TRACEABILITY_MATRIX.md)，并同步 README、PROJECT_STATUS、TODO。[既有架构方案](../docs/architecture/ARCHITECTURE_PLAN.md)第 7 节含统计设计，已按本轮要求同步实际统计实现及 REQ-Q08，第 11 节对应项改为已批准；其他历史规划与风险不扩展修改。

## 4. 修改与新增文件

既有受跟踪文件只修改以下七份：

- `backend/src/main/java/com/cake/platform/mapper/OrderMapper.java`：仅追加平台三条 SELECT 与共用筛选片段。
- `README.md`：六接口、当前范围与 REQ-Q08；纠正旧“34项”计数，实际原表已有 39 个，本轮后 45 个唯一 API 编号及 Controller 方法映射齐全，不能据此认定系统验收完成。
- `PROJECT_STATUS.md`、`TODO.md`：当前 Phase 9.1 授权、交付与待审核边界。
- `docs/requirements/REQUIREMENTS_BASELINE.md`、`docs/requirements/TRACEABILITY_MATRIX.md`：批准变更及六接口实现/测试追踪，历史原文块保持。
- `docs/architecture/ARCHITECTURE_PLAN.md`：按“同步已有统计设计文档”的授权，仅同步第 7 节统计口径及第 11 节 REQ-Q08 对应项。

新增生产文件十份，均在 `backend/src/main/java/com/cake/platform/`：

| 路径 | 用途 |
| --- | --- |
| `controller/order/AdminOrderController.java` | API-42/43 只读入口 |
| `dto/AdminOrderRequests.java` | 平台 QOrder 参数适配 |
| `service/order/AdminOrderService.java` | 复用订单查询及安全映射 |
| `controller/stats/MerchantStatisticsController.java` | API-09/32 |
| `controller/stats/AdminStatisticsController.java` | API-44/45 |
| `dto/StatisticsRequests.java` | 统计日期/粒度/范围校验 |
| `mapper/StatisticsMapper.java` | 主表销售分桶、热销窗口查询 |
| `service/stats/StatisticsService.java` | 共享权限、补零、精确汇总与排行组装 |
| `vo/SalesView.java` | Sales 返回 |
| `vo/HotProductsView.java` | HotProducts 返回 |

新增测试文件十份，均在 `backend/src/test/java/com/cake/platform/`：`order/AdminOrderRequestsTests.java`、`AdminOrderServiceTests.java`、`AdminOrderControllerTests.java`、`AdminOrderMapperTests.java`、`AdminOrderTestData.java`（专用 fixture），以及 `stats/StatisticsRequestsTests.java`、`StatisticsServiceTests.java`、`StatisticsControllerTests.java`、`StatisticsMapperTests.java`、`StatisticsAndAdminOrdersHttpMySqlTests.java`。另新增本报告。已有未跟踪审计报告原样保留。

生成的日志、临时连接/夹具工具、Node HTTP 脚本、哈希清单均放在已忽略的 `backend/target/phase9_1-evidence/`，不进入业务 JAR。未改前端、pom/锁文件、认证或已有商家订单服务，未新增订单详情模型。

## 5. 测试、构建与独立 JAR

在 `D:\study\cake\backend` 执行，JAVA_HOME 仅设当前进程为既有 `D:\study\jdk18`。真实测试显式设置 `CAKE_MYSQL_TEST_ENABLED=true`、`DB_TEST_NAME=cake_order_system_phase8_2_test`，DB_NAME 使用不同占位库名，数据库连接临时覆盖见第 6 节；DB_PASSWORD 为随机非空占位、JWT_SECRET_BASE64 为进程内随机 32 字节，不保存值。

| 已执行命令/检查 | 结果 | 本轮证据 |
| --- | --- | --- |
| `mvnw.cmd -o '-Dtest=AdminOrder*Tests,StatisticsRequestsTests,StatisticsServiceTests,StatisticsMapperTests,StatisticsControllerTests' test` | 83 项，0 失败/错误/跳过 | `target/phase9_1-evidence/targeted-tests.log` |
| `mvnw.cmd -o '-Dtest=StatisticsAndAdminOrdersHttpMySqlTests' test` | 36 项真实 MySQL，0 失败/错误/跳过 | `mysql-new-tests.log` |
| `mvnw.cmd -o test`（最终有效运行） | 622 项，0 失败/错误/跳过；263 项真实 MySQL为其中子集 | `backend-test.log`、`test-suites.json` |
| `mvnw.cmd -o package`（不跳测试） | 同样 622 项全通过，BUILD SUCCESS，生成可执行 JAR | `backend-package.log` |
| `java.exe -jar ...cake-order-platform-0.0.1-SNAPSHOT.jar` | dev profile、127.0.0.1:8089 独立启动成功，真实连接既有隔离库 | `jar-stdout.log`、`jar-stderr.log` |
| `node target/phase9_1-evidence/jar_check.mjs` | 32 次真实 HTTP 请求及业务断言 PASS；六接口均成功，匿名/错角色/归属覆盖/非法参数/不存在/只读路径检查通过 | `jar-checks.json` |
| `git diff --check` | 通过；只有 Git 的 LF/CRLF 提示 | 收尾静态检查 |

计数口径：原有 503 项回归 + 本轮 119 项 = 622；新增 119 项中包含 36 项真实 MySQL。263 项真实 MySQL是 622 的子集；test 与 package 是两次运行，不累加。JAR 的 32 次 HTTP 检查另列，不与 JUnit 数量相加。

### 5.1 本轮真实业务断言

| 范围 | 核验内容 |
| --- | --- |
| API-09 | 本店身份隔离/禁止任何 merchantId 覆盖、多明细主表金额不重复、只按完成时间/完成状态、北京零点及左右边界、精确小数、日/月/366 天补零、全空范围、非法日期/粒度/月初/跨度、非商家拒绝 |
| API-32 | 多订单累计、商品最新历史名称/规格、完成时间相同以 orderId 决胜、范围外标签不覆盖、当前店名/改名不拆分、下架及停用历史、全部非完成状态排除、独立规格、三级排序/前十/连续 rank/空 items |
| API-44 | 全平台合并、指定商家/停用历史、40404、商家间隔离与合并、边界/补零/多明细金额、非 ADMIN 拒绝 |
| API-45 | 全平台/指定店排行、当前店名/改名后历史、商品历史快照、停用店及禁用商家账号历史、排序/上限/空 items、非 ADMIN 拒绝 |
| API-42 | ADMIN、两类角色拒绝、默认分页/size100/非法101、精确 orderNo、状态/方式/商家/用户/时间独立及 AND 组合、倒置/相等/不配对/超限时间、半开创建时间、排序/越界页/空 actions |
| API-43 | ADMIN、两类角色拒绝、完整历史快照及顾客/地址/备注/金额/事件/取消原因、40402、空 actions、敏感字段不暴露、不存在平台写路由 |
| 认证与只读 | 当前数据库 tokenVersion/禁用/角色变化校验；六个 GET 前后六表完整行内容 SHA-256 一致，JAR 请求前后也一致 |
| 一致性/并发 | 统计真实 SELECT 后，另一真实事务通过商家履约 2→3 提交完成；原 RR 事务再次 SELECT 保持旧快照，totals 等于 series 精确求和，新 HTTP 请求可见新完成订单 |

### 5.2 失败尝试与修正

1. 首次命名管道 JDBC 探测在客户端认证握手阶段报 `Public Key Retrieval is not allowed`，未执行夹具或业务 SQL。仅临时测试连接增加显式 NamedPipeSocketFactory 和 allowPublicKeyRetrieval=true 后连接成功；应用仓库的默认安全连接配置未改。
2. 首轮全量 test 因旧 MySqlDatabaseTests 没有自行注入 JWT 密钥，28 个数据库测试上下文错误，其他用例通过；日志保留为 `backend-test-attempt1.log`。补齐进程内随机 JWT_SECRET_BASE64 后最终全量 622 项及 package 均通过，没有修改旧测试来绕过失败。
3. 第一轮独立 JAR 启动已成功，HTTP 脚本因 `python` 为 Windows Store 占位程序而未执行。夹具已精确清理、JAR 已停止，首次日志及夹具 ID 保留为 attempt1；改用现有 Node 24.20.0 零依赖脚本后重新启动同一最终 JAR，32 次 HTTP 检查全部通过。未安装 Python 或其他软件。

## 6. MySQL 安全与保护结果

复用已批准的 `cake_order_system_phase8_2_test` 及原 `backend/target/phase8_2-runtime/mysql-data`，MySQL 8.0.19；未新建库/表，未执行初始化链。已先审计 DatabaseTool、schema/indexes/constraints/seed 及既有测试；DatabaseTool init 包含 DDL，本轮完全不调用。

旧隔离实例凭据未保留在当前环境。本轮没有猜测、重置账号或执行 ALTER USER，而是仅对这一既有隔离数据目录临时启动本机命名管道：`--no-defaults --skip-grant-tables --skip-networking --named-pipe --socket=CAKE_PHASE9_1 --named-pipe-full-access-group=Users --mysqlx=0 --skip-log-bin --console`。Users 是当前进程已有本地组，没有改组或持久配置。MySQL 实查 port=0、skip_networking=1、datadir 精确匹配；不监听 TCP，不接触 3306。Connector/J 使用显式 NamedPipeSocketFactory 和自定义管道，URL 的备用 TCP 端口设为 1。命名管道能力依据 [MySQL 官方 Connector/J 文档](https://dev.mysql.com/doc/connector-j/en/connector-j-named-pipe.html)。这些是本轮临时测试传输覆盖，不是生产启动配置；默认 mysql-test/dev YAML 不变。

运行完整旧回归前，实时确认六表均为空，因旧订单测试含全库超时扫描，不能用历史空库记录替代当前确认。新测试夹具记录自建用户/商家/订单主键，按本轮主键或本轮自建商家子树清理；JAR 夹具每次单独记录所有 ID，异常路径也清理。未清理任何非本轮数据，未重置 AUTO_INCREMENT。

| 保护项 | 开始/结束结果 |
| --- | --- |
| 六表实际集合 | 仅 sys_user、cake_merchant、cake_category、cake_product、cake_order、cake_order_item |
| 行数与原有内容 | 开始每表 0 行；全部验证及清理后每表仍 0 行，完整行内容摘要与开始一致 |
| 结构指纹 | 各表 SHOW CREATE TABLE 仅归一化可变 AUTO_INCREMENT 后组合 SHA-256，前后均 `8a83be20bd5160daa7f886c388a0688baf9b367515723bc3f49075b8c1f8894d` |
| DDL、原 SQL | 无 CREATE/DROP/ALTER TABLE、迁移、初始化或原始 SQL 修改；无新增表/依赖 |
| 最终 JAR SHA-256 | `1FAF9498CAE37BDF1B009987D34679BB9C1B53CF566DBAF01DCBD8CF9852F159` |
| 停止状态 | JAR 已停止；隔离 MySQL 由同一命名管道 mysqladmin shutdown 正常关闭，日志为 Shutdown complete；本轮进程均结束、8089/3319 无监听 |

证据为 `database-before.json`、`database-post-package.json`、`database-pre-jar-requests.json`、`database-post-jar-requests.json`、`database-final.json`、`runtime-final.json`、`mysql-stderr.log`。验证期间临时行快照不当作最终清理结果。未连接正式业务数据库，未操作原有 MySQL 服务。

Phase 8 的 11 条 ALTER 偏差与负责人限定接受范围保持原报告，本轮未重演该初始化，也不将旧接受范围扩为新 DDL 授权。

## 7. Git、文件保护与文档检查

开始对 232 个受跟踪文件及既有未跟踪审计共 233 份建立 SHA-256 清单，结束 226 份不变，变化仅为第 4 节七份授权文件。原 DOCX、全部原始 SQL、前端、AGENTS、既有 Phase 8 报告和其他成员源文件均保持；未删除或覆盖其他既有成果。原审计报告哈希不变。

分支和 HEAD 均保持指定值，暂存区为空。没有 git add/commit/push/merge/rebase/reset/clean/checkout 或切换分支，没有 git init。最终 Git 改动为七份既有文件、二十份新增 Java 源/测试文件、本报告，以及仍未跟踪的原审计报告；target 证据属于已忽略生成物。

需求基线原文块一致性、授权文档本地相对链接及 Git whitespace 已检查。当前 README 按实际控制器表列出 45 个接口，只说明接口覆盖，不扩大本轮六接口验收范围。

## 8. 已知边界、未完成项与停止点

- 本轮六个后端接口没有发现未完成的授权强制需求；上述最终有效测试和构建均通过，因此本专项为 PASS，交负责人审核。
- UI-06、UI-16、UI-17、ECharts、前端统计封装均未开发，属于本轮明确排除项；不因后端通过将页面标为完成。
- 未执行前端测试/构建或浏览器检查，因为本轮没有前端改动且只授权后端；独立 JAR 的 HTTP 检查不当作页面验收。
- 未做 TC-34 万单性能、全 46 场景或生产部署验收，不把本轮功能回归当成性能或系统总验收。
- Phase 8 长期库存容量不足等已接受业务边界、其他成员待办及未确认需求仍保留；本轮没有顺便修复或重构。
- 实际需求源的文件名/修订日期与 Phase 0 历史转录元数据不同，已在当前文档说明，原始 DOCX 和历史转录保留，不伪称历史快照相同。

完成后已停止，等待负责人审核；不自动进入前端页面开发或下一阶段，不执行 Git 提交与合并。
