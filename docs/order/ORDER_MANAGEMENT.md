# 订单管理、模拟支付与商家履约

更新日期：2026-12-08（Asia/Shanghai）。需求依据为根目录实际《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》及已确认补充，重点核对第 3.7、4.3.4、4.3.5、5.2、5.4、6.1 节；原始 DOCX 未修改。第 1～8 节保留 Phase 6/7 顾客模块的历史说明，第 9 节起记录本次 Phase 8 商家订单专项；正式阶段计划的编号不变。

本轮对应小组成员三的分工：ORDER-01、ORDER-02、ORDER-04、ORDER-05、ORDER-06 的顾客侧，API-06、23、24、25、26，UI-09、UI-03，数据表 `cake_order`、`cake_order_item`。两表已在 Phase 2 按原字典建立，本轮不需要新增或修改 DDL。商家接单、履约、拒单（API-07/08/27/28/41）与平台只读订单（API-42/43）不在本轮范围。完整验证记录见 [Phase 6 报告](../../reports/PHASE_6_REPORT.md)、[Phase 7 报告](../../reports/PHASE_7_REPORT.md)。

## 1 接口与返回

所有接口沿用统一响应 `{"code":200,"msg":"success","data":...}`；创建成功 HTTP 201、业务 code 仍为 200。ID 为十进制字符串，金额为两位小数字符串，时间为 `+08:00` ISO 8601 毫秒字符串。五个接口全部要求 CUSTOMER，且服务层只用登录账号的 `user_id` 过滤，不采信请求中的任何归属字段。

| 编号 | 方法与路径 | 接收字段 | 成功结果与业务边界 |
| --- | --- | --- | --- |
| API-06 | POST `/api/orders` | requestId（UUID）、merchantId、items（productId + quantity）、orderType、receiver、phone、address、remark | HTTP 201 订单详情；同请求号同内容重放 HTTP 200 且 `replayed=true` |
| API-23 | GET `/api/orders` | Query：page、size、orderNo、status、orderType、startTime、endTime | 本人 `Order` 分页，附每条 `allowedActions` |
| API-24 | GET `/api/orders/{id}` | Path：id | 本人订单详情，含全部下单快照；他人订单统一 40402 |
| API-25 | POST `/api/orders/{id}/payment` | result：`success` 或 `fail` | 成功 0→7 并写 `pay_time`；失败 40914 且状态不变 |
| API-26 | POST `/api/orders/{id}/cancel` | reason 1～200 字 | 0→4，取消与全量回补同一事务；重复取消 40905 |

下单响应只在首次创建时输出 `requestId` 与 `replayed`，其余字段（含 `acceptTime`、`cancelReason` 等未发生的时间与原因）按原契约输出 null，不做整体裁剪。

## 2 状态机与允许动作

| 状态码 | 含义 | 本轮能否到达 |
| --- | --- | --- |
| 0 | 待付款 | 下单后的初始态 |
| 7 | 待接单 | 模拟支付成功 |
| 1 / 5 / 2 / 6 / 3 | 待制作 / 制作中 / 配送中 / 待自提 / 完成 | 商家与履约阶段，本轮不写入 |
| 4 | 取消 | 用户取消或超时取消 |

`allowedActions` 由后端按「状态 + 店铺可用性 + 是否过期」计算，前端只照结果渲染：

| 条件 | 返回 |
| --- | --- |
| status=0，店铺与服务账号均启用，且当前时间早于 `expire_time` | `["pay","cancel"]` |
| status=0，但已过截止时间或店铺不可用 | `["cancel"]` |
| 其它状态 | `[]` |

前端不自行推断按钮可用性，也不把本地状态直接改成成功；收到 409 时刷新详情取最终状态。

## 3 幂等与请求号

- 唯一键 `uk_order_user_request(user_id, request_id)` 保证同一用户同一请求号只落一笔订单。
- 同时保存 `request_hash`：对白名单字段做长度前缀规范化后取 SHA-256，商品按 ID 升序、数量合并去重，因此字段顺序与重复商品不影响结果。
- 同号同内容：不重复扣库存，返回原订单并标记 `replayed=true`，HTTP 200。
- 同号异内容：40907，要求前端换号重提。
- 并发下插入撞唯一键（`DuplicateKeyException`）：当前事务回滚后在新事务中读取原单；若读不到则返回 40912，避免把未知中间态当成功。
- 前端复用规则：内容未变化时复用原 `requestId`；用户改动了商品、数量、履约方式或联系信息后换新号；收到 40907 立即换号。

## 4 事务、锁与库存

下单在同一事务内完成，加锁顺序固定为 **商家 → 分类 → 商品（按 ID 升序）**，避免与其他写路径交叉死锁。

| 步骤 | 做法 | 失败结果 |
| --- | --- | --- |
| 校验商家 | 锁 `cake_merchant`，要求店铺启用且绑定账号启用 | 40001 / 40915 |
| 校验分类与商品 | 锁定涉及分类，再按 ID 升序锁商品 | 分类不可用 40913、商品下架 40902、不存在 40401 |
| 扣减库存 | `UPDATE cake_product SET stock=stock-? WHERE id=? AND stock>=?` | 影响 0 行即 40903，并在 `data` 返回商品名、请求量、剩余量 |
| 写入订单 | 金额由后端按当前 `price × quantity` 重算，两位小数，不接收客户端金额 | 超上限 40001 |
| 写入明细 | 每项保存商品名、规格、单价、数量、小计的**快照** | — |

取消时先条件更新 `status=0 → 4`，只有影响 1 行的事务才继续回补；回补按明细逐行 `stock=stock+quantity`，因此重复调用不会二次加库存。取消原因非空时写 `cancel_reason`，超时写入固定值 `UNPAID_TIMEOUT`，停店写入 `MERCHANT_UNAVAILABLE`。

## 5 超时处理

- `expire_time` 在插入时由 SQL 计算为 `create_time + 30 分钟`，与 `ck_order_expire` CHECK 约束一致。
- 定时任务 `fixedDelay=60000`（可用 `cake.order.timeout-scan-ms` 覆盖），每次最多取 500 条 `status=0 AND expire_time<=now` 的候选，按 `expire_time, id` 排序。
- 每笔订单在**独立事务**中重新加锁复核状态与截止时间后再取消，单笔失败只记日志，不阻塞整批。
- 支付入口会主动检查截止时间：已过期则先提交取消并回补，再返回 40908；店铺已停用同理返回 40915。取消已提交后才抛异常，不会因回滚丢掉已完成的取消。
- 本轮不提供强制触发超时的公开接口，测试通过直接构造过期数据覆盖。

## 6 参数错误与实现选择

- 参数失败为 HTTP 400 / 40001，`data.fieldErrors` 仅含公开字段与字符串数组；受保护字段（id、userId、merchantId、amount、price、status、payTime、allowedActions 等）优先 40302。
- `items` 必须为 1～20 项；同一商品重复出现时合并数量；单行数量 1～99，合并后总量也不得超过 99。
- `orderType` 只接受 1（配送）和 2（自提）；自提订单携带 address 直接返回字段错误，配送订单 address 必填。
- 订单列表 `size` 1～100、默认 10；`orderNo` 最长 32 字符；`startTime` 与 `endTime` 必须成对，跨度不超过 366 天，按半开区间查询；排序固定 `create_time DESC, id DESC`。
- 订单号采用 32 位去连字符 UUID，满足 `uk_order_no` 且与前端 32 字符筛选上限一致。需求未规定格式，属实现选择。
- 查询接口不接受请求体；`GET` 带 body 或未知查询参数时按参数错误处理，受保护字段仍返回 40302。

## 7 页面

| 页面 | 路由 | 已实现内容 | 边界 |
| --- | --- | --- | --- |
| UI-09 确认订单页 | `/checkout` | 唯一商家与选购明细、数量增减、配送/自提切换（自提隐藏地址）、联系人电话地址备注、后端计价、请求号按内容变化复用、成功后跳转我的订单 | 跨店商品要求先确认清空；不发送价格字段 |
| UI-03 我的订单页 | `/orders/mine` | 订单号/状态/履约方式/日期筛选、分页、明细展开、按 `allowedActions` 显示模拟支付与取消、取消原因弹窗、失败后刷新 | 只显示本人订单；待接单及以后状态无操作按钮 |

两页均要求 CUSTOMER，未登录跳转 `/login` 并保留目标地址，非顾客角色返回首页提示无权限。支付弹窗明确标注「模拟支付，不发生真实扣款」，提供演示成功与演示失败两个结果。

## 8 验证范围与遗留

本轮新增 9 项请求契约测试与 7 项真实 MySQL/HTTP 集成测试，全量后端 468 项（MySQL 8.0.46，失败/错误/跳过 0）、前端 12 文件 157 项通过，`package` 与 `build` 成功。真实库验证覆盖：重放不二次扣库、同号异内容 40907、支付 0→7 与重复支付 40904、`fail` 40914、超时 40908 与库存回补、取消后逐行回补一次、重复取消 40905、超库存 40903 携带商品信息、本人订单隔离与筛选。

未完成/待确认：

1. **REQ-Q04**：同一支付同时满足「已超时」与「店铺停用」时，当前实现先判超时返回 40908、原因写 `UNPAID_TIMEOUT`；两种情形都已取消并回补一次，错误码优先级待确认。
2. **BR-07/09**：订单占用库存期间商家把库存加到 INT 上限，取消回补可能溢出；未做截断，也未新增库存流水表。
3. TC-15 并发抢最后一件库存只做了条件更新逻辑验证与顺序测试，未做真实多线程压测。
4. 商家侧订单接口与页面（API-07/08/27/28/41、UI-05）未实现，订单状态 1/5/2/6/3 本轮没有写入路径。

## 9 本次 Phase 8 商家订单管理与履约（2026-12-08）

本次授权在 `D:\study\cake` 补齐 ORDER-02/03/04/07 的商家侧、五个商家接口和 UI-05。第 8 节的“未实现”属于 Phase 6/7 当时记录；商家接口和页面现已实现。原计划 Phase 6/7/11 的归属不重编号，统计与平台订单不在本次范围。

### 9.1 五个商家接口

| 编号 | 方法与路径 | 请求 | 成功行为 |
| --- | --- | --- | --- |
| API-07 | GET `/api/merchant/orders` | QOrder + 可选 userId | 仅本店 OrderSummary 分页，全部筛选 AND，含 userId、allowedActions，不展开 items |
| API-27 | GET `/api/merchant/orders/{id}` | id | 本店 OrderDetail，含 userId、快照、联系方式、地址及全部事件时间 |
| API-41 | POST `/api/merchant/orders/{id}/accept` | expectedStatus=7 | 7→1，写一次 acceptTime，不扣库存 |
| API-28 | POST `/api/merchant/orders/{id}/cancel` | reason，trim 后 1～200 字符 | 0/7/1→4；状态、原因、时间、原明细全量库存回补同事务；7 为拒单 |
| API-08 | PATCH `/api/merchant/orders/{id}/status` | expectedStatus、status | 仅执行下表五条合法转换，记录对应事件时间 |

| 原状态 | 目标 | 履约方式 | 新写时间 |
| --- | --- | --- | --- |
| 1 待制作 | 5 制作中 | 配送或自提 | startTime |
| 5 制作中 | 2 配送中 | 1 配送 | deliveryTime |
| 5 制作中 | 6 待自提 | 2 自提 | readyTime |
| 2 配送中 | 3 完成 | 1 配送 | completeTime |
| 6 待自提 | 3 完成 | 2 自提 | completeTime |

所有 ID 为字符串，时间仍为 MySQL `CURRENT_TIMESTAMP(3)` 来源、`+08:00` 毫秒格式，金额为两位小数字符串。商家专用 VO 增加需求规定的 userId，不改变顾客 API-23/24 的字段。40402 统一表示不存在或非本店；已取消再次取消 40905，状态/并发/类型不合法 40906。可定位参数错误仍为 `data.fieldErrors`，无法可靠定位为 `data=null`。

QOrder 使用 page、size、orderNo、status、orderType、startTime、endTime，经营查询另加 userId。订单号精确匹配、最长 32 字符；时间成对且 start<end、最多 366 天，作用于 create_time 半开区间，固定倒序分页。顾客信息查询使用 userId；不新增 phone、receiver 或 keyword 参数。客户端 merchantId 不能用于换店，按受保护字段拒绝。

### 9.2 权限、并发与回补

JWT 过滤器每请求读取数据库当前身份，五接口均限 MERCHANT。查询和锁单强制服务器身份的 merchant_id，写事务还锁账号复核当前角色、启用状态、tokenVersion 和店铺绑定。店铺停用与账号禁用分开：停用店铺不阻止已支付历史订单接单、拒单和履约，禁用账号仍拒绝。

接单及推进使用订单 ID、本店 ID、原状态、合法履约类型条件更新，并检查对应事件时间未写入。原状态已变、重复、跳级和回退不覆盖既有时间。API-08 不承担接单、支付或取消。

商家取消先在事务中读取本店订单的观察状态，再锁订单并复核。若同一旧状态已被其他操作改变，返回 40906；若已取消，优先 40905。接单成功后另发起、观察到新状态 1 的取消仍属于合法取消。取消请求保持只有 reason，不额外增加 expectedStatus 字段。

商家使用独立的 `cancelForMerchant` 条件更新；原顾客/超时取消 SQL 仍限定 status=0。三条取消路径共用从旧循环提取的 `OrderInventoryRestorer`：原明细按 product_id 升序锁定，逐件原子加库存，任何一件回补失败则整事务回滚。取消保留 payTime 和 acceptTime；无真实退款、库存流水或新表。

**REQ-Q05 仍未决**：商家将现货加到 INT 上限后，取消全量回补可能溢出。已验证此时返回 50001，订单、原因、时间和已回补的其他商品均回滚；这证明失败安全，不能视为该极端场景已能成功取消。没有擅自截断或丢弃库存，也没有修改增库规则。

### 9.3 商家 allowedActions 与 UI-05

| 状态/类型 | 商家 allowedActions |
| --- | --- |
| 0 | cancel |
| 7 | accept、cancel（拒单） |
| 1 | start、cancel |
| 5 + 配送 | dispatch |
| 5 + 自提 | ready |
| 2 或 6 | complete |
| 3、4 | 空数组 |

`/merchant/orders` 复用商家守卫、布局、分页、字段错误及现有暖色样式，商家登录默认进入此页。列表包含顾客联系方式和 userId、订单号、金额、状态、类型和创建时间。Summary 不含 items，页面对当前页的详情请求最多四个并发生成商品数量摘要；摘要失败单独显示重试，不伪造商品。

所有写操作弹窗确认；拒单/取消理由必填。自提完成前输入并匹配完整订单号、顾客 phone，两项匹配才启用确认；API-08 请求仍只有 expectedStatus/status。详情显示完整快照、单价、数量、金额、配送地址或自提说明、备注、原因及十个生命周期/更新时间字段。

提交期间按钮禁用且函数入口防重入。成功刷新列表和已打开详情；409 关闭过期确认并刷新服务器状态，500 保留理由，错误通过现有 Axios RequestError 结构显示。切换详情失败清除上一单；已修改但未提交的无效筛选草稿不阻止动作后的刷新。加载、空列表、网络错误与重试均有明确反馈。

### 9.4 验证证据

新增后端 6 项请求测试、12 项真实 MySQL/HTTP/并发/回滚测试，完整后端 486 项通过，test 和不跳测试的 package 均成功；前端 14 文件 190 项通过，build 成功。浏览器实测、截图、文件清单、遗留事项和最终验收结论见 [Phase 8 报告](../../reports/PHASE_8_REPORT.md)，不以构建或组件测试代替浏览器验收。
