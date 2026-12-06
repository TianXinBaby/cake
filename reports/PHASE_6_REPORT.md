# Phase 6 顾客下单与本人订单查询实施报告

日期：2026-12-06（Asia/Shanghai）。项目：基于 Spring Boot + Vue 的蛋糕店订单管理系统。

**结论：成员三分工范围中「顾客下单、订单查询」部分（ORDER-01、ORDER-02 的顾客侧，API-06/23/24，UI-09 及 UI-03 的列表/明细骨架）已实现。首次下单 HTTP 201、同号同内容重放 HTTP 200 且不二次扣库；整单事务、锁序「商家 → 分类 → 商品」、条件扣库防超卖、明细快照与后端计价均已落地。本轮新增后端 9 项契约测试与 7 项真实 MySQL/HTTP 集成测试；连同原套件共 468 项在 MySQL 8.0.46 全部通过（失败/错误/跳过 0），`package` 成功；前端新增 6 项页面测试，12 个文件共 157 项通过，生产构建成功。本轮未改六表 DDL、未连接用户开发库、未执行 Git 操作。**

## 1 授权范围与需求核对

用户明确「先完成成员三任务的内容」，范围为小组分工表第 3 行：顾客下单、订单查询、模拟支付、取消订单、超时处理。本报告只覆盖前两项与对应页面骨架，支付/取消/超时见 [PHASE_7_REPORT.md](PHASE_7_REPORT.md)。

| 编号 | 范围 | 本轮状态 |
| --- | --- | --- |
| ORDER-01 | 顾客下单 | 已实现（API-06） |
| ORDER-02 | 订单查询（顾客仅本人） | 顾客侧已实现（API-23、API-24）；商家 API-07/27、平台 API-42/43 未授权未实现 |
| ORDER-04 / ORDER-05 / ORDER-06 | 取消、支付、超时 | 见 Phase 7 报告 |
| UI-09 | 确认订单页 | 已实现（`/checkout`） |
| UI-03 | 我的订单页 | 已实现（`/orders/mine`），支付/取消按钮见 Phase 7 报告 |

编码前核对需求 3.2（ORDER-01/02）、3.4 BR-01～06、3.7 错误码、4.3.1 交易流程、5.1.1 OrderDetail/OrderSummary/QOrder/OCreate 字段、5.2 API-06/23/24、6.1 UI-03/UI-09、8.2 TC-12～18。

未修改 `database/` 任何 DDL：`cake_order.request_id CHAR(36)`、`request_hash CHAR(64)`、`uk_order_user_request(user_id, request_id)`、`ck_order_expire`（`expire_time = create_time + 30 分钟`）均沿用 Phase 2 既有定义。

## 2 后端交付

### 2.1 接口

| 编号 | 方法与路径 | 实现要点 |
| --- | --- | --- |
| API-06 | POST `/api/orders` | 仅 CUSTOMER；首次 201、重放 200；`data` 为 OrderDetail，创建/重放带 `requestId`、`replayed`；`status=0`、`expireTime` 由数据库时钟生成 |
| API-23 | GET `/api/orders` | 强制 `user_id` 为当前登录顾客；page/size/orderNo/status/orderType/startTime/endTime 全部 AND 组合；`ORDER BY create_time DESC, id DESC` |
| API-24 | GET `/api/orders/{id}` | `WHERE id=? AND user_id=?`；改 URL 越权统一 40402，不泄露他人订单是否存在 |

控制器 `CustomerOrderController` 挂在 `/api/orders`，类级 `@PreAuthorize("hasRole('CUSTOMER')")`；方法内仍由 `OrderService.requireCustomer` 复核 `AuthPrincipal` 角色，避免仅依赖路径权限。

### 2.2 请求契约与校验

`OrderRequests` 为白名单式严格解析，不接收客户端的价格、金额、状态、归属与事件时间：

- 受保护字段（`id/userId/merchantId 之外的价格类/orderNo/status/时间/allowedActions/…`）出现在请求体或查询参数中一律 40302；`amount`、`price`、`subtotal`、`totalAmount` 同样受保护。
- OCreate 白名单：`requestId`（UUID 格式，转小写）、`merchantId`、`items`、`orderType`（1 配送 / 2 自提）、`receiver`（1～30）、`phone`（1～20）、`address`（配送必填 1～120）、`remark`（≤200，可空）。
- 自提不允许出现非空 `address`，返回字段错误 `address`；配送缺地址同样落在 `address`。
- `items` 必须为 1～20 项数组，每项只允许 `productId`、`quantity`（1～99）；重复商品按 `productId` 合并后升序，合并数量超 99 报 `items`。
- 查询：`page ≥ 1`、`size` 1～100（默认 1/10）；`status` 只接受 0/1/2/3/4/5/6/7；`orderType` 只接受 1/2；`startTime`/`endTime` 必须成对、带时区 ISO 8601、结束晚于开始且跨度 ≤366 天；非白名单参数走 40001，受保护参数走 40302。
- 参数错误统一 HTTP 400 / 40001 + `data.fieldErrors`（字段→字符串数组），与 Phase 3.1 契约一致。

### 2.3 幂等（BR-05/06）

- 幂等键为数据库唯一键 `uk_order_user_request(user_id, request_id)`；`request_hash` 为规范化内容的 SHA-256：`merchantId`、按商品升序的 `productId/quantity`、`orderType`、`receiver`、`phone`、`address`、`remark`，每段用「长度:值」长度前缀拼接，空值记 `-1:`，避免拼接歧义。
- 命中已有记录且 hash 相同 → 返回原订单当前状态，`replayed=true`，HTTP 200，不产生第二次扣库。
- 同号不同内容 → 40907「请求号已使用，请刷新后重新提交」。
- 并发同号：先读幂等表；未命中则进入事务，唯一键冲突抛 `DuplicateKeyException`，该事务整体回滚（含已扣库存），随后用新只读事务重读；读到已提交记录按重放返回，读不到返回 40912「请求处理中，请稍后重试」。

### 2.4 事务、锁序与防超卖

单事务完成「校验 → 计价 → 扣库 → 写主表 → 写明细」：

1. 锁当前 `sys_user` 行，复核角色、启用状态、`token_version`（防旧令牌与停用账号下单）。
2. 锁商家行（`cake_merchant JOIN sys_user FOR UPDATE`），停用店铺或停用账号 → 40915。
3. 读取商品骨架（`id, merchant_id, category_id`），缺失 → 40401；跨店商品 → 40001 + `items` 字段错误。
4. 按「分类 ID → 商品 ID」升序加锁：分类非本店或不存在 → 40401，分类禁用 → 40913；商品非本店 → 40401，已下架 → 40902。
5. 扣库使用条件更新 `stock=stock-? WHERE id=? AND merchant_id=? AND status=1 AND stock>=?`，影响行数为 0 即库存不足 → 40903，`data` 带 `productId/productName/stock/requested`，整单回滚。
6. 金额由 `BigDecimal` 逐项 `price × quantity` 精确计算（`setScale(2, UNNECESSARY)`），累加超 `99999999.99` 报 `items`「订单金额超出上限」；任一明细写入失败则主表、明细、库存全部回滚（50001）。
7. 主表 `INSERT` 直接使用 `CURRENT_TIMESTAMP(3)` 与 `DATE_ADD(CURRENT_TIMESTAMP(3), INTERVAL 30 MINUTE)`，保证与 `ck_order_expire` 一致，不受应用时钟影响。
8. 明细保存商品名称、规格、单价快照与 `subtotal`，后续商品改名/改价不影响历史订单。

### 2.5 读模型与 allowedActions

`OrderDetailView`、`OrderSummaryView`、`OrderItemView` 只输出 5.1.1 定义的字段，`requestHash`、`userId` 不对外。`requestId`、`replayed` 用字段级 `@JsonInclude(NON_NULL)`，仅创建/重放响应出现，普通详情读不输出这两个 null。

`allowedActions` 由后端按「状态 + 截止时间 + 店铺与账号状态」计算，不由前端猜测：待付款且未超时且店铺可用 → `["pay","cancel"]`；待付款但已超时或店铺不可用 → `["cancel"]`；其他状态 → `[]`。

## 3 前端 UI-09 确认订单页

| 项目 | 实现 |
| --- | --- |
| 路由 | `/checkout`，`meta.requiresCustomer`；未登录跳 `/login?redirect=/checkout`，非顾客跳首页并带 `notice=customer-forbidden` |
| 选购状态 | `stores/cart.js`：绑定 `merchantId`，跨店加入时清空旧店内容；数量限制 1～99 且不超过库存；金额仅用于本地展示 |
| 商品明细 | 名称、规格、单价、数量增减、移除、本地合计；空选购显示「还没有选购商品」且不发请求 |
| 表单 | 配送/自提单选（默认配送）、联系人（默认取登录昵称）、电话、配送地址、备注；自提时地址输入框整体隐藏 |
| 校验 | 长度与必填在前端先行提示，后端 `data.fieldErrors` 就地回填 `receiver/phone/address/remark/items/orderType` |
| 请求号 | 提交前比较「商品+履约+联系人+电话+地址+备注」签名，内容变化才换新 UUID；网络失败重试复用原号；40907 后换新号并要求重新提交 |
| 结果 | 成功清空选购、提示「订单已提交，请完成模拟支付」、跳 `/orders/mine?created=<id>` 并高亮新订单 |

商品详情页 `ProductDetailView` 增加数量输入与「去确认订单」，店铺页头部显示「选购 N 件 / 我的订单」入口。

## 4 测试与构建

### 4.1 后端

| 命令/检查 | 结果 |
| --- | --- |
| `mvnw -B -Dtest=OrderRequestsTests test` | 9 项通过 |
| `mvnw -B -Dtest=OrderHttpMySqlTests test`（隔离临时 MySQL 8.0.46） | 7 项通过 |
| `mvnw -B test`（`CAKE_MYSQL_TEST_ENABLED=true` + 测试进程随机 `JWT_SECRET_BASE64` + MySQL 8.0.46） | **468 项通过，失败 0、错误 0、跳过 0；BUILD SUCCESS** |
| `mvnw -B -DskipTests package` | 成功，生成 `target/cake-order-platform-0.0.1-SNAPSHOT.jar`（约 33 MB） |

契约测试覆盖：重复商品合并与规范化哈希稳定性、自提带地址/配送缺地址、数量 0/100 与受保护 `price`、超 20 项与非 UUID 请求号、查询半开区间与成对日期、`userId` 受保护与 366 天跨度、支付/取消字段白名单、超大页码 offset 溢出、状态名完整性。

集成测试覆盖：真实下单返回 201 与快照、扣库与重放不二次扣减；混店/下架/禁用分类/库存不足四类拒绝；本人订单分页与服务器分页边界；支付错误码与 `pay_time` 只写一次；取消逐行回补一次；超时支付同事务取消回补；停用店铺阻止下单。测试夹具按 `merchant/order` 归属精确清理，六表计数前后一致。

### 4.2 前端

| 命令 | 结果 |
| --- | --- |
| `npx vitest run src/shop/orders.test.js` | 6 项通过（UI-09 三项、UI-03 三项） |
| `npm test` | 12 个文件、157 项通过（原 151 + 新增 6） |
| `npm run build` | 成功；主 JS 约 1,194 kB（gzip 393.6 kB）、CSS 382 kB（gzip 52.7 kB），保留既有大 chunk 提示 |

UI-09 用例：显示选购商品并提交后端计价请求（断言不含金额字段、请求号为 UUID）；自提隐藏地址且失败重试复用同一请求号；空选购不发请求。UI-03 用例：按 `allowedActions` 显示支付/取消并携带查询条件；未登录跳登录保留 `redirect`；非顾客角色被拒绝。

**环境偏差**：本机 Node v22.23.1 / npm 10.9.8，与 ENV-01 的 24.20.0 不一致；依赖未变，按用户决定待全组统一后整体复跑。

## 5 环境与数据库

| 项目 | 实际结果 |
| --- | --- |
| JDK / Spring Boot / MyBatis-Plus | 18.0.2.1 / 3.5.16 / 3.5.18 |
| Maven Wrapper | 3.3.4 / Maven 3.9.11 |
| MySQL | 隔离临时实例 8.0.46（端口 3307，数据目录在系统临时目录，密码随机且仅存在于测试进程环境变量） |
| 数据库脚本 | 复用 Phase 2 六表 DDL，无新增迁移 |
| 用户数据库 | 未连接 `cake_order_system`、未写入任何开发/测试库 |
| 系统环境 | 未改 PATH、JAVA_HOME、ExecutionPolicy，未安装依赖 |

临时实例建库 `cake_order_system_phase6_test`（`_test` 后缀为测试守卫的硬性要求），执行 `01_create_tables.sql`、`02_create_indexes.sql`、`03_data_constraints.sql`；因本机 MySQL 8.0.46 与原文 8.0.19 的 collation 占位差异，建库时使用 `utf8mb4_0900_as_cs`，与项目已确认规则一致。

## 6 变更文件

后端新增生产代码：

- `entity/`：`OrderRecord`、`OrderLockRecord`、`OrderItemRecord`、`MerchantOrderState`、`ProductSkeleton`、`ProductOrderRecord`、`RestockRecord`、`IdempotencyRecord`
- `dto/OrderRequests.java`、`exception/OrderErrorCode.java`、`exception/BusinessDataException.java`
- `mapper/OrderMapper.java`
- `service/order/OrderService.java`
- `controller/order/CustomerOrderController.java`
- `vo/OrderDetailView.java`、`OrderSummaryView.java`、`OrderItemView.java`、`OrderStatus.java`

后端测试新增：`src/test/java/com/cake/platform/order/OrderRequestsTests.java`、`OrderHttpMySqlTests.java`；`src/test/resources/application-mysql-test.yml` 增加超时任务间隔 3600000 ms，避免调度干扰断言。

修改：`CakeOrderPlatformApplication`（`@EnableScheduling`）、`GlobalExceptionHandler`（`BusinessDataException` 透传 `data`）。

前端新增：`api/orders.js`、`stores/cart.js`、`views/shop/CheckoutView.vue`、`views/shop/MyOrdersView.vue`、`src/shop/orders.test.js`；`styles/catalog.css` 增加 checkout/orders 样式与响应式。

前端修改：`router/index.js`（`/checkout`、`/orders/mine` 与顾客守卫）、`views/shop/ProductDetailView.vue`（数量与加入选购）、`views/shop/ShopProductsView.vue`（选购数量与入口）、`views/auth/LoginView.vue`（顾客登录后落在 `/orders/mine`）、`application.test.js`、`auth/login.test.js`、`shop/shop.test.js`。

未修改：原始需求 DOCX、数据库 DDL、成员一认证/平台管理业务逻辑、成员二商品分类实现、依赖锁。

## 7 证据与重建命令

- `backend/target/surefire-reports/`：468 项测试的最新 XML/TXT（含 `OrderRequestsTests`、`OrderHttpMySqlTests`）。
- `frontend/dist/`：本轮构建产物。
- 临时 MySQL 与服务进程在验证后停止，数据目录已删除。

```bash
# 后端（真实库开关打开）
cd backend
CAKE_MYSQL_TEST_ENABLED=true DB_HOST=127.0.0.1 DB_PORT=<临时实例端口> \
DB_USERNAME=root DB_PASSWORD=<本次随机密码> DB_TEST_NAME=<库名以_test 结尾> \
JWT_SECRET_BASE64=<32 字节随机密钥的 Base64> ./mvnw -B test
./mvnw -B -DskipTests package

# 前端
cd ../frontend && npm test && npm run build
```

## 8 风险、待确认与验收边界

1. **商家与平台订单查询未实现**：API-07/27/42/43 属成员一/四范围，本轮未做，也未在 UI 中伪造入口。
2. **超时与停店同时发生的错误码优先级**（REQ-Q04）仍待确认；Phase 7 当前实现为「先判超时再判店铺」，与 TODO 中的历史疑问保持一致，未擅自写成新规则。
3. **库存回补 INT 上界**（BR-07/09）：下单只扣减，不涉及回补；回补溢出边界保留在 Phase 7 与 TODO。
4. **幂等表容量**：`cake_order` 自身承担幂等，未新增表；`request_id` 保留 36 字符 UUID 长度，未放宽。
5. **订单号规则**：需求未规定格式，当前使用去掉连字符的 UUID（32 位），满足 `uk_order_no` 唯一约束，长度 32 与前端筛选上限一致。
6. **验收场景**：TC-12～18 中本轮有证据的部分为 TC-12（计价与受保护字段）、TC-13（合并与参数拒绝）、TC-14（库存不足整单回滚）、TC-16（重放与 40907/40912）、TC-17（故障回滚）、TC-18（本人分页）；TC-15 并发双顾客抢最后一件库存未在本轮做真实并发压测，仍待 Phase 13；TC-43 的下单快照部分已覆盖。整项不标为通过。
7. **前端尚未做浏览器截图**：本轮 UI-09/UI-03 以组件测试与构建为证据，未在 Chrome 中重拍页面；完整页面验收随 Phase 10/13。
