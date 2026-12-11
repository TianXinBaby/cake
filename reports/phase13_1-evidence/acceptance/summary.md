# Phase 13.1 最终 JAR — TC-01～46 真实 HTTP 综合验收重跑摘要（acceptance）

- 任务：task-3（acceptance-runner）
- 运行标识：`P1320261211223946`
- 执行时间：2026-12-11 22:39:46 ～ 22:42:04（Asia/Shanghai），脚本总耗时 **138,553 ms（138.6s）**
- 执行命令（工作目录 `D:\study\cake`，未使用 `--only` / `--skip-slow` / `--no-cleanup`）：

```powershell
node frontend/src/shop/phase13-acceptance.mjs `
  --out=reports/phase13_1-evidence/acceptance `
  --db-name=cake_order_system_phase13_1_test
```

- 执行结果：脚本退出码 **0**；控制台原始日志已 Tee 到 `run-console.log`（`raw-run.log` 为脚本自写运行日志，两者仅差最后 8 行“执行结果总览”）。

## 1. 环境（正式执行前后实查）

| 项目 | 值 |
| --- | --- |
| 后端真实 JAR | `http://127.0.0.1:8080`（dev profile），PID **24668**，启动于 2026-12-11 22:38:52 |
| 最终 JAR | `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,067 B，构建时间 2026-12-11 22:38:43 |
| 最终 JAR SHA-256 | `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A` |
| 前后一致性 | 执行结束后 PID 仍为 24668、JAR SHA-256 未变（未重启/未替换），8080/5173/3319 均保持监听 |
| Vite 前端 | `http://127.0.0.1:5173`（可访问，TC-37 内实测） |
| 隔离 MySQL | `127.0.0.1:3319`，功能库 `cake_order_system_phase13_1_test`（MySQL 8.0.19，`+08:00`，`utf8mb4_0900_as_cs`） |
| Node.js | v24.20.0 |
| 开发库 3306 | 全程未连接、未读取、未修改 |
| 脚本 | `frontend/src/shop/phase13-acceptance.mjs`，SHA-256 `DFE9A0B8FF747ED44BC08142B69F7CB76471199D22F643FB34DECC99506F1E6A`，**执行前后哈希一致（未修改）** |

> 首次预检（22:36:58）时 8080 上是上一版 JAR；Lead 于 22:39 确认“final JAR ready”（SHA-256 `99B0211C…349A`、PID 24668）后，本摘要全部结果均针对该最终 JAR。预检记录见 `preflight.md` / `preflight-console.log`，执行前二次核对见 `pre-run-baseline.txt`。

## 2. 结果总览

| 指标 | 数值 |
| --- | --- |
| TC 总数（已执行） | **46** |
| TC PASS | **43** |
| TC FAIL | **0** |
| TC BLOCKED | **3**（TC-34 性能部分 / TC-36 页面部分 / TC-37 Knife4j 部分，均为脚本设计上转交专项任务） |
| 步骤 PASS | **125** |
| 步骤 FAIL | **0** |
| 步骤 SKIPPED | **0** |
| 步骤 BLOCKED | **3** |
| 45 个 API 覆盖 | **45/45 PASS** |
| 真实 HTTP 请求数 | **593** |
| SQL 操作数（读 407 / 写 36） | **443** |
| 产品缺陷（defects.json） | **0**（`defects: []`，无断言失败/500 类缺陷） |

**结论（本脚本可执行范围内）**：FAIL=0，125 个已执行步骤全部 PASS，45/45 API 覆盖；3 项 BLOCKED 均非“未执行却写通过”，需由负责人合并 task-5 性能、task-4 浏览器、task-2 Knife4j 专项真实证据后判定。

## 3. TC-01～46 逐项状态

| TC | 场景 | 状态 | 步骤(P/F/S/B) | 耗时(ms) | 失败/阻断要点 |
| --- | --- | --- | --- | --- | --- |
| TC-01 | 顾客注册与注册契约 | PASS | 2/0/0/0 | 362 |  |
| TC-02 | 公开注册提权拒绝 | PASS | 1/0/0/0 | 217 |  |
| TC-03 | 登录失败锁定与期满重试 | PASS | 3/0/0/0 | 564 |  |
| TC-04 | 禁用账号与 JWT 失效/篡改 | PASS | 3/0/0/0 | 285 |  |
| TC-05 | 退出登录使全部旧令牌失效 | PASS | 1/0/0/0 | 1465 |  |
| TC-06 | 本人资料与密码修改 | PASS | 4/0/0/0 | 626 |  |
| TC-07 | 公开浏览商品、分类、商家 | PASS | 4/0/0/0 | 205 |  |
| TC-08 | 商品创建/编辑与同店规格 | PASS | 3/0/0/0 | 267 |  |
| TC-09 | 分类与商品删除保护 | PASS | 4/0/0/0 | 298 |  |
| TC-10 | 分类维护、唯一性与启停约束 | PASS | 5/0/0/0 | 202 |  |
| TC-11 | 库存增减与 expectedStock 并发 | PASS | 5/0/0/0 | 326 |  |
| TC-12 | 下单计价与客户端篡改拒绝 | PASS | 3/0/0/0 | 330 |  |
| TC-13 | 下单校验、合并与非法手机号口径 | PASS | 4/0/0/0 | 547 |  |
| TC-14 | 整单回滚与商品不可用 | PASS | 3/0/0/0 | 342 |  |
| TC-15 | 并发抢最后一件库存 | PASS | 1/0/0/0 | 146 |  |
| TC-16 | 重复请求幂等与内容冲突 | PASS | 3/0/0/0 | 315 |  |
| TC-17 | 下单事务故障注入回滚与重试 | PASS | 2/0/0/0 | 385 |  |
| TC-18 | 三角色订单查询与归属隔离 | PASS | 4/0/0/0 | 323 |  |
| TC-19 | 模拟支付成功与重复支付 | PASS | 2/0/0/0 | 262 |  |
| TC-20 | 模拟支付失败与越权支付 | PASS | 3/0/0/0 | 232 |  |
| TC-21 | 付款超时：手工与后台扫描 | PASS | 2/0/0/0 | 56886 | 等待后台超时扫描轮次，见 §9 |
| TC-22 | 截止点支付与超时取消并发 | PASS | 1/0/0/0 | 57797 |  |
| TC-23 | 取消订单规则与回补 | PASS | 3/0/0/0 | 492 |  |
| TC-24 | 并发取消与回补故障回滚 | PASS | 2/0/0/0 | 531 |  |
| TC-25 | 配送订单完整履约链 | PASS | 2/0/0/0 | 265 |  |
| TC-26 | 自提订单完整履约链 | PASS | 1/0/0/0 | 133 |  |
| TC-27 | 非法状态推进与终态保护 | PASS | 2/0/0/0 | 411 |  |
| TC-28 | 接单与取消并发竞争 | PASS | 1/0/0/0 | 142 |  |
| TC-29 | 历史订单快照不可变 | PASS | 1/0/0/0 | 206 |  |
| TC-30 | 销售统计完成时间口径与边界 | PASS | 5/0/0/0 | 826 |  |
| TC-31 | 统计无数据补零与缺失日期 | PASS | 3/0/0/0 | 326 |  |
| TC-32 | 热销排行排序/快照/下架历史 | PASS | 4/0/0/0 | 490 |  |
| TC-33 | 参数校验与统一异常契约 | PASS | 4/0/0/0 | 650 |  |
| TC-34 | 订单量/分页/隔离与响应计时 | **BLOCKED** | 1/0/0/1 | 236 | 1 万订单规模与逐项性能计时转 task-5（perf 库）；本脚本分页/筛选/隔离/小数据计时步骤 PASS |
| TC-35 | 权限矩阵与搜索注入安全 | PASS | 3/0/0/0 | 401 |  |
| TC-36 | 两浏览器两分辨率页面完整性 | **BLOCKED** | 1/0/0/1 | 48 | 页面矩阵转 task-4；本脚本 API 侧 401/403/404 契约步骤 PASS |
| TC-37 | 数据库初始化与 45 接口一致性 | **BLOCKED** | 2/0/0/1 | 1810 | Knife4j 在线调试子项被脚本硬编码 BLOCKED（阻断理由已过时，见 §8）；DDL 重建/45 路由/双端可访问 2 步 PASS |
| TC-38 | 金额精度与 DECIMAL 上限 | PASS | 4/0/0/0 | 439 |  |
| TC-39 | 平台商家管理与回滚 | PASS | 2/0/0/0 | 976 |  |
| TC-40 | 平台用户管理与令牌失效 | PASS | 4/0/0/0 | 423 |  |
| TC-41 | 商家浏览隔离与店铺停用 | PASS | 3/0/0/0 | 280 |  |
| TC-42 | 商家资源隔离与归属防护 | PASS | 2/0/0/0 | 498 |  |
| TC-43 | 跨店混单与同请求号换店 | PASS | 2/0/0/0 | 584 |  |
| TC-44 | 接单/拒单幂等与制作取消竞争 | PASS | 3/0/0/0 | 601 |  |
| TC-45 | 停用店铺下单/支付/历史履约 | PASS | 3/0/0/0 | 645 |  |
| TC-46 | 平台只读订单与统计（含停用店） | PASS | 4/0/0/0 | 375 |  |

## 4. 45 个 API 覆盖（api-coverage.json）

- **45/45 API 均 PASS**（每个 API 均至少有真实调用与 2xx 成功调用）；调用总数 592 次（映射到 45 个 API）+ 1 次未映射 = HTTP 总数 **593**。
- 未映射 1 次为 TC-46 故意探测“平台订单路由不存在写接口”：`POST /api/admin/orders/2/accept → HTTP 404`（验证平台订单路由无写操作），不是 API 漏测。
- 权限/错误码断言通过的典型族：`40001` 参数/字段校验、`40102` 未认证、`40302` 越权/角色不足、`404xx` 不存在/越权资源、`409xx` 状态冲突/幂等/唯一、`42301` 登录锁定、`50001`（ACCEPTED-POLICY-01 口径）。

## 5. 疑似缺陷（defects.json）

- `defects: []` —— **本轮未发现产品断言失败**；`fatalError: null`。
- knownGaps（非本轮产品缺陷，均为脚本标注的范围缺口/负责人决策）：
  1. `GAP-TC-37-KNIFE4J`（脚本硬编码，理由已过时，见 §8）
  2. `GAP-TC-36-BROWSER`（转 task-4）
  3. `GAP-TC-34-PERF`（转 task-5）
  4. `ACCEPTED-POLICY-01`（负责人确认不要求大陆手机号校验；TC-13/TC-33 按 DB CHECK 拒绝 500/50001 断言，不记缺陷）

## 6. 夹具清理与六表核对

执行前（22:39:39 实查）：`sys_user=2, cake_merchant=1, cake_category=4, cake_product=8, cake_order=0, cake_order_item=0`，与脚本内置种子基线一致。

脚本 CLEANUP（22:42:04）按记录 ID、FK 倒序精确删除，残留检查全部为 0：

| 目标 | 尝试删除 | 残留 |
| --- | --- | --- |
| cake_order_item + cake_order | 48 笔订单（明细先删） | 0 / 0 |
| cake_product | 33 | 0 |
| cake_category | 6 | 0 |
| cake_merchant | 3 | 0 |
| sys_user | 12 | 0 |

- 脚本 `endCounts`：`users=3, merchants=1, categories=4, products=8, orders=0, items=0`（`diff.users=+1`）。
- 该 `+1` **不是本脚本残留**（脚本自算 `residual` 全 0；1391/1392 段夹具 0 残留）：为并发任务的活动夹具——knife4j 任务脚本使用 `1396000xxxx` 段真实注册 CUSTOMER，执行后 22:43:15 快照实查 `sys_user id=20 / 13960009749 / CUSTOMER`，22:42:56 创建，属他人活动数据，**本脚本未删除**。
- 22:43:15 快照其余五表已回基线：`merchants=1（奶油星球）、categories=4、products=8、orders=0、items=0`；`SHOW TRIGGERS` 为空、临时校验库已清理；未手工删除任何数据。
- 结论：本轮夹具 100% 按 ID 清理，残留 0；`sys_user` 的临时 +1 来自并发任务活动夹具（非本脚本数据、未删除）。
- **22:47:37 终态复核**：并发任务（knife4j）已自行清理其 `13960009749` 夹具，功能库六表恢复 **2/1/4/8/0/0**，与本轮执行前种子基线完全一致（实查见 `post-run-cleanup-verification.txt` §4）。

### 6.1 脚本 CLEANUP 末尾“Lead 探针误报”（非产品缺陷，非数据残留）

`cleanup-report.json` 备注出现：`清理失败：Lead 探针用户不得被清理删除：期望 ["5","13910000001"]，实际 "null"`。原因已定位：

- 脚本 cleanup 内置历史“Lead 探针保护”逻辑：把 `sys_user id=5` / `139885%` 与 `cake_order id=2` 视为不得删除的探针数据，清理后断言其原样保留。
- 上一轮环境（`reports/final-acceptance-evidence/acceptance/cleanup-report.json`）中，`id=5` 确为 Lead 探针 `13988574625`、`order id=2` 确为探针订单，故历史运行该断言通过。
- 本轮功能库为**全新种子库（2 用户/0 订单）**：脚本自身的第一位顾客夹具 c1（`13910000001`）恰好占用 `sys_user id=5`，首笔 TC-12 订单恰好占用 `cake_order id=2`，于是“探针”实为本轮自有夹具，按规则删除后该保护断言失败。
- 影响范围：断言发生在**全部删除动作、endCounts、residual 计算均已完成后**，仅日志/备注记录失败；`finalize()` 仍写出全部证据，进程退出码 0（退出码只取决于 TC FAIL 数）。**实际清理完整、残留为 0、未误删他人数据**。
- 处理：按红线未修改脚本；如实记录。若后续再在同一全新种子库重跑该脚本，会再次出现同一条误报，供负责人知悉。

## 7. 并发影响说明

- 运行期间/结束后，knife4j 验收任务在同一功能库真实注册 `1396000xxxx` 段 CUSTOMER 夹具（活动期观察到 `id=20/13960009749`），browser 任务随后也会使用功能库；本脚本按记录 ID 精确清理，不删他人数据。
- 对断言无影响证据：本轮 593 次 HTTP 与历史基线逐 API 调用次数、状态码集合**完全一致（0 差异）**，45/45 API PASS、125/125 步骤 PASS。

## 8. TC-37 Knife4j 子项：脚本阻断理由已过时（不自行改脚本）

- 脚本 TC-37 第三步为硬编码 `blockTc`，理由文本仍为“pom 未包含 springdoc/knife4j 依赖，/doc.html、/v3/api-docs 不可用”。
- 最终 JAR 实测（22:43:15，只读交叉核对，**不作为本脚本 TC-37 PASS**）：`GET /v3/api-docs → HTTP 200（107,141 B）`、`GET /doc.html → HTTP 200`，说明本轮 JAR 已集成接口文档模块。
- 按分工，Knife4j 在线调试 45 接口的真实证据由 task-2（knife4j-evidence）产出，由负责人合并判定；本报告照实保留脚本 BLOCKED。

## 9. 与历史基线差异说明

历史基线：`reports/final-acceptance-evidence/acceptance/`（运行标识 `P1320261211210106`，2026-12-11 21:01，旧 JAR + 旧隔离库 `cake_order_system_phase13_test`）。

| 指标 | 历史（21:01） | 本轮（22:39，最终 JAR） | 差异说明 |
| --- | --- | --- | --- |
| TC 状态 | 43 PASS / 0 FAIL / 3 BLOCKED | 43 PASS / 0 FAIL / 3 BLOCKED | 完全一致（同为 TC-34/36/37） |
| 步骤 | 125 PASS / 0 FAIL / 0 SKIP / 3 BLOCKED | 125 / 0 / 0 / 3 | 完全一致 |
| API 覆盖 | 45/45 | 45/45 | 一致；逐 API 调用次数与状态码集合 0 差异 |
| HTTP 请求 | 593 | **593** | 一致 |
| SQL 操作 | 365 | **443（+78）** | **全部差异集中在 TC-21（35→113）**：TC-21 等待后台付款超时扫描的轮询次数增加（耗时 15,182ms→56,886ms，属调度相位差异），其余 TC 逐项 SQL 数完全相同 |
| 运行耗时 | 95.6s | 138.6s | 差异来源同 TC-21（+41.7s）及少量网络/调度抖动 |
| 环境 | 旧 JAR、旧库（含 Lead 探针/browser 数据） | **最终 JAR**（SHA-256 `99B0211C…349A`）、全新 phase13_1 种子库 | 本轮按要求针对重新打包的最终 JAR 重跑 |
| 清理 | 历史库残留 `P13…` 基线数据下 probe 通过 | 新库下 probe 断言误报（见 §6.1），实际残留 0 | 环境差异导致，非产品问题 |

> **关于“622 基线”口径澄清**：历史 622 是**上一轮后端 JUnit 全量回归测试数**（本轮 Lead 已更新为 633 项，见 `reports/phase13_1-evidence/backend-mysql/mvn-test-mysql-final.log`），不是 TC 验收或 HTTP 请求数，不能与本轮 593 次 HTTP/46 项 TC 混算或比较；本轮 acceptance 的可比基线为历史 acceptance 运行的 593 HTTP/365 SQL。

## 10. 证据文件清单（`reports/phase13_1-evidence/acceptance/`）

| 文件 | 内容 |
| --- | --- |
| `run-console.log` | 正式执行原始控制台日志（Tee，含最终总览） |
| `run-summary.md` | 脚本自动生成执行报告 |
| `tc-matrix.json` | TC-01～46 逐项前置/步骤/预期/实际/状态/证据（46 项） |
| `api-coverage.json` | 45 个 API 调用/2xx/状态码/业务码覆盖 |
| `http-log.jsonl` | 593 次真实 HTTP 请求响应摘要（Authorization/密码已脱敏，已抽查无敏感明文） |
| `sql-ops.jsonl` | 443 次隔离库 SQL 读/写操作（0 error；read 407 / write 36） |
| `fixtures.json` | 本轮唯一标识与创建 ID/requestId 映射（用户 12/商家 3/分类 6/商品 35/订单 41/requestId 75） |
| `cleanup-report.json` | 清理记录、六表对比、残留检查（含 §6.1 leadProbe 误报说明） |
| `defects.json` | 缺陷清单：`defects=[]`；knownGaps 4 项；`fatalError=null` |
| `raw-run.log` | 脚本 RUN_LOG 原始输出 |
| `preflight.md` / `preflight-console.log` | 22:36:58 dry-run 环境预检（旧 JAR）与 22:39 最终 JAR 二次核对 |
| `pre-run-baseline.txt` | 正式执行前六表基线/后端 PID/JAR SHA 快照 |
| `post-run-cleanup-verification.txt` | 执行后清理与六表核对明细（含并发夹具判定） |

## 11. 合规声明

- 未修改任何产品源码/后端代码/前端代码/既有验收脚本（脚本 SHA-256 执行前后一致），仅在 `reports/phase13_1-evidence/acceptance/` 写入证据。
- 未执行任何 Git 写操作；未连接 3306 开发库；未停止/重启 8080、5173、3319；未触碰其他成员证据目录；未手工删除任何数据库数据。
- 唯一使用的真实 HTTP 入口为最终 JAR `127.0.0.1:8080`，数据库为隔离功能库 `127.0.0.1:3319/cake_order_system_phase13_1_test`，无 Mock。
