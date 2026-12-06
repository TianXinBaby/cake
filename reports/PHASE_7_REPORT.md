# Phase 7 模拟支付、取消与超时处理实施报告

日期：2026-12-06（Asia/Shanghai）。项目：基于 Spring Boot + Vue 的蛋糕店订单管理系统。

**结论：成员三分工范围中「模拟支付、取消订单、超时处理」部分（ORDER-04/05/06 的顾客侧，API-25/26，UI-03 的支付与取消操作、ORDER-06 后台扫描任务）已实现。支付严格 0→7 并只写一次 `pay_time`；`result=fail` 返回 40914 且状态不变；取消与全量回补同事务且只生效一次；超时以数据库时钟与 `expire_time` 判定，后台每 60 秒扫描、单笔独立事务，支付入口主动检查超时。错误响应不回滚已提交的取消（先提交取消事务，再抛 40908/40915）。后端 468 项、前端 157 项全部通过，`package` 与 `build` 成功；未改 DDL、未连接用户数据库、未执行 Git 操作。**

## 1 授权范围与需求核对

| 编号 | 范围 | 本轮状态 |
| --- | --- | --- |
| ORDER-05 | 模拟支付 | 已实现（API-25） |
| ORDER-04 | 取消订单（顾客侧） | 已实现（API-26）；商家 API-28 未授权未实现 |
| ORDER-06 | 未付款超时处理 | 已实现（后台任务 + 支付入口主动检查） |
| UI-03 | 我的订单页（支付/取消/明细） | 已实现，含 `allowedActions` 驱动的按钮 |
| UI-09 | 确认订单页的支付提示 | 已实现（提交后跳转提示 30 分钟内支付） |

编码前核对需求 3.3.1 状态机、3.4 BR-07～10、3.7 错误码、4.3.1 PAY-01～04 与超时规则、5.2 API-25/26、8.2 TC-19～25。DDL 未改：`cake_order.pay_time/cancel_time/cancel_reason`、`ck_order_expire` 沿用 Phase 2 定义。

## 2 后端交付

### 2.1 接口

| 编号 | 方法与路径 | 实现要点 |
| --- | --- | --- |
| API-25 | POST `/api/orders/{id}/payment` | 仅 CUSTOMER 本人；`result` 必填且只能是 `success`/`fail`，不接受金额；成功 200 返回 OrderDetail（status=7、`payTime` 写入、`allowedActions=[]`） |
| API-26 | POST `/api/orders/{id}/cancel` | 仅 CUSTOMER 本人；`reason` 必填 1～200 字符；200 返回 OrderDetail（status=4）；取消时间、原因与全部明细回补同事务 |
| ORDER-06 | 后台任务（无对外接口） | `@Scheduled(fixedDelay=60000)` 扫描 `status=0 AND expire_time<=CURRENT_TIMESTAMP(3)`，单批上限 500，单笔独立事务 |

### 2.2 支付（PAY-01～04）

在单个事务内按以下顺序处理，所有判定都用数据库时钟 `CURRENT_TIMESTAMP(3)`，不使用客户端倒计时：

1. `SELECT ... FOR UPDATE` 按 `id + user_id` 锁订单；不存在或非本人 → 40402。
2. 已取消（status=4）→ 40905；已支付（status=7 及其他非 0 状态）→ 40904。
3. `now >= expire_time` → 在同一事务内执行取消 + 回补，**提交后**再抛 40908「订单已超时取消」。
4. 锁商家与其绑定账号；停用 → 同事务取消 + 回补，提交后抛 40915「商家暂不可下单」。
5. `result=fail` → 返回 40914，订单状态与各时间字段不变，仍可在截止前重试。
6. `result=success` → `UPDATE ... SET status=7, pay_time=CURRENT_TIMESTAMP(3) WHERE id=? AND user_id=? AND status=0 AND CURRENT_TIMESTAMP(3)<expire_time`；影响行数不为 1 视为状态已变 → 40906。

「先提交取消、后抛异常」是本阶段的明确实现选择：错误响应若回滚事务，会出现「接口报超时但订单仍待付款」的矛盾状态。`cancelTimeout`、`cancel` 与 `pay` 都走同一个 `cancelLocked`，保证回补只发生一次。

### 2.3 取消（BR-07/08）

- 锁订单 → 不存在/非本人 40402；已取消 40905；非待付款 40906。
- `UPDATE cake_order SET status=4, cancel_time=CURRENT_TIMESTAMP(3), cancel_reason=? WHERE id=? AND status=0`，仅当影响行数为 1 才继续回补，天然防止重复取消导致的二次回补。
- 回补来源是 `cake_order_item` 原始明细（`product_id`、`quantity`），按 `product_id` 升序 `FOR UPDATE` 后逐行 `stock=stock+quantity`；任一更新影响行数不为 1 则整事务回滚并报 50001。
- 取消原因：顾客填写内容；超时任务写 `UNPAID_TIMEOUT`；店铺不可用写 `MERCHANT_UNAVAILABLE`。

### 2.4 超时（ORDER-06）

- 付款截止点由数据库在下单时写死为 `create_time + 30 分钟`，并受 `ck_order_expire` 约束保护，任何路径都无法写出不一致的 `expire_time`。
- 后台任务 `OrderTimeoutTask` 默认 `initialDelay=60s`、`fixedDelay=60s`，可由 `cake.order.timeout-initial-delay-ms`、`cake.order.timeout-scan-ms` 覆盖（测试配置设为 3600000 以免干扰断言）。
- `OrderTimeoutService.scan()` 先取候选 ID 列表，再逐笔调用 `cancelTimeout(id)`：每笔一个独立事务，先重新加锁并复核 `status=0` 且已过期，因此并发支付或手工取消先成功时该笔直接跳过（返回 false），不会覆盖终态。
- 单笔异常只记录 `orderId + 异常类名`（不记敏感值），下一轮扫描自然重试，不阻塞批内其他订单。

### 2.5 allowedActions

后端按角色/状态/截止时间计算并随列表与详情返回，前端只渲染不推断：

| 条件 | allowedActions |
| --- | --- |
| status=0、未超时、店铺与账号均启用 | `["pay","cancel"]` |
| status=0、已超时或店铺/账号停用 | `["cancel"]` |
| 其他状态 | `[]` |

### 2.6 错误码

| 码 | HTTP | 场景 |
| --- | --- | --- |
| 40402 | 404 | 订单不存在或非本人 |
| 40904 | 409 | 已支付重复支付 |
| 40905 | 409 | 已取消再次取消 |
| 40906 | 409 | 状态不允许（非待付款、并发状态已变） |
| 40907 | 409 | 下单请求号内容冲突（Phase 6） |
| 40908 | 409 | 支付时已超时（已先提交取消与回补） |
| 40912 | 409 | 同号请求处理中（Phase 6） |
| 40914 | 409 | 模拟支付失败，状态不变 |
| 40915 | 409 | 店铺/账号停用（下单与支付，支付时先取消回补） |

## 3 前端 UI-03 我的订单页

| 项目 | 实现 |
| --- | --- |
| 路由 | `/orders/mine`，`meta.requiresCustomer`；守卫与 UI-09 一致 |
| 筛选 | 订单号（精确、≤32）、状态（9 项含全部）、履约方式、开始/结束日期（成对，转 `startTime/endTime` 带 +08:00 时区）；重置恢复默认并重新查询 |
| 列表 | 订单号、店铺快照名、履约方式、下单时间、状态徽标、金额、联系人、待付款截止时间、取消时间；`created` 参数命中的新订单高亮 |
| 分页 | 复用 `AdminPagination`，page/size 变化即重新查询 |
| 明细 | 「查看明细」按需拉取 API-24，展示地址（自提显示「到店自提」）、备注、取消原因、逐项快照与后端合计 |
| 支付 | 仅 `allowedActions` 含 `pay` 时显示；点击即调用 API-25（`result=success`），成功后提示并刷新列表；失败按错误码提示后刷新，保持与服务端一致 |
| 取消 | 仅 `allowedActions` 含 `cancel` 时显示；`ElMessageBox.prompt` 收集 1～200 字原因，取消弹窗不发请求；成功后提示「订单已取消，库存已回补」并刷新 |
| 错误处理 | 统一 `operation-error`/`shop-error` 展示，`fieldErrors` 就地回填筛选字段；操作期间按钮禁用显示「处理中…」 |

## 4 测试与构建

### 4.1 后端

| 检查 | 结果 |
| --- | --- |
| `OrderHttpMySqlTests`（真实 MySQL 8.0.46） | 7 项通过，其中支付、取消、超时、停店四类为本阶段主体 |
| `OrderRequestsTests` | 9 项通过（支付/取消字段白名单、状态名完整性） |
| `mvnw -B test` 全量 | **468 项通过，失败 0、错误 0、跳过 0；BUILD SUCCESS** |
| `mvnw -B -DskipTests package` | 成功，JAR 约 33 MB |

本阶段集成断言要点：

- 支付成功只写一次 `pay_time`，`accept_time` 保持为空；重复支付 40904；`result=fail` 40914 且订单字段不变。
- 取消后每行明细按原数量回补一次；再次取消 40905 且库存不再变化；非待付款 40906。
- 超时支付：构造 `create_time` 提前 31 分钟、`expire_time` 提前 1 分钟（同时满足 `ck_order_expire`），支付返回 40908，同时订单已为 4、库存已回补、`cancel_reason=UNPAID_TIMEOUT`，证明取消已提交而非被错误响应回滚。
- 停用店铺：下单 40915；对既有待付款订单支付返回 40915，且订单已取消、库存已回补、原因为 `MERCHANT_UNAVAILABLE`。
- 夹具清理按本次创建的 `merchant/order` 精确回收，六表计数前后一致。

### 4.2 前端

| 命令 | 结果 |
| --- | --- |
| `npx vitest run src/shop/orders.test.js` | 6 项通过 |
| `npm test` | 12 个文件、157 项通过 |
| `npm run build` | 成功（大 chunk 提示保留） |

UI-03 相关断言：只有 `allowedActions` 含对应动作才渲染「模拟支付」「取消订单」；支付请求体严格为 `{"result":"success"}`；支付成功后列表刷新并显示「待接单」；筛选提交携带 `page/size/status`。

**环境偏差**：Node v22.23.1 / npm 10.9.8，与 ENV-01 的 24.20.0 不一致，按用户决定待全组升级后整体复跑。

## 5 环境与数据库

同 [PHASE_6_REPORT.md](PHASE_6_REPORT.md) 第 5 节：JDK 18.0.2.1、Spring Boot 3.5.16、MyBatis-Plus 3.5.18、Maven Wrapper 3.3.4、隔离临时 MySQL 8.0.46（端口 3307，`cake_order_system_phase6_test`）；未连接用户开发库，未新增 DDL，验证后停止实例并删除数据目录。

## 6 变更文件

本阶段与 Phase 6 共享同一批文件，增量集中在：

- 后端新增：`service/order/OrderTimeoutService.java`、`service/order/OrderTimeoutTask.java`；`OrderService` 内 `pay`、`cancel`、`cancelTimeout`、`cancelLocked`、`customerActions`；`OrderMapper` 内 `lockOrderForUser`、`lockOrderForTimeout`、`markPaid`、`cancel`、`restockItems`、`restock`、`timeoutCandidates`；`OrderErrorCode` 的 40904/40905/40906/40908/40914/40915。
- `CakeOrderPlatformApplication` 增加 `@EnableScheduling`。
- 前端：`MyOrdersView.vue` 的支付/取消/明细与筛选；`api/orders.js` 的 `payMyOrder`、`cancelMyOrder`、`getMyOrder`。
- 测试：`OrderHttpMySqlTests` 的支付/取消/超时/停店用例；`orders.test.js` 的 UI-03 用例。

未修改：需求 DOCX、DDL、成员一认证/平台管理、成员二商品分类、依赖锁。

## 7 证据与重建命令

- `backend/target/surefire-reports/com.cake.platform.order.OrderHttpMySqlTests.txt`：7 项真实库/HTTP 结果。
- `backend/target/surefire-reports/`：468 项全量结果。
- `frontend/dist/`：本轮构建产物。

```bash
cd backend
CAKE_MYSQL_TEST_ENABLED=true DB_HOST=127.0.0.1 DB_PORT=<临时实例端口> \
DB_USERNAME=root DB_PASSWORD=<本次随机密码> DB_TEST_NAME=<库名以_test 结尾> \
JWT_SECRET_BASE64=<随机密钥 Base64> ./mvnw -B -Dtest=OrderHttpMySqlTests test
./mvnw -B test && ./mvnw -B -DskipTests package
cd ../frontend && npm test && npm run build
```

## 8 风险、待确认与验收边界

1. **REQ-Q04 优先级未定**：同一支付同时满足「已超时」与「店铺停用」时，当前实现返回 40908（先判超时），取消原因写 `UNPAID_TIMEOUT`。两种情形都必须取消并回补一次，这一点已满足；错误码优先级仍待用户确认，未写入新规则。
2. **BR-07/09 回补溢出**：若商家在订单占用库存期间把库存加到 INT 上限，取消回补可能溢出。本轮未截断、未丢弃回补、未新增库存流水表；保留为待确认项。
3. **商家取消 API-28 未实现**：订单状态 7/1 的商家侧取消属成员一/四范围，当前只有顾客侧取消。
4. **MERCHANT 接单未实现**：支付后进入 7「待接单」，后续 7→1→5/2/6→3 由 API-08/41 负责，属成员四范围；本轮不伪造推进入口。
5. **UI-03 的时间展示**：统一按 `Asia/Shanghai` 格式化为「YYYY/MM/DD HH:mm」，不显示秒；后端时间为毫秒精度，展示层面截断。
6. **验收场景**：TC-19（支付成功与重复支付）、TC-20（模拟失败与他人/匿名）、TC-21（超时自动取消）、TC-22（超时与停店先取消回补）、TC-23（顾客取消与回补一次）、TC-24（已取消/已支付拒绝）、TC-45 的顾客侧部分已有证据；TC-25～28 的商家履约部分未执行，整项不标为通过。
7. **浏览器截图未重拍**：本轮以组件测试与后端集成测试为证据，UI-03/UI-09 的视觉验收留到 Phase 10/13 全页面联调。
