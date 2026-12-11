# Phase 8.1：库存 INT 上限与订单取消回补规则提案

日期：2026-12-08（Asia/Shanghai）。项目：`D:\study\cake`；分支：`ydy-dev`。

**状态：分析完成，待项目负责人确认；未实施任何业务变更。** 本轮仅新增本文件，保留 Phase 8 的 PARTIAL 结论以及已有未提交修改，不修改 Java、Vue、SQL、数据库、状态机、需求原件或其他文档，不提交或推送 Git，不进入 Phase 9。

**建议供确认：优先考虑 A 作为保持现有 INT 结构的保守处理规则，但明确它只保证失败时完整回滚，不能保证所有订单最终都可取消。** 有依据的人工库存调整与取消重试分属两笔事务；不得通过虚减、截断或丢弃库存换取“取消成功”。若负责人要求容量问题不能阻止合法取消，应进一步确认 C 的容量预留规则；B 单独扩容只能推迟同类边界，不能从逻辑上消除问题。以上均为提案，不是已生效决定。

## 1. 当前问题、复现条件与现有实现

### 1.1 问题边界

设 `M=2147483647`，`S_i` 为商品 i 当前可售库存，`q_i` 为本单原明细需要回补的数量。只有本单每件商品均满足 `S_i + q_i ≤ M`，现有库存字段才容纳得下全部回补。任一件满足 `S_i + q_i > M`，即使订单仍为允许取消的 0、7、1，取消也可能因库存容量失败。

根因是两项要求同时存在：BR-09 允许人工调整后的可售库存达到 M；BR-07/API-28 要求取消时全部原明细回补。可售库存没有为已扣减且仍可取消的订单预留回补容量。并发控制能够防止重复写入，但不能增加字段容量。

### 1.2 可复现的条件示例

以下是对现有规则的步骤说明，不是本轮执行记录：

| 步骤 | 商品 A | 商品 B | 订单 |
| --- | ---: | ---: | --- |
| 初始库存 | 10 | 10 | 尚未下单 |
| 下单，A 买 2 件、B 买 1 件 | 8 | 9 | 状态 0；明细保存原数量 |
| 支付并接单 | 8 | 9 | 状态 1；payTime、acceptTime 已发生 |
| 按 API-29 规则增加 B：expectedStock=9、delta=M−9 | 8 | M | 仍为状态 1 |
| API-28 取消 | 先尝试回补 2 | 回补 1 将超过 M | 整个取消事务失败并回滚 |
| 回滚后 | 8 | M | 仍为 1；原原因、所有时间、明细及金额不变 |

状态 7 的拒单、状态 0 的商家取消也存在同一容量条件。把“拒单”换成“取消”的按钮名称不会改变回补结果。

### 1.3 已有证据及其限制

已检查 [Phase 8 报告](PHASE_8_REPORT.md)、现有 Surefire 结果和 [MerchantOrderHttpMySqlTests.java](../backend/src/test/java/com/cake/platform/order/MerchantOrderHttpMySqlTests.java) 第 298～308 行的 `secondLineRestockOverflowRollsBackCancellationReasonTimesAndFirstLineStock`。该测试把第二商品设为 M，取消返回 HTTP 500／50001，并断言订单详情与原值相等、第一商品仍为 8、第二商品仍为 M。

这证明回补失败后没有部分取消、部分回补或事件时间残留。该测试的库存上调由测试夹具直接构造，**没有证明完整的 API-29 减库后重试流程，也没有证明当前商品页面能提交合法减库**。本轮只读检查，没有重跑测试或重新连接数据库。

### 1.4 当前事务与接口检查

| 检查对象 | 现有行为 | 代码依据 |
| --- | --- | --- |
| 库存字段 | signed INT、NOT NULL、默认 0；明确上限 M | [建表脚本](../database/schema/01_create_tables.sql) 第 60 行；[CHECK 脚本](../database/constraints/03_data_constraints.sql) 第 48 行 |
| 创建订单 | 锁商品，原子扣减，订单及快照同事务 | [OrderMapper.java](../backend/src/main/java/com/cake/platform/mapper/OrderMapper.java) 第 62～70 行；[OrderService.java](../backend/src/main/java/com/cake/platform/service/order/OrderService.java) |
| API-28 | 观察本店状态、锁订单、复核当前认证、按原状态条件取消，再回补 | [MerchantOrderService.java](../backend/src/main/java/com/cake/platform/service/order/MerchantOrderService.java) 第 68～86 行；OrderMapper 第 184～189 行 |
| 共享回补 | 原明细按 product_id 升序加锁，逐件原子加库存；错误传播到外层事务 | [OrderInventoryRestorer.java](../backend/src/main/java/com/cake/platform/service/order/OrderInventoryRestorer.java) 第 13 行起；OrderMapper 第 137～143 行 |
| API-29 | 本店、非零 delta、expectedStock 条件更新；独立事务；过期原库存返回 40911 | [CatalogRequests.java](../backend/src/main/java/com/cake/platform/dto/CatalogRequests.java) 第 57～68 行；[CatalogMapper.java](../backend/src/main/java/com/cake/platform/mapper/CatalogMapper.java) 第 109～113 行；[MerchantCatalogService.java](../backend/src/main/java/com/cake/platform/service/catalog/MerchantCatalogService.java) 第 108～120 行 |
| API-08 | 仅合法制作/配送/自提状态和时间更新，不扣减、不回补库存，不允许取消 | MerchantOrderService 第 89～103、146～154 行；OrderMapper 第 191～204 行 |
| 当前溢出响应 | 未识别为专用业务情形，按通用系统异常返回 50001 | [GlobalExceptionHandler.java](../backend/src/main/java/com/cake/platform/exception/GlobalExceptionHandler.java) 第 144～148 行 |

当前 `ck_product_stock` 明确检查 `stock BETWEEN 0 AND 2147483647`，不是只有 INT 类型在限制范围。只把列改宽而不审查 CHECK、DTO 和 SQL，不构成完整扩容。

## 2. 原需求依据与授权边界

实际需求文件为根目录[第5组+肖琳+蛋糕店订单管理系统需求说明书.docx](../第5组+肖琳+蛋糕店订单管理系统需求说明书.docx)。当前文件仍为 V1.1 业务依据；旧 `_V1.1.docx` 文件名与历史基线快照的差异已在 Phase 8 报告说明。本轮重新核对以下原文段落及表格，并参照[数据字典](../docs/database/DATA_DICTIONARY.md)、[索引与约束](../docs/database/INDEX_AND_CONSTRAINTS.md)和[需求基线](../docs/requirements/REQUIREMENTS_BASELINE.md)；原件不改。

| 原文位置 | 已明确的要求 | 对本提案的约束 |
| --- | --- | --- |
| 3.4 BR-07；5.3 API-28 | 商家仅取消 0/7/1；取消及全量回补“同事务提交或回滚”；只有成功转为 4 的事务可回补 | 不能先取消后补库，不能少补；事务失败保留原单 |
| 3.4 BR-08、BR-11 | 重复取消不回补，制作后禁止取消，同单并发核验，多商品按 ID 升序，故障回滚 | 任何方案都不能放宽终态、重复回补或吞掉失败 |
| 3.4 BR-09；5.3 API-29 | 本店库存；delta+expectedStock；结果 0～M；禁止覆盖订单扣减或回补 | 已允许合法负增量，但没有明确授权自动减掉回补量或按占库缩小增库上限 |
| 4.3.3 商品数据字典 stock 行 | INT、32 位、0～M；“可售库存；创建订单扣减，合法取消回补” | 扩容必须作为批准的需求补充，不能说原文原本允许更大值 |
| 3.7 错误码表 50001 | 系统故障安全响应，事务全部回滚 | 当前通用失败有依据，专用容量冲突码及响应字段没有依据 |
| 5.3 API-08；3.3.1 状态机 | 仅 1→5、配送 5→2→3、自提 5→6→3；不用于支付、接单、取消 | 不得用虚假制作或完成绕过取消失败 |
| 4.5 DATA-02、04、05、07 | 终态及历史快照保护；取消与完成互斥；事件时间和顺序一致 | 不改历史明细数量、金额、payTime/acceptTime；失败不写 cancelTime |
| 3.6 统计表、STAT-R01 | 仅已完成状态 3，以 complete_time 统计销售额、订单量和销量 | 未取消成功的 0/7/1 与已取消 4 均不计销售；不能伪造完成 |

**已经有原文依据的是：溢出失败整单回滚，以及商家经现有 API-29 作合法库存调整。尚未确定的是：是否正式接受“因容量不足暂时不能取消”作为业务规则，如何恢复、如何反馈，以及是否调整容量或增库准入。** 本提案不代替这些决定。

MySQL 技术文档仅用于类型、算术和迁移评估，不作为新增业务规则的来源。严格模式会拒绝越界赋值；放松模式可能截断到端点。因此不能通过关闭严格模式规避本问题，否则会引入少补且表面成功的风险。[MySQL 8.0 越界与溢出说明](https://dev.mysql.com/doc/refman/8.0/en/out-of-range-and-overflow.html)

## 3. 方案 A／B／C 的优缺点

### 3.1 A：容量不足则拒绝本次取消，整单回滚，有依据调整后重试

**拟议规则，待确认：** 取消或拒单发生任一商品回补溢出时，不生效本次取消，不提交任何回补，不写取消原因或时间；保留原状态及已发生的支付/接单时间。商家先核实真实库存，可按原 API-29 作有业务依据的调整，再重新查询订单及库存后决定是否重试 API-28。

需要区分两个层面：当前已实现的故障回滚可继续保护数据；将“容量不足”正式定义成可识别、可解释、可重试的正常业务失败，仍待批准。当前保持 50001，不在本提案分配新业务码、复用 40906/40911 或增加响应字段。

优点：不修改六表、字典容量或状态机；不丢弃回补量；复用已有身份、归属、条件更新和一次回补机制；变更面较小，容易保留已验证成果。

限制及风险：

- 不是“截断后仍取消”。无空间时原订单仍为 0/7/1，可能长期无法取消或拒单；不能据此宣称无条件满足全量回补或关闭 REQ-Q05。
- 对商品 i 的容量缺口为 `max(0, S_i + q_i − M)`。该数值只是容量分析，**不是自动减库指令**。如果真实库存确实需要全部保留，仅为腾出数值空间而扣掉缺口，会造成账面库存失真；不得实施无依据减库。
- API-29 调整与 API-28 取消是两笔独立事务。调整已提交后，取消再次失败不会撤销该调整；两次调用之间其他增库、其他订单回补、状态推进等仍可使重试失败。多商品必须逐件重新核对，旧 expectedStock 冲突仍按 40911 刷新确认。
- 原订单若已开始制作，则失去取消资格；不得为恢复操作放宽状态机。调整库存不是取消预约或状态锁定。
- 店铺停用而账号启用时，现服务没有对 API-29 设置店铺启用门槛，可继续合法调库及处理历史已付单；账号禁用仍拒绝，不能绕过认证。

**当前 UI 恢复路径并未打通。** [validation.js](../frontend/src/catalog/validation.js) 第 19～21 行的 `integer()` 只接受非负数，第 64 行却用其解析 delta，导致 `delta=-1、expectedStock=10` 这种后端允许的减库也被页面拦截。[ProductsView.vue](../frontend/src/views/merchant/ProductsView.vue) 第 130～160 行在请求前使用该校验。现有 [validation.test.js](../frontend/src/catalog/validation.test.js) 第 70～79 行没有合法减库成功用例；[API 测试](../frontend/src/api/catalog.test.js) 的负 delta 请求绕过页面校验，不能证明 UI 能操作。此为本轮静态发现，未修复、未执行新测试。

另外，当前 50001 没有准确标出溢出商品或容量缺口；UI-05 未提供商品 ID 定位到库存页面的快捷入口。若批准 A，应另行确认是否补充错误提示、受控诊断和页面定位，而不是把这些能力写成已有功能。UI-05 目前在 500 后保留本弹窗原因，但离开订单页面去调库再返回，不承诺保留未提交内容。

### 3.2 B：扩大 stock 字段容量

| 候选 | 容量与实现影响 | 局限 |
| --- | --- | --- |
| INT UNSIGNED | 上限 4294967295，仍为 4 字节；Java 库存至少改 long，前端该范围仍可精确表示 | 仅扩大约一倍；原 CHECK、Java int、DTO/SQL 上限不改则仍不可用；还需复审无符号算术 |
| BIGINT（保留非负约束） | 上限 9223372036854775807，8 字节；Java long 能存，边界加法需防中间结果溢出 | 完整范围超 JavaScript 安全整数，需确认业务上限及传输契约 |
| BIGINT UNSIGNED | 上限 18446744073709551615；完整范围需 BigInteger 和精确 JDBC 绑定 | 跨层改动更大，不能用 Java long 或普通 JSON 数字覆盖完整范围 |

类型容量依据：[MySQL 8.0 整数类型](https://dev.mysql.com/doc/refman/8.0/en/integer-types.html)。这些是容量候选，不表示已选定新类型或上限。

优点：能容纳原 M 附近曾经溢出的回补结果；不必新增业务表、库存流水或修改订单状态。若确有超过原 INT 上限的业务需要，可将容量和范围统一重新定义。

必须同时评估：

1. **需求与六表：** 改变商品字典、BR-09/API-29 的库存范围；物理上通常只需修改 cake_product.stock 和 ck_product_stock，六表数量、74 字段、其他字段及关系保持。stock 不是现有外键关联列，没有依据连带改其他五表、ID、明细 quantity、金额、索引或订单状态 CHECK。
2. **后端与 SQL：** CatalogRequests、商品创建、stock/delta/expectedStock 校验及计算；ProductRecord、ProductOrderRecord、StockRecord、ProductView、MerchantProductView、StockView 当前使用 int；商品创建、下单读取与扣减、调整及回补 Mapper 必须一致。API-03 的初始库存及返回商品库存的 API-02/15/17/18 等也受影响，不只是 API-29；API-16 是分类查询，不因本次 stock 类型变化扩大其契约。明细数量 1～99 不因库存扩容而放宽。
3. **前端与契约：** JavaScript 安全整数上限为 9007199254740991，完整 BIGINT 超过该范围。若仍传 JSON 数字，可能在解析时丢精度，导致 expectedStock 回传失真。须确认采用不超过安全整数的业务上限，还是为 stock/delta/expectedStock 批准十进制字符串等兼容方案；不能自行改契约。字符串库存还会影响 `stock===0` 售罄判断、表单、购物车及 Number 转换。[ECMAScript Number.MAX_SAFE_INTEGER](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-number.max_safe_integer)
4. **共享常量：** 后端 CatalogRequests 和前端 validation.js 的 MAX_STOCK 也被分类 sort 校验复用，不能直接统一扩大常量而改变无关分类规则。
5. **无符号算术：** MySQL 整数操作中存在无符号操作数时，会影响加减结果类型。若选 UNSIGNED，必须专门验证 `stock+负delta`、扣减及范围判断，不擅改 SQL_MODE 掩盖问题。[MySQL 8.0 算术规则](https://dev.mysql.com/doc/refman/8.0/en/arithmetic-functions.html)
6. **迁移：** 不能修改首次建表脚本后对已有库重跑 init。未来需要单独审批的原地迁移、备份与恢复预案、版本配套及测试；旧应用不能安全读取超旧 INT 的库存。MySQL 8.0 普通列类型变更使用 COPY 并重建表数据，不能假定瞬时完成或无写阻塞，需按实际版本/数据量评估窗口；这与删除并重建六表是不同操作，本轮两者均未执行。[MySQL 8.0 列类型变更支持](https://dev.mysql.com/doc/refman/8.0/en/innodb-online-ddl-operations.html#online-ddl-column-operations)
7. **回退：** 一旦出现超过旧 M 的真实库存，不能直接缩回 INT；需要批准的数据处置与备份恢复路径，不能截断数值回退。类型、CHECK、数据字典、元数据测试和应用必须协同发布。

**B 单独扩容没有消除根因。** 对任一新有限上限 M'，若仍允许手工将可售库存加到 M'，原订单 q 件回补仍可能产生 M'+q。还必须决定新上界处的失败语义或准入保障。只扩存储、保留旧人工上限的变体也会产生超过旧上限的合法回补库存，需要另行定义读取、expectedStock、后续调库及容量保障规则，不能当成零契约变化方案。

### 3.3 C：有原业务目标依据、但需要新增规则授权的候选

**C1：为仍可取消的订单预留回补容量。** 原业务目标来自“可售库存、下单扣减、合法取消全量回补”；以下不变量是为实现该目标提出的新设计，不是原文已有条款：

`R_i = 商品 i 在状态 0、7、1 的订单原明细数量总和`

`S_i + R_i ≤ M`

可从 cake_order、cake_order_item 与 cake_product 聚合，不要求增加表或字段。假设存量已满足且所有相关写路径均按一致的并发协议维护：下单使 S 减 q、R 加 q；合法取消使 S 加 q、R 减 q；支付与接单不改变该和；开始制作使 R 减少、释放的是容量预留而非增加可售库存。调库将受剩余容量 M−S−R 限制，从而避免仍可撤销的占库被人工增库挤占。

优点是保持 INT 并从准入侧预防这一类矛盾，不必通过取消时虚减库存恢复；已取消不进入统计，履约语义不变。

代价是**收窄现 BR-09/API-29 允许的增库范围**，必须先确认新规则、错误返回、聚合成本及存量 `S+R>M` 的处置。过期但尚未提交取消的状态 0 仍须计入 R，不能因到期或店铺停用就提前释放。所有创建、取消、调库和状态变化必须协调，单独增加一个普通 SUM 查询不能保证并发安全；尤其不能让调库“先锁商品再锁订单”与取消“先锁订单再锁商品”构成死锁环。此处只评估，不确定锁方案、不实施。

**不作为当前可直接实施的 C：** 截断到 M、丢弃超额、只回补部分商品、先取消后异步补库、修改历史明细或通过 API-08 假制作/假完成。这些分别破坏全量同事务回补、历史或真实履约；假完成还污染销售统计。将超额放进新增流水表、溢出字段/队列或新状态，也没有本项目现有需求授权，不能作为本轮默认方案。

## 4. 数据一致性及下游影响对照

| 必析维度 | A：安全拒绝与有依据重试 | B：扩大容量 | C1：回补容量预留 |
| --- | --- | --- | --- |
| 库存一致性 | 失败整单回滚可保证；人工调整本身须真实且明确 | 所有层类型/范围及原子事务同步才可保证；新上界仍需策略 | 初态、所有写路径及并发不变量成立时可预防容量冲突 |
| 订单状态一致性 | 失败保留原状态及事件；成功才4 | 仍须成功才4，不因扩容改状态机 | 仍须成功才4，不改变取消资格 |
| 库存是否丢失 | 回滚不丢回补；无依据减库会失真，必须禁止自动或虚假抵消 | 截断、窄类型读取、JSON精度或缩容回退均可能丢数 | 规则本身不丢库存；存量超限不能靠静默减库“修复” |
| 重复回补 | 保留同单锁、原状态条件及一次提交，不重补 | 不能因扩容删除现防重机制 | 不变量不能替代同单防重，仍需现机制 |
| API 影响 | 28/29路径和请求可保持；领域错误/诊断/UI修复须批准；08不作替代 | API03/29输入、商品响应及错误库存等跨层影响；08请求不必改 | 29成功准入收窄；可能需新错误，28/08等内部并发协议受影响 |
| 六表与约束 | 不变 | 仍六表74字段；至少stock类型及对应CHECK需批准变更，其余保护 | 可不改表/字段，利用原三表聚合；不代表无代码/性能影响 |
| 后续统计 | 失败仍0/7/1、不计销售；成功4亦不计销售；不能假完成 | 统计定义不变；商品字段/测试兼容须检查 | 统计定义不变，容量聚合不得改销售口径 |
| 履约与可恢复性 | 订单可能持续被阻塞；可继续合法履约，但必须对应真实业务 | 减少触及上界的机会，不能保证永不阻塞 | 可避免新合规数据的该类容量阻塞；其他失败仍可回滚 |

**共享路径风险：** OrderInventoryRestorer 不只服务商家 API-28，也服务顾客取消、超时扫描、支付发现超时/店铺不可用后的取消。当前扫描捕获单笔异常后留待下轮重试，容量一直未恢复就可能反复失败；状态 0 可能持续未取消，影响原 ORDER-06 的及时处理要求。A 对商家手工取消的确认，不能自动视为已解决这些自动路径，也不能默许改变原每 60 秒扫描及付款截止规则。后续若触及共享错误识别，必须先明确一致适用范围。

## 5. 推荐方案及推荐理由

建议负责人**优先审议 A 的严格限定版本**：保留 INT、现有全量回补事务和失败回滚；不截断、不丢弃、不新增表；只允许有真实业务依据的人工 API-29 调整，再按当前归属和状态重新请求取消。理由是现有需求直接支撑这部分安全行为，已有真实回滚证据，且未发现已确认的业务容量扩展要求，不宜仅为绕过边界进行跨层迁移。

选择 A 时仍需批准两个后续工作项：修复现商品页误拦截合法负 delta 的缺口，并决定容量失败是否保留通用 50001，或另行确认业务错误及可恢复提示。错误识别必须在同一事务内保留全回滚，不能把普通数据库故障全部误判为容量冲突。

**条件限制：** 若负责人要求“所有符合状态和归属的取消，不得被人工增库造成的容量不足阻止”，A 就不能满足该目标，应优先讨论 C1 的准入规则和存量治理；若还有真实高库存容量需求，再讨论 B 与容量保障的组合。B 的更大字段不是无条件取消的充分条件。本提案不替负责人选择这项业务承诺，Phase 8 暂不改为 PASS。

## 6. 需要项目负责人确认的具体问题

| 编号 | 需要明确的决定 | 建议供选择，均未生效 |
| --- | --- | --- |
| Q1 | 是否接受容量不足时取消/拒单不生效、保持原单并等待恢复，且可能无法最终完成取消？ | 若接受，确认A的限定规则；若要求容量不阻止合法取消，讨论C1或组合方案 |
| Q2 | 什么真实库存变更可作为 API-29 减库依据？真实库存不能减少时如何处理？ | 不允许自动或虚假减库；无真实调整依据时不能强行实施A恢复，需另决策 |
| Q3 | 容量失败的 HTTP/业务码、提示及诊断信息如何定义？是否批准前端合法减库修复及商品定位？ | 当前50001保持至确认；40906/40911不擅自改义，不在本轮指定新码或字段 |
| Q4 | 该规则是否仅限商家取消，还是需覆盖顾客取消、超时及支付触发取消？自动路径持续失败如何处理？ | 先确认共同安全底线和未付款清理的业务要求，再授权共享机制，不能以人工等待替代原超时承诺 |
| Q5 | 若选B：新类型、业务上限、stock/delta/expectedStock传输类型、兼容窗口及迁移回退如何确定？ | 单独批准容量和契约补充；原DOCX保留，以新增批准记录区分原文和补充 |
| Q6 | 若选C1：是否接受因潜在回补量而限制增库，以及存量超限、错误返回、并发协议的治理范围？ | 承认这是对BR-09/API-29的新增约束，再安排设计和测试，不视为原规则默认含义 |

本轮不需要负责人批准已写业务代码，因为本轮没有实施；上述确认是后续实施的前提。未确认前继续保留现有安全回滚，不关闭 REQ-Q05，不改变 Phase 8 验收状态。

## 7. 后续实施文件清单（仅计划，未修改）

具体文件以最终批准的方案为准，下表不是本轮修改授权。原始 DOCX 保持保护；需求变化通过获批补充记录与追踪表达，保留历史证据。

| 方案/事项 | 未来可能涉及的现有文件或目录 | 修改目的 |
| --- | --- | --- |
| A：领域容量失败及订单提示，若获批 | `backend/src/main/java/com/cake/platform/service/order/OrderInventoryRestorer.java`、`MerchantOrderService.java`、`mapper/OrderMapper.java`、`exception/OrderErrorCode.java`；必要时顾客共享路径、`frontend/src/views/merchant/OrdersView.vue` | 在保持原子性和所有权的前提下识别获批业务失败；不放宽状态机，不笼统吞掉SQL异常 |
| A：恢复所需的合法减库UI修复 | `frontend/src/catalog/validation.js`、`validation.test.js`、`frontend/src/views/merchant/ProductsView.vue`、`frontend/src/merchant/merchantCatalog.test.js`；必要时 `api/catalog.test.js` | 分开非负库存和有符号delta校验，补合法减库到0及负结果拒绝；不扩大原范围 |
| A：恢复与竞争测试 | `backend/src/test/java/com/cake/platform/order/MerchantOrderHttpMySqlTests.java`、`catalog/CatalogRequestsTests.java`、`catalog/CatalogHttpMySqlTests.java`、`frontend/src/merchant/merchantOrders.test.js` | 用真实API29调整后重试API28，覆盖多商品、两事务和重试边界 |
| B：结构与元数据，若获批 | `database/schema/01_create_tables.sql`、`database/constraints/03_data_constraints.sql`；另行设计并审批的已有库迁移文件；`database/tools/DatabaseTool.java`；数据库字典/约束文档；`backend/src/test/resources/database/expected-columns.tsv` 或显式获批覆盖基准、`database/MySqlDatabaseTests.java` | 首次安装与已有库迁移分开；类型/CHECK/字典/工具一致，不重跑六表初始化；测试不能把原文INT偷偷改写为原始新类型 |
| B：Java及SQL适配 | `dto/CatalogRequests.java`、`entity/ProductRecord.java`、`ProductOrderRecord.java`、`StockRecord.java`、`vo/ProductView.java`、`MerchantProductView.java`、`StockView.java`、`mapper/CatalogMapper.java`、`mapper/OrderMapper.java`、`service/catalog/MerchantCatalogService.java`、`service/order/OrderService.java`，均在后端原包目录 | 读写及计算类型、上下界、JDBC、初始库存和库存不足响应统一；不牵连分类sort和订单数量规则 |
| B：前端与测试适配 | `frontend/src/catalog/validation.js`、`views/merchant/ProductsView.vue`、`views/shop/ShopProductsView.vue`、`ProductDetailView.vue`、`stores/cart.js`、`api/catalog.js` 及相应测试；后端Catalog/Order测试夹具 | 上限、精确传输、零库存判断、Number转换及所有读库断言兼容；API变更按批准结果实施 |
| C1：容量准入与并发协议，若获批 | 库存、订单相关 Mapper/Service（包含创建/取消/制作/调库）、对应真实库并发测试及前端错误提示 | 维护获批不变量、处理存量不合规；不能只加普通SUM而不处理并发/锁序 |
| 任一方案获批后的交付 | README、PROJECT_STATUS、TODO、`docs/order/ORDER_MANAGEMENT.md`、需求基线补充/追踪矩阵及对应实施报告 | 记录负责人决定、实际修改、验证及阶段结论；当前8.1不更新这些文件 |

## 8. 测试计划与本轮验证边界

### 8.1 A 后续实施的必测项

| 场景 | 期望验证内容 |
| --- | --- |
| 恰好回补到上限 | `S=M−q` 成功到M，状态/原因/取消时间同事务生效，保留payTime/acceptTime |
| 超过上限1件及库存已为M | `S=M−q+1`、`S=M` 失败；全部商品、订单、更新时间/原因/事件保持；错误按最终批准契约 |
| 状态0/7/1、多商品 | 分别覆盖商家取消与拒单；第二或最后商品失败时前面商品也回滚；不能只验证一件 |
| 真实恢复闭环 | 通过API29合法负delta而非直接SQL制造恢复，再API28；无并发且仍合法时成功；已提交人工调整不因后一次取消失败自动撤销 |
| UI合法减库 | -1、减至0合法，delta=0、小数、越界、减成负数拒绝；expectedStock仍非负；页面请求确实携带负数 |
| 重复及超时重试 | 首次提交成功但响应丢失后重试不二次回补；首次回滚后再次成功只回补一次 |
| 与API29并发 | 增库、减库和取消竞争；原库存失配40911不覆盖新值；调整后又增库仍可安全失败，不作一次必成断言 |
| 与订单动作并发 | 双取消、接单/制作与取消、顾客/商家/超时取消竞争；保持同一原状态只一方生效以及已取消优先语义 |
| 认证、归属、停店 | 他店/ADMIN/CUSTOMER写商家接口拒绝；停店已付可处理；账号禁用仍拒绝，不能通过恢复流程越权 |
| API08及统计回归 | 容量失败不假推进、不写完成时间；只有真实完成3计销售；取消4及未完成均不计；统计模块尚未实施时先列后续验收而不虚称通过 |
| 自动取消共享路径 | 在批准范围内覆盖顾客取消、超时、支付发现过期/停店；持续容量不足不出现部分状态或重复回补；及时处理承诺需单列验收 |
| 错误区分 | 真容量冲突与连接失败、死锁、其他约束/系统故障区分；安全响应不泄漏SQL/凭据；未知故障不能报成成功或正常容量不足 |

### 8.2 B 的附加测试和迁移演练

旧M、M+1、新上限及新上限+回补；精确读写和JSON往返；正负delta及expectedStock并发；Java中间算术溢出；UNSIGNED负调整的真实MySQL行为；新类型仍会触及上界的安全失败。覆盖商品创建和全部库存响应，不只订单取消。检查售罄、购物车、字符串零值（若采用）、分类sort仍按原规则；原回滚测试不得简单删除，需保留失败回滚证据并增加新边界。

迁移只在另行授权的隔离副本中演练：保留全部业务数据/历史快照、六表74字段及无关约束，旧数据精确不变，应用版本与新库存类型兼容，复制/锁等待/磁盘与耗时有实测；明确含超旧上限数据时的回退限制。未实测前不承诺在线无阻塞或一键回滚。

### 8.3 C1 的附加测试

初始 `S+R=M` 时拒绝额外增库；`S+R<M` 的边界准入；创建/支付/接单/开始制作/取消各路径的不变量；多单同商品并发增库和回补；取消与制作竞争；过期但未提交取消、停店及账号状态不提前释放R；存量 `S+R>M` 依批准治理而非静默减库；聚合使用足够宽的计算类型，避免R先溢出。还需实际锁序/死锁/幻读及查询成本验证。

### 8.4 执行与保护说明

上述全部为**后续计划，未执行**。未来获实施授权后使用工程 Maven Wrapper 与 npm.cmd，执行后端 test/package、前端 test/build，并以 Chrome、Edge 验证批准的恢复流程；真实数据库仅使用明确隔离的 `_test` 库或获授权迁移副本，不对开发/正式数据做破坏性测试。

本轮实际执行的仅为：Git状态/分支只读检查；需求DOCX、字典、DDL/约束、API/事务、Phase8测试和报告的源文读取；MySQL与ECMAScript官方技术资料核对；报告结构/链接及文件保护检查。未运行Maven/npm测试、构建、浏览器、初始化、种子或数据库命令。既有Surefire与Phase8通过记录属于历史证据，不记作8.1新通过结果。

开始时记录225个既有手写/资源文件的SHA256（排除.git、target、node_modules、dist）。交付核对结果为225个既有文件全部不变，仅新增本提案；既有Phase8修改不覆盖、不删除。本报告8个必需章节齐全、20处本地链接均存在，无行末空白或UTF-8替换字符。原需求DOCX SHA256为 `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7`。

**完成后停止在 Phase 8.1 提案待确认状态；未采纳任何新业务规则，未进入 Phase 9，未 commit 或 push。**
