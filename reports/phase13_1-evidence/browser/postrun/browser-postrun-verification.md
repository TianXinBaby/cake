# Phase 13.1 浏览器矩阵复测（最终 JAR）— 正式执行与清理记录

- 任务：task-4（browser-runner）Chrome/Edge 真实浏览器 18 页面矩阵复测
- 执行人：browser-runner
- 执行时间：2026-12-11 22:48:17 ～ 22:53:09（Asia/Shanghai，耗时 291.2 秒）
- 执行命令（工作目录 `frontend`）：
  ```powershell
  $env:CAKE_EVIDENCE_ROOT='D:\study\cake\reports\phase13_1-evidence\browser'
  node.exe src/shop/final-browser-acceptance.mjs
  ```
- 脚本退出码：**0**；overallResult：**PASS**
- 数据模式：真实 JAR（:8080）+ 真实 Vite（:5173，/api 代理）+ 真实隔离 MySQL（:3319 功能库）；真实 Chrome/Edge headless，无 Mock。

## 1. 执行前后环境核对

| 项目 | 执行前（22:47:56） | 执行后（22:53:15） | 结论 |
| --- | --- | --- | --- |
| Vite 5173 | HTTP 200，含 `id="app"` | HTTP 200，含 `id="app"` | 正常 |
| 后端 8080 API | HTTP 200 统一信封 | HTTP 200 | 正常 |
| 后端 PID | 24668（java.exe -jar 最终 JAR） | 24668，未重启 | 正常 |
| 最终 JAR SHA-256 | `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A` | 同左（未变） | 正常 |
| 功能库六表 | 2/1/4/8/0/0（种子基线） | 清理后 2/1/4/8/0/0 | 恢复基线 |
| 开发库 3306 | 未连接、未读取、未修改 | 同左 | 符合红线 |

执行前基线快照（含种子行全量 dump）：`preflight/pre-run-baseline.txt`。

## 2. 108 格矩阵结果（全量，未减少浏览器/视口/页面）

| 浏览器 | 版本 | 页面 | 矩阵格 | PASS | FAIL | 未执行 | 断言检查 | 失败检查 | 截图 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chrome | Chrome/158.0.8127.108 | 18/18 | 54 | **54** | 0 | 0 | 872 | 0 | 109 |
| Edge | Edg/158.0.4370.61 | 18/18 | 54 | **54** | 0 | 0 | 872 | 0 | 109 |
| **合计** | — | — | **108** | **108** | **0** | **0** | 1744 | 0 | 218 |

- 首页 `/` 在矩阵内，且两浏览器 × 3 视口均 PASS（检查数 18/18/20）。
- 18 页面 × 3 视口逐格结果见 `summary.md` 的覆盖矩阵；逐页检查数与本轮上一轮（Phase 13 最终验收）完全一致（每浏览器矩阵内检查 825 条）。
- 断言总数 872/浏览器（上一轮 877），差异仅来自交互/状态专项的条件分支（如注册重复错误、离线错误态分支），矩阵内逐页断言数无差异，无 FAIL/SKIP。
- 截图：Chrome 109 张（页面矩阵 54 + 专项/交互 55）、Edge 109 张（54 + 55），共 218 张。
- 控制台：未捕获异常 0、`console.error` 0、`console.warning` 0；环境噪音条目 20（Chrome）/21（Edge），均为 Vite HMR/浏览器环境信息，非业务错误。
- 网络：Chrome 5264 条、Edge 5299 条记录。非 2xx 均为**预期负向/证据用例**：
  - `GET /api/merchants/999999999`、`/api/products/999999999` → 404（不存在详情页负向用例）
  - `GET /api/categories`、`/api/products` 404（未登录/参数校验负向用例）
  - `POST /api/auth/register` → 409（重复注册负向用例）
  - `GET /favicon.ico` → 404（浏览器默认资源噪音）
  - 1 条 `ERR_INTERNET_DISCONNECTED`（错误态证据要求的 CDP 离线模拟，脚本已标注）
- UI-03 订单 3 秒自动刷新证据：Chrome 订单 52：点击确认→顾客页更新 1227ms、商家端 135ms、轮询 1 次；Edge 订单 53：1229ms / 141ms / 1 次。均 <3000ms。
- TC-29 历史快照：订单 51（第二商家商品），商品改名后订单明细仍为原名，快照保留 PASS。

## 3. 本轮自建夹具与精确清理

执行后、清理前六表快照：`postrun/browser-postrun-before-cleanup.txt`（5/2/5/9/3/3）。

本轮自建夹具记录（真实 API / 真实浏览器 UI 创建）：

| 表 | 记录 ID | 说明 |
| --- | --- | --- |
| `sys_user` | 22 / 23 / 24 | 13930000002（customerB）/ 13931000001（第二商家账号）/ 13930000004（customerA，浏览器 /register 真实注册） |
| `cake_merchant` | 5 | 浏览器验收二号店（user_id=23） |
| `cake_category` | 12 | 验收分类（merchant_id=5） |
| `cake_product` | 44 | 快照验收蛋糕（改名后）（merchant_id=5, category_id=12） |
| `cake_order` | 51 / 52 / 53 | TC-29 快照订单 / 1377 结账订单 / UI-03 订单（均 user_id=24；51 属商家 5） |
| `cake_order_item` | 69 / 70 / 71 | 上述订单明细（51→商品 44；52、53→种子商品 8） |

清理执行（`postrun/cleanup.sql`，事务，严格 FK 倒序；控制台输出见 `postrun/browser-postrun-cleanup-console.txt`）：

| 操作 | 影响行数 |
| --- | --- |
| DELETE `cake_order_item` (69,70,71) | 3 |
| DELETE `cake_order` (51,52,53) | 3 |
| DELETE `cake_product` id=44（merchant_id=5） | 1 |
| DELETE `cake_category` id=12（merchant_id=5） | 1 |
| DELETE `cake_merchant` id=5（user_id=23） | 1 |
| DELETE `sys_user` id 22,23,24（按手机号二次确认） | 3 |
| UPDATE 种子商品 id=8 库存 26 → 28（回补被删除的 2 笔订单各 1 件扣减） | 1 |

- 清理后六表：**2 / 1 / 4 / 8 / 0 / 0**，残留探针查询（非种子 ID 的用户/商家/分类/商品/订单/明细）结果为空。
- 清理后种子行全量 dump 与执行前基线快照**逐字段一致**（含各商品库存 32/15/24/18/0/10/5/28、状态、分类排序、种子商家/用户状态）。
- 说明：清理 SQL 第一次执行（22:53:52）因未指定默认库在首条 DELETE 处报 `ERROR 1046 no database selected`，事务未执行任何 DML 即结束、无数据变化；随后改为全限定表名重试（22:54:00）成功。两次记录透明保留。
- 未删除种子 2 用户 / 1 商家 / 4 分类 / 8 商品中的任何行；未触碰其他成员数据。

## 4. 证据文件

| 文件/目录 | 内容 |
| --- | --- |
| `summary.md` | 全局 108 格矩阵、PASS/FAIL、截图与控制台统计（证据目录文案已为新路径） |
| `chrome/`、`edge/` | 各 113 个文件：54 张页面矩阵截图 + 55 张专项/交互截图、`*-checks.json`、`*-console-log.json`、`*-network-log.json`、各自 `summary.md` |
| `run-console.log`、`run-exit-code.txt` | 正式运行原始控制台输出（退出码 0、起止时间、耗时） |
| `preflight/preflight.md`、`dry-run-console.log`、`pre-run-baseline.txt`、`db-snapshot-preflight.txt` | 预检、dry-run、执行前基线快照（含并发说明） |
| `postrun/browser-postrun-before-cleanup.txt` | 清理前六表行数与全量行 |
| `postrun/cleanup.sql`、`browser-postrun-cleanup-console.txt` | 精确清理脚本与执行结果 |
| `postrun/browser-postrun-verification.md` | 本文件 |

- 旧证据根 `reports/final-acceptance-evidence/browser/` 未写入、未覆盖：本轮前后其 PNG 仍为 224 张、`summary.md` mtime 仍为 2026-12-11 21:09:22。
- 除 Lead 已做的 `CAKE_EVIDENCE_ROOT` 改动（第 43–47 行）与经 Lead 授权的第 3447 行 summary 文案（旧路径→`reports/phase13_1-evidence/browser/`）外，未修改任何脚本/产品源码；正式执行期间（22:48 后）`frontend/src`、`backend/src` 无文件被改动。
- 未执行 Git 写操作（HEAD 仍为 `b2c12304b7a890b06e22268f1cddd738fd73c218`）；未启动/停止/重启 8080、5173、3319；未连接 3306。

## 5. 结论

**PASS。** 最终 JAR 环境下 Chrome/Edge 18 页面 × 3 视口 × 2 浏览器 = **108/108 格全部 PASS**，断言 1744/1744 PASS、FAIL 0、未捕获异常 0、console.error 0，截图 218 张；首页在矩阵内；本轮自建夹具已按记录 ID 精确清理，功能库六表恢复种子基线 **2/1/4/8/0/0**，脚本退出码 **0**。
