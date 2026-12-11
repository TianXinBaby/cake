# Phase 13 综合验收执行报告（acceptance）

- 运行标识：`P1320261211210106`
- 开始/结束：2026-12-11T13:01:06.968Z / 2026-12-11T13:02:41.802Z
- 真实后端：http://127.0.0.1:8080（dev profile 真实 JAR）
- Vite 前端：http://127.0.0.1:5173
- 隔离数据库：127.0.0.1:3319/cake_order_system_phase13_test（严禁连接 3306 开发库）
- 执行方式：`node frontend/src/shop/phase13-acceptance.mjs`（真实 HTTP，无 Mock）

## 1. 总览

| 指标 | 数值 |
| --- | --- |
| TC 总数（已执行） | 46 |
| TC PASS | 43 |
| TC FAIL | 0 |
| TC BLOCKED | 3 |
| 步骤 PASS | 125 |
| 步骤 FAIL | 0 |
| 步骤 SKIPPED | 0 |
| 步骤 BLOCKED | 3 |
| API 覆盖（45） | 45/45 |
| 真实 HTTP 请求数 | 593 |
| SQL 操作数（读+写） | 365 |

**本脚本可执行范围内的结论**：

- TC PASS 43 项、FAIL 0 项、BLOCKED 3 项；步骤 PASS 125、FAIL 0。
- FAIL=0：真实 HTTP 断言无产品缺陷失败（ACCEPTED-POLICY-01 按负责人决定断言，不计缺陷）。
- BLOCKED 3 项均非“未执行却写通过”：TC-34 的 1 万订单性能由 task-5 执行（已完成汇报，待负责人合并）；TC-36 页面完整性由 task-4 浏览器验收执行；TC-37 Knife4j 因后端缺少依赖无法在线调试。
- 并发说明：运行期间浏览器验收成员在同一隔离库写入临时数据（用户 1393/1394 段、商家「浏览器验收二号店」等），六表总行数相对运行开始快照可能有 +N 差异；本脚本按记录 ID 精确清理，残留检查为 0，未删除他人数据。

## 2. TC 结果明细

| TC | 场景 | 状态 | 步骤(P/F/S/B) | 耗时(ms) | 失败/阻断要点 |
| --- | --- | --- | --- | --- | --- |
| TC-01 | 顾客注册与注册契约 | **PASS** | 2/0/0/0 | 276 |  |
| TC-02 | 公开注册提权拒绝 | **PASS** | 1/0/0/0 | 211 |  |
| TC-03 | 登录失败锁定与期满重试 | **PASS** | 3/0/0/0 | 541 |  |
| TC-04 | 禁用账号与 JWT 失效/篡改 | **PASS** | 3/0/0/0 | 276 |  |
| TC-05 | 退出登录使全部旧令牌失效 | **PASS** | 1/0/0/0 | 1410 |  |
| TC-06 | 本人资料与密码修改 | **PASS** | 4/0/0/0 | 578 |  |
| TC-07 | 公开浏览商品、分类、商家 | **PASS** | 4/0/0/0 | 128 |  |
| TC-08 | 商品创建/编辑与同店规格 | **PASS** | 3/0/0/0 | 195 |  |
| TC-09 | 分类与商品删除保护 | **PASS** | 4/0/0/0 | 253 |  |
| TC-10 | 分类维护、唯一性与启停约束 | **PASS** | 5/0/0/0 | 140 |  |
| TC-11 | 库存增减与 expectedStock 并发 | **PASS** | 5/0/0/0 | 281 |  |
| TC-12 | 下单计价与客户端篡改拒绝 | **PASS** | 3/0/0/0 | 310 |  |
| TC-13 | 下单校验、合并与非法手机号口径 | **PASS** | 4/0/0/0 | 470 |  |
| TC-14 | 整单回滚与商品不可用 | **PASS** | 3/0/0/0 | 316 |  |
| TC-15 | 并发抢最后一件库存 | **PASS** | 1/0/0/0 | 124 |  |
| TC-16 | 重复请求幂等与内容冲突 | **PASS** | 3/0/0/0 | 279 |  |
| TC-17 | 下单事务故障注入回滚与重试 | **PASS** | 2/0/0/0 | 349 |  |
| TC-18 | 三角色订单查询与归属隔离 | **PASS** | 4/0/0/0 | 284 |  |
| TC-19 | 模拟支付成功与重复支付 | **PASS** | 2/0/0/0 | 224 |  |
| TC-20 | 模拟支付失败与越权支付 | **PASS** | 3/0/0/0 | 192 |  |
| TC-21 | 付款超时：手工与后台扫描 | **PASS** | 2/0/0/0 | 15182 |  |
| TC-22 | 截止点支付与超时取消并发 | **PASS** | 1/0/0/0 | 57816 |  |
| TC-23 | 取消订单规则与回补 | **PASS** | 3/0/0/0 | 465 |  |
| TC-24 | 并发取消与回补故障回滚 | **PASS** | 2/0/0/0 | 482 |  |
| TC-25 | 配送订单完整履约链 | **PASS** | 2/0/0/0 | 233 |  |
| TC-26 | 自提订单完整履约链 | **PASS** | 1/0/0/0 | 102 |  |
| TC-27 | 非法状态推进与终态保护 | **PASS** | 2/0/0/0 | 440 |  |
| TC-28 | 接单与取消并发竞争 | **PASS** | 1/0/0/0 | 129 |  |
| TC-29 | 历史订单快照不可变 | **PASS** | 1/0/0/0 | 202 |  |
| TC-30 | 销售统计完成时间口径与边界 | **PASS** | 5/0/0/0 | 794 |  |
| TC-31 | 统计无数据补零与缺失日期 | **PASS** | 3/0/0/0 | 311 |  |
| TC-32 | 热销排行排序/快照/下架历史 | **PASS** | 4/0/0/0 | 435 |  |
| TC-33 | 参数校验与统一异常契约 | **PASS** | 4/0/0/0 | 651 |  |
| TC-34 | 订单量/分页/隔离与响应计时 | **BLOCKED** | 1/0/0/1 | 202 | BLOCKED:1 万订单规模下平台/商家/用户分页性能（TC-34 性能部分） |
| TC-35 | 权限矩阵与搜索注入安全 | **PASS** | 3/0/0/0 | 343 |  |
| TC-36 | 两浏览器两分辨率页面完整性（转浏览器任务） | **BLOCKED** | 1/0/0/1 | 45 | BLOCKED:TC-36 两浏览器×两分辨率页面完整性/交互反馈 |
| TC-37 | 数据库初始化与 45 接口一致性 | **BLOCKED** | 2/0/0/1 | 1747 | BLOCKED:Knife4j/OpenAPI 在线调试 45 项接口 |
| TC-38 | 金额精度与 DECIMAL 上限 | **PASS** | 4/0/0/0 | 407 |  |
| TC-39 | 平台商家管理与回滚 | **PASS** | 2/0/0/0 | 1007 |  |
| TC-40 | 平台用户管理与令牌失效 | **PASS** | 4/0/0/0 | 453 |  |
| TC-41 | 商家浏览隔离与店铺停用 | **PASS** | 3/0/0/0 | 313 |  |
| TC-42 | 商家资源隔离与归属防护 | **PASS** | 2/0/0/0 | 482 |  |
| TC-43 | 跨店混单与同请求号换店 | **PASS** | 2/0/0/0 | 615 |  |
| TC-44 | 接单/拒单幂等与制作取消竞争 | **PASS** | 3/0/0/0 | 557 |  |
| TC-45 | 停用店铺下单/支付/历史履约 | **PASS** | 3/0/0/0 | 703 |  |
| TC-46 | 平台只读订单与统计（含停用店） | **PASS** | 4/0/0/0 | 323 |  |

## 3. 45 个 API 覆盖

| API | 方法 | 路径 | 调用次数 | 2xx 次数 | 状态码 | 业务码 | 结论 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| API-01 | POST | /api/auth/login | 30 | 20 | 200,401,403,423 | 200,40101,40301,42301 | PASS |
| API-02 | GET | /api/products | 9 | 5 | 200,400,404 | 200,40001,40404 | PASS |
| API-03 | POST | /api/merchant/products | 44 | 35 | 201,400,403,404 | 200,40001,40302,40403 | PASS |
| API-04 | PUT | /api/merchant/products/{id} | 10 | 4 | 200,403,404 | 200,40302,40401,40403 | PASS |
| API-05 | DELETE | /api/merchant/products/{id} | 5 | 2 | 200,404,409 | 200,40401,40910 | PASS |
| API-06 | POST | /api/orders | 82 | 50 | 200,201,400,403,404,409,500 | 200,40001,40302,40401,40902,40903,40907,40915,50001 | PASS |
| API-07 | GET | /api/merchant/orders | 20 | 11 | 200,400,401,403 | 200,40001,40102,40302 | PASS |
| API-08 | PATCH | /api/merchant/orders/{id}/status | 54 | 40 | 200,400,403,404,409 | 200,40001,40302,40402,40906 | PASS |
| API-09 | GET | /api/merchant/stats/sales | 15 | 8 | 200,400,403 | 200,40001,40302 | PASS |
| API-10 | POST | /api/auth/register | 17 | 9 | 201,400,403,409 | 200,40001,40302,40901 | PASS |
| API-11 | POST | /api/auth/logout | 1 | 1 | 200 | 200 | PASS |
| API-12 | GET | /api/users/me | 15 | 3 | 200,401,403 | 200,40102,40301 | PASS |
| API-13 | PATCH | /api/users/me | 6 | 2 | 200,400,403 | 200,40001,40302 | PASS |
| API-14 | PATCH | /api/users/me/password | 3 | 1 | 200,400,401 | 200,40001,40101 | PASS |
| API-15 | GET | /api/products/{id} | 7 | 2 | 200,400,404 | 200,40001,40401,40404 | PASS |
| API-16 | GET | /api/categories | 4 | 2 | 200,400,404 | 200,40001,40404 | PASS |
| API-17 | GET | /api/merchant/products | 4 | 1 | 200,403 | 200,40302 | PASS |
| API-18 | GET | /api/merchant/products/{id} | 2 | 1 | 200,404 | 200,40401 | PASS |
| API-19 | GET | /api/merchant/categories | 5 | 3 | 200,400,403 | 200,40001,40302 | PASS |
| API-20 | POST | /api/merchant/categories | 8 | 7 | 201,409 | 200,40901 | PASS |
| API-21 | PUT | /api/merchant/categories/{id} | 3 | 1 | 200,404,409 | 200,40403,40901 | PASS |
| API-22 | DELETE | /api/merchant/categories/{id} | 4 | 1 | 200,404,409 | 200,40403,40909 | PASS |
| API-23 | GET | /api/orders | 6 | 4 | 200,403 | 200,40302 | PASS |
| API-24 | GET | /api/orders/{id} | 9 | 7 | 200,404 | 200,40402 | PASS |
| API-25 | POST | /api/orders/{id}/payment | 36 | 24 | 200,400,401,404,409 | 200,40001,40102,40402,40904,40906,40908,40914,40915 | PASS |
| API-26 | POST | /api/orders/{id}/cancel | 11 | 5 | 200,400,404,409 | 200,40001,40402,40905,40906 | PASS |
| API-27 | GET | /api/merchant/orders/{id} | 4 | 1 | 200,400,404 | 200,40001,40402 | PASS |
| API-28 | POST | /api/merchant/orders/{id}/cancel | 14 | 4 | 200,403,404,409,500 | 200,40302,40402,40905,40906,50001 | PASS |
| API-29 | PATCH | /api/merchant/products/{id}/stock | 12 | 2 | 200,400,403,404,409 | 200,40001,40302,40401,40911 | PASS |
| API-30 | PATCH | /api/merchant/products/{id}/status | 34 | 32 | 200,404,409 | 200,40401,40913 | PASS |
| API-31 | PATCH | /api/merchant/categories/{id}/status | 5 | 2 | 200,403,404,409 | 200,40302,40403,40909 | PASS |
| API-32 | GET | /api/merchant/stats/hot-products | 4 | 4 | 200 | 200 | PASS |
| API-33 | GET | /api/merchants | 11 | 10 | 200,400 | 200,40001 | PASS |
| API-34 | GET | /api/merchants/{id} | 10 | 6 | 200,400,404 | 200,40001,40404 | PASS |
| API-35 | GET | /api/admin/merchants | 6 | 2 | 200,400,403 | 200,40001,40302 | PASS |
| API-36 | POST | /api/admin/merchants | 9 | 3 | 201,400,403,409,500 | 200,40001,40302,40901,50001 | PASS |
| API-37 | PUT | /api/admin/merchants/{id} | 6 | 4 | 200,403,404 | 200,40302,40404 | PASS |
| API-38 | PATCH | /api/admin/merchants/{id}/status | 6 | 5 | 200,403 | 200,40302 | PASS |
| API-39 | GET | /api/admin/users | 11 | 4 | 200,400,401,403 | 200,40001,40102,40302 | PASS |
| API-40 | PATCH | /api/admin/users/{id}/status | 8 | 4 | 200,403,404 | 200,40302,40405 | PASS |
| API-41 | POST | /api/merchant/orders/{id}/accept | 21 | 16 | 200,403,404,409 | 200,40302,40402,40906 | PASS |
| API-42 | GET | /api/admin/orders | 9 | 8 | 200,403 | 200,40302 | PASS |
| API-43 | GET | /api/admin/orders/{id} | 4 | 3 | 200,404 | 200,40402 | PASS |
| API-44 | GET | /api/admin/stats/sales | 5 | 4 | 200,403 | 200,40302 | PASS |
| API-45 | GET | /api/admin/stats/hot-products | 3 | 3 | 200 | 200 | PASS |

## 4. FAIL 明细与最小复现

无 FAIL。

## 5. BLOCKED 明细

- TC-34 订单量/分页/隔离与响应计时
  - 1 万订单规模下平台/商家/用户分页性能（TC-34 性能部分）：本脚本在功能验收库只验证分页/筛选/隔离正确性并记录小数据量计时；1 万订单与逐项性能计时由 task-5 在独立 perf 库执行并已完成汇报（130/130 轮 ≤2000ms、最大 147.5ms，随后清理）。本脚本未复跑该规模，不把 task-5 结论写成本脚本 PASS，由负责人合并性能证据后判定。
- TC-36 两浏览器两分辨率页面完整性（转浏览器任务）
  - TC-36 两浏览器×两分辨率页面完整性/交互反馈：由 task-4（final-browser-acceptance.mjs）用真实 Chrome/Edge 执行；本脚本只提供 API 侧 401/403/404/500 响应与错误码证据（已由 TC-33/TC-35 覆盖），不把未执行的页面测试写 PASS。
- TC-37 数据库初始化与 45 接口一致性
  - Knife4j/OpenAPI 在线调试 45 项接口：后端 pom.xml 未包含 springdoc/knife4j 依赖，/doc.html、/v3/api-docs 不可用（HTTP 401/不可用），无法完成“Knife4j 在线调试授权接口”验收；历史报告已记录 Knife4j 手工验收未执行。需负责人决策是否补装，本脚本不修改产品依赖。

## 6. 产品/需求缺陷清单（defects.json）

本次执行未发现产品断言失败。

**负责人已确认口径（ACCEPTED-POLICY，不记缺陷）**

- ACCEPTED-POLICY-01（2026-12-11）：**不需要大陆手机号校验**。后端保持原实现（OrderRequests 仅校验 phone 文本长度），非法手机号由数据库 `ck_order_phone` CHECK 拒绝并返回 HTTP 500/50001；该口径由负责人确认并接受，TC-13/TC-33 按“DB CHECK 拒绝 + 整单回滚”断言，不要求修复。

## 7. 夹具清理与六表对比

- 清理执行：是
- 本轮创建：用户 12、商家 3、分类 6、商品 35、订单 41、requestId 75

| 表 | 本轮开始 | 本轮结束 | 差异 | 本轮基线 |
| --- | --- | --- | --- | --- |
| users | 10 | 10 | 0 | 2 |
| merchants | 2 | 2 | 0 | 1 |
| categories | 5 | 5 | 0 | 4 |
| products | 9 | 9 | 0 | 8 |
| orders | 9 | 10 | 1 | 0 |
| items | 9 | 10 | 1 | 0 |

- 清理后残留检查：{"ourUsers":0,"ourMerchants":0,"ourProducts":0,"ourOrders":0}
- 清理记录：[{"target":"cake_order_item+cake_order","attemptedOrders":48,"itemsLeft":0,"ordersLeft":0},{"target":"cake_product","attempted":33,"remaining":0},{"target":"cake_category","attempted":6,"remaining":0},{"target":"cake_merchant","attempted":3,"remaining":0},{"target":"sys_user","attempted":12,"remaining":0}]
- 备注：六表总行数与运行开始快照存在差异 {"users":0,"merchants":0,"categories":0,"products":0,"orders":1,"items":1}：来自其他成员并发写入（本脚本残留检查应为 0），未删除他人数据。
- 备注：其他成员/并发夹具用户（只读记录，未删除）：13930000998/CUSTOMER, 13930001211/CUSTOMER, 13930000002/CUSTOMER, 13931000001/MERCHANT, 13930000001/CUSTOMER, 13930000003/CUSTOMER, 13930000004/CUSTOMER
- 备注：数据库中保留的其他商家（含种子，未删除）：1/奶油星球, 10/浏览器验收二号店

## 8. 证据文件

| 文件 | 内容 |
| --- | --- |
| tc-matrix.json | TC-01～46 逐项前置/步骤/预期/实际/状态/证据 |
| api-coverage.json | 45 个 API 调用与权限/错误码覆盖 |
| http-log.jsonl | 全部真实 HTTP 请求与响应摘要（Authorization/密码已脱敏） |
| sql-ops.jsonl | 隔离库全部 SQL 读/写操作（时间边界构造、库存/快照断言） |
| fixtures.json | 本轮唯一标识、全部创建 ID/requestId 映射 |
| cleanup-report.json | 夹具清理与六表行数对比 |
| defects.json | 断言失败/需求缺口清单与最小复现 |
| raw-run.log | 脚本原始输出（计时与断言日志） |

## 9. 未在本次执行的范围（不写 PASS）

- TC-36（两浏览器两分辨率页面完整性）由浏览器验收任务（task-4）执行，本脚本仅提供 API 响应证据。
- TC-34 的 1 万订单规模与性能计时由性能任务（task-5）执行；本脚本只验证分页/筛选/隔离正确性并记录小数据量计时。
- TC-37 的 Knife4j/OpenAPI 在线调试在实现中缺少依赖（历史已记录），本脚本仅验证六表 DDL 重建与 45 路由一致性。
- 登录锁定 10 分钟期满、30 分钟付款截止均通过隔离库 SQL 构造等价时间边界验证，未真实等待 10/30 分钟。
- ACCEPTED-POLICY-01：负责人 2026-12-11 决定不做大陆手机号校验；TC-13/TC-33 按 DB CHECK 拒绝（500/50001）口径断言，不记缺陷、不建议修复。
