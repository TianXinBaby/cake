# Phase 13.1 浏览器矩阵复测（Chrome/Edge × 3 视口 × 18 页面）— 环境预检记录

- 任务：task-4（browser-runner）Phase 13.1 最终 JAR 的 18 页面真实浏览器矩阵复测
- 预检时间：2026-12-11 22:41（Asia/Shanghai）
- 预检方式：**只读**（`--dry-run` 仅做静态自检与可达性探测；未启动浏览器、未创建/修改任何业务数据）
- 证据文件：
  - `dry-run-console.log`（dry-run 原始控制台输出）
  - `db-snapshot-preflight.txt`（预检时功能库六表行数快照，含并发说明）
  - 本文件

## 1. 预检命令与结果

```powershell
cd D:\study\cake\frontend
$env:CAKE_EVIDENCE_ROOT='D:\study\cake\reports\phase13_1-evidence\browser'
node.exe src/shop/final-browser-acceptance.mjs --dry-run
```

- 退出码：`0`
- dry-run 解析结果：
  - 证据根目录：`D:\study\cake\reports\phase13_1-evidence\browser`（已按 `CAKE_EVIDENCE_ROOT` 覆盖，未指向旧目录）
  - 浏览器：Chrome、Edge（默认 2 个）
  - 视口：1366x768（desktop）、1920x1080（desktop）、390x844（mobile）
  - 页面：18 个（首页 `/` 在矩阵内，其后为 17 个既有页面）
  - 计划矩阵：2 浏览器 × 3 视口 × 18 页面 = **108 格**
  - `homeViewDelivered=true`；`routerHash=62939d5d2d6ba0c692e9a543c8f4b34a01738a5fc9af66990c39560ac004bbf9`

## 2. 环境事实（实查）

| 项目 | 实测值 | 结论 |
| --- | --- | --- |
| Node.js | v24.20.0（ENV-01） | 通过 |
| 验收脚本 | `frontend/src/shop/final-browser-acceptance.mjs`，226,172 字节，SHA-256 `72E2F01935F5F014411913415F671847B601233AF287CAFCE82EFC88C58FFA9C`，mtime 2026-12-11 22:41:24 | 存在；第 43–47 行已含 `CAKE_EVIDENCE_ROOT` 优先级（默认路径仍保留）；第 3447 行文案经 Lead 授权最小改为新证据路径（见 §5） |
| 最终后端 JAR 文件 | `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,067 字节，mtime 2026-12-11 22:38:43，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A` | 与 Lead 记录一致 |
| 8080 进程 | PID **24668**，`"D:\study\jdk18\bin\java.exe" -jar D:\study\cake\backend\target\cake-order-platform-0.0.1-SNAPSHOT.jar`，启动 2026-12-11 22:38:46（dev profile，DB→3319 功能库） | 与 `environment/backend-8080-info.txt` 一致 |
| 后端 API | `GET http://127.0.0.1:8080/api/merchants?page=1&size=1` → HTTP 200，统一信封 `code=200` | 可达 |
| Knife4j 文档页 | `GET http://127.0.0.1:8080/doc.html` → HTTP 200（1,903 字节） | 新 JAR 文档依赖已生效（页面截图/调试由 task-2 负责） |
| Vite dev server | `http://127.0.0.1:5173` → HTTP 200，HTML 含 `id="app"`；PID 20204（监听 5173） | 可达；`/api` 代理 8080 |
| 隔离 MySQL | `127.0.0.1:3319`（PID 3056），MySQL 8.0.19；库 `cake_order_system_phase13_1_test` 连接成功 | 可达 |
| 开发库 3306 | 本预检**未连接、未读取、未修改** | 符合红线 |
| Chrome | `C:/Program Files/Google/Chrome/Application/chrome.exe`，版本 **158.0.8127.108** | 可执行文件存在 |
| Edge | `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`，版本 **158.0.4370.61** | 可执行文件存在 |
| 旧证据根 | `reports/final-acceptance-evidence/browser/` 存在（上一轮 224 张 PNG + summary.md） | 本轮不写入、不覆盖该目录 |
| Git（只读） | HEAD `b2c12304b7a890b06e22268f1cddd738fd73c218`（`main`）；工作区含本轮/上轮未提交成果 | 未执行任何 Git 写操作 |

## 3. 功能库六表行数（预检时刻快照，非基线）

预检时刻（22:40–22:41）实测：`sys_user=14 / cake_merchant=3 / cake_category=10 / cake_product=38 / cake_order=15 / cake_order_item=17`。

**这不是种子基线**，原因是 task-3（acceptance-runner）正在同一功能库执行完整验收（其 22:39:46 的 `pre-run-baseline.txt` 记录六表基线为 `2/1/4/8/0/0`，随后按设计自建夹具；预检期间其夹具行数仍在增长，如“验收店铺A/B-P1320261211223946”）。本成员**未删除、未修改任何他人数据**。

正式执行前将再次核对六表是否为 `2/1/4/8/0/0`；若不符则先报告 Lead，不清理他人数据。详见 `db-snapshot-preflight.txt`。

## 4. 夹具清理约定（脚本本身不清理）

- 脚本会在运行期自建夹具：CUSTOMER（13930000002/13930000004 手机号段）、第二商家“浏览器验收二号店”（13931000001）+ 分类/商品“快照验收蛋糕”、TC-29 快照订单、UI-03 订单及页面操作产生的订单等（真实 API/真实浏览器创建，无 Mock）。
- 经只读检查：`final-browser-acceptance.mjs` **未实现任何夹具清理逻辑**（全文无 DELETE/SQL 清理代码）。故正式执行后由本成员按证据中记录的具体记录 ID 精确清理：`cake_order_item → cake_order → cake_product → cake_category → cake_merchant → sys_user`（FK 顺序），**保留种子行（2 用户/1 商家/4 分类/8 商品）与所有非本轮数据**，并记录清理前后六表行数。
- 清理只使用功能库 `cake_order_system_phase13_1_test`（127.0.0.1:3319），不连接 3306。

## 5. 证据落盘约定

- 正式执行输出到 `reports/phase13_1-evidence/browser/`：`chrome/`、`edge/` 子目录（每格截图、checks.json、console-log.json、network-log.json、summary.md）+ 全局 `summary.md`。
- 不写入 `reports/final-acceptance-evidence/**`。
- 已按 Lead 授权（2026-12-11 22:42 消息）对第 3447 行 summary 文案做**唯一一处**最小修改：`reports/final-acceptance-evidence/browser/` → `reports/phase13_1-evidence/browser/`（仅文案，实际落盘逻辑不变）。修改后脚本 SHA-256 `72E2F01935F5F014411913415F671847B601233AF287CAFCE82EFC88C58FFA9C`，`node --check` 通过、`--dry-run` 仍 exit 0。除该行与 Lead 已做的 `CAKE_EVIDENCE_ROOT` 改动外未改脚本。
- 说明：该脚本当前未在 Git 索引中跟踪（Phase 13 未提交成果），`git diff` 无输出不代表修改缺失；变更以 SHA-256 与 mtime 记录。
- 说明：task-4 写入范围提到的 `frontend/src/shop/final-home-acceptance.mjs` 当前不存在；18 页矩阵已含首页，无需该文件。

## 6. 运行前边界确认

- 不启动/停止/重启 8080、5173、3319；不修改产品源码/后端；不执行 Git 写操作；不连接 3306。
- 全程真实 Chrome/Edge（headless）+ 真实 Vite + 真实最终 JAR + 真实隔离 MySQL，无 Mock。
- 上一轮同脚本双浏览器全量耗时约 10 分钟（旧证据 224 张 PNG 时间跨度 20:58:52–21:08:46），本轮预计同量级；如超时可分两批 `--browsers=chrome` / `--browsers=edge`，证据落同一根目录且两批都完成。

## 7. 预检结论

**READY**：8080（新 JAR）/5173/3319 均可达，Chrome/Edge 可用，证据根覆盖正确，18 页 × 3 视口 × 2 浏览器 = 108 格计划无误。

按任务约定，**在收到 Lead 明确“可以开始”指令前不启动完整矩阵**，避免与 acceptance-runner 的数据夹具互相干扰。
