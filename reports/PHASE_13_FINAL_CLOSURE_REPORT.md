# Phase 13 最终闭环报告（PARTIAL → PASS）

- 阶段：Phase 13 最终闭环（Phase 13.1 Knife4j/OpenAPI 集成 + 最终版本完整回归）
- 日期：2026-12-11（Asia/Shanghai）
- 项目目录：`D:\study\cake`
- 代码基线：`main` @ `b2c12304b7a890b06e22268f1cddd738fd73c218`（本轮未执行任何 Git 写操作）
- 最终 JAR：`backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,067 B，2026-12-11 22:38:43，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`
- 历史报告：[PHASE_13_FINAL_ACCEPTANCE_REPORT.md](PHASE_13_FINAL_ACCEPTANCE_REPORT.md) **保留原文，未修改**；本报告只记录本轮新增事实与 PARTIAL→PASS 的变化。

## 1. 结论

| 判定 | 结果 |
| --- | --- |
| TC-37 | **PASS**（全部 11 项要求真实执行，专项检查 107/107 PASS；详见 [Phase 13.1 报告](PHASE_13_1_KNIFE4J_REPORT.md)） |
| TC-01～46 | **46 PASS / 0 FAIL / 0 BLOCKED**（本轮 acceptance 原始 43 PASS/0 FAIL/3 BLOCKED，TC-34 由万单性能专项补齐、TC-36 由双浏览器矩阵补齐、TC-37 由 Knife4j 专项补齐并合并） |
| 45/45 业务 API 与 OpenAPI 一致 | **PASS**（45/45 逐项矩阵 PASS；实际操作 45，路径去重 37） |
| 最终 JAR 构建 | **成功**（重新打包，SHA-256 见上） |
| 后端完整回归 | **633 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS**（历史 622 项保留 + 新增 11 项） |
| 前端完整回归 / 生产构建 | **37 文件 681 项全部通过；`npm run build` 成功** |
| JWT 与角色权限 | **无退化**（§5；acceptance TC-35/权限矩阵、Knife4j 权限 8/8、浏览器角色流程均 PASS） |
| 万单性能 | **130/130 轮 ≤2000ms，最大 162.869 ms**（P50 29.658 / P95 120.314 / P99 153.191 ms） |
| 首页及已有页面 | **18 页面 × Chrome/Edge × 3 尺寸 = 108/108 格 PASS**（§6） |
| 现有数据保护 | 六张核心表/原始 SQL/DOCX 未修改；开发库 3306 未连接；隔离测试库收尾后功能库 2/1/4/8/0/0、JUnit/perf 库 0 行 |
| **最终建议** | **Phase 13 课程项目验收：PASS（待负责人审核）**；正式生产环境部署**未执行**，不得写为“已部署生产” |

## 2. 从 PARTIAL 到 PASS 的变化（只新增，不改历史）

上一轮 [Phase 13 最终验收报告](PHASE_13_FINAL_ACCEPTANCE_REPORT.md) 的 45 PASS / 0 FAIL / 1 BLOCKED（TC-37）结论是其当轮真实结果，保持原文不变。本轮在负责人正式授权下：

1. 引入 Knife4j/OpenAPI 接口文档（`backend/pom.xml` + 文档配置 + 45 接口注解 + 安全最小适配），补齐 TC-37 缺失的在线接口调试能力；
2. 重新打包最终 JAR，并在最终版本上重跑后端全量测试、TC-01～46 真实 HTTP、Chrome/Edge 页面矩阵、万单性能、前端测试与构建；
3. 新增 TC-37 专项真实证据（Chrome/Edge 页面内在线登录、JWT Bearer 配置、三角色在线调试、匿名/越权拒绝、生产环境文档关闭实测）。

因此本轮把“唯一阻塞项 TC-37”从 BLOCKED 更新为 PASS，并据此把 Phase 13 总体结论从 PARTIAL 更新为 **PASS（课程项目验收口径，待负责人审核）**。变化依据是本轮新增证据，不修改、不覆盖历史报告结论。

## 3. 本轮代码变更边界

| 变更 | 内容 |
| --- | --- |
| 依赖 | `backend/pom.xml`：knife4j-openapi3-jakarta-spring-boot-starter 4.5.0（排除其 springdoc 2.3.0）+ springdoc-openapi-starter-webmvc-ui 2.9.1（唯一版本） |
| 文档配置（新增） | `com.cake.platform.docs`：OpenAPI 信息（标题/版本 V1.1/中文说明/10 模块/错误码表/示例/JWT 调试步骤）、45 操作注解与归一化、18 个请求体 schema、公共错误响应 |
| 安全配置（最小） | 仅文档 GET 路径在 dev/mysql-test `permitAll`、其余 profile `denyAll`；既有 JWT/角色/归属/账号状态规则完全不变；prod 关闭 springdoc 与 knife4j |
| 应用配置 | `application.yml` / `application-dev.yml` / `application-prod.yml` 文档开关与中文语言 |
| 测试（新增） | `OpenApiDocumentationTests`（9 项）、`DocProductionClosureTests`（2 项） |
| 工具（新增/最小） | `frontend/src/shop/knife4j-acceptance.mjs`（TC-37 专项）；`final-browser-acceptance.mjs` 仅加证据根环境变量覆盖与 1 行 summary 文案（默认行为不变） |
| 未修改 | 六张核心表与任何 SQL/DDL、原始 DOCX、订单状态机、库存扣减/回补、支付超时规则、REQ-Q04/Q08、DEC-01、ACCEPTED-POLICY-01、3 秒自动刷新、18 页面业务逻辑、前端业务源码、既有测试 |

完整文件清单见 [Phase 13.1 报告](PHASE_13_1_KNIFE4J_REPORT.md) §9。

## 4. 最终 JAR 完整回归（本轮真实执行）

### 4.1 后端

| 项目 | 结果 |
| --- | --- |
| 命令 | `backend`: `$env:JAVA_HOME='D:\study\jdk18'`、`CAKE_MYSQL_TEST_ENABLED=true`、`DB_TEST_NAME=cake_order_system_phase13_1_mysql_test`（隔离 MySQL 8.0.19@3319）、`.\mvnw.cmd -B test` |
| 结果 | **Tests run: 633, Failures: 0, Errors: 0, Skipped: 0；BUILD SUCCESS** |
| 构成 | 历史 622 项全部保留并执行（含 263 项真实 MySQL 套件）+ 新增 11 项（OpenAPI 9 + 配置闭包 2） |
| 打包 | `.\mvnw.cmd -B -DskipTests package` → BUILD SUCCESS |
| 日志 | `reports/phase13_1-evidence/backend-mysql/mvn-test-mysql-final.log`、`mvn-package-final.log` |
| 依赖树 | `reports/phase13_1-evidence/backend/dependency-tree.log`（springdoc 仅 2.9.1、无 springfox/javax） |

### 4.2 前端

| 项目 | 结果 |
| --- | --- |
| 依赖 | 入场 `frontend/node_modules` 完整（未执行 `npm ci` 之外的操作；本轮未改前端依赖） |
| 命令/结果 | `frontend`: `npm.cmd test` → **37 个测试文件、681 项全部通过**；`npm.cmd run build` → **成功**（Vite 7.3.8，built in 8.34s；保留既有 >500 kB chunk 提示） |
| 日志 | `reports/phase13_1-evidence/frontend/npm-test.log`、`npm-build.log` |

## 5. TC-01～46 真实 HTTP 验收（最终 JAR）

| 项目 | 本轮结果 |
| --- | --- |
| 执行 | `node frontend/src/shop/phase13-acceptance.mjs --out=reports/phase13_1-evidence/acceptance --db-name=cake_order_system_phase13_1_test`（真实最终 JAR 8080 + 隔离 MySQL 3319，无 Mock；22:39:46–22:42:04，138.6 s） |
| TC 结果 | **43 PASS / 0 FAIL / 3 BLOCKED**（TC-34→性能专项、TC-36→浏览器专项、TC-37→Knife4j 专项，均为脚本设计转交），合并三项专项真实证据后 **46/46 PASS** |
| 步骤 | 125 PASS / 0 FAIL / 0 SKIPPED / 3 BLOCKED |
| API 覆盖 | **45/45 API PASS**（593 次真实 HTTP；443 次 SQL：读 407/写 36，0 error） |
| 缺陷 | `defects.json` = `[]`，无产品缺陷；knownGaps 4（3 项转交 + ACCEPTED-POLICY-01） |
| 与历史基线差异 | HTTP 逐 API 调用数/状态码 0 差异；SQL 365→443 的 +78 全部来自 TC-21 后台超时扫描轮询（35→113 次、15.2s→56.9s，调度相位差异），其余 TC SQL 逐项相同；TC/步骤状态与上一轮一致 |
| 证据 | `reports/phase13_1-evidence/acceptance/`（summary.md、tc-matrix.json、api-coverage.json、http-log.jsonl、sql-ops.jsonl、cleanup-report.json、post-run-cleanup-verification.txt 等） |

**三角色权限、双商家隔离、订单完整履约、库存并发竞争、幂等/重复提交、超时与库存回补、历史快照、销售统计**均在上述 TC 中以真实 HTTP + 隔离库重新验证，无退化（TC-20/21/22/29/30/31/35/38/39/40/42/43/44/45/46 等）。

## 6. Chrome/Edge 真实浏览器矩阵（最终 JAR）

| 项目 | 本轮结果 |
| --- | --- |
| 执行 | `frontend`: `$env:CAKE_EVIDENCE_ROOT=<新证据根>`、`node.exe src/shop/final-browser-acceptance.mjs`（真实 Chrome 158 / Edge 158 headless=new + CDP；真实 Vite 5173 + 最终 JAR 8080 + 隔离 MySQL 3319；22:48:17–22:53:09，291.2 s） |
| 规模 | 2 浏览器 × 3 视口（1366×768 / 1920×1080 / 390×844）× 18 页面（17 原始页 + 首页）= **108/108 格** |
| 结果 | **108/108 格 PASS**；Chrome 54/54 格（872 条断言）、Edge 54/54 格（872 条断言），合计 **1744 条断言 0 FAIL / 0 SKIP**；**218 张截图**（每浏览器 109 张）；未捕获异常 0、console.error 0、console.warning 0；UI-03 自动刷新 Chrome 1227 ms / Edge 1229 ms（<3000 ms）；TC-29 历史快照 PASS；非 2xx 网络均为预期负向用例并逐条核对 |
| 首页 | 首页（home）在矩阵内并通过（真实商家/商品数据、真实 `GET /api/merchants` 200；两浏览器 × 3 视口均 PASS） |
| 数据清理 | 执行前六表 2/1/4/8/0/0 → 运行后 5/2/5/9/3/3 → 按证据记录 ID 精确清理（order_item 3、order 3、product 1、category 1、merchant 1、user 3），并回补种子商品库存；**清理后 2/1/4/8/0/0**，种子行 dump 与执行前逐字段一致，旧证据根 `final-acceptance-evidence/browser` 未写入 |
| 证据 | `reports/phase13_1-evidence/browser/`（summary.md、chrome/、edge/、run-console.log、run-exit-code.txt、preflight/、postrun/） |

> 本轮后端依赖/安全配置变更未影响页面业务逻辑；浏览器矩阵为最终 JAR 上的独立复测，不是沿用上一轮结果。

## 7. 万单性能（最终 JAR）

| 项目 | 本轮结果 |
| --- | --- |
| 执行 | 隔离 perf 库 `cake_order_system_phase13_1_perf` + 独立 8082（dev profile、最终 JAR）；26 场景 × 2 warmup + 5 计时轮 |
| 数据 | 10,000 订单 / 25,000 明细 / 2 商家 / 8 状态 / 361 天；总额与明细合计一致；导入 1.98 s |
| 结果 | **130/130 计时轮次 ≤2000 ms 且断言通过**；最大 **162.869 ms**（阈值 8.1%）；P50 29.658 / P95 120.314 / P99 153.191 ms |
| 覆盖 | API-07/42/23 分页与深度页、API-09/44 日/月销售统计、API-32/45 热销排行、订单详情与公开列表等 |
| 收尾 | perf 六表清理为 0；8082 已停止；8080/5173/3319 未受影响 |
| 证据 | `reports/phase13_1-evidence/performance/`（summary.md、raw-results.md、dataset.md、environment.md、query-plans.md、cleanup.md、logs/、scripts/） |

## 8. TC-37（本轮补齐，详见专项报告）

| # | 要求 | 结果 |
| --- | --- | --- |
| 1 | 启动最终 JAR | PASS（8080，启动 5.4 s） |
| 2 | /doc.html | PASS（200，Knife4j UI） |
| 3 | /v3/api-docs | PASS（200，45 operation） |
| 4 | 45 业务接口核对 | PASS（45/45 矩阵） |
| 5 | 真实 Chrome + Edge 打开 Knife4j | PASS（各 12 张截图） |
| 6 | 在线执行登录接口 | PASS（页面内真实 200 + 响应正文 + CDP 证据） |
| 7 | 配置 JWT | PASS（页面全局参数注入 Bearer，CDP 证明请求头携带） |
| 8 | 三角色代表性接口在线调试 | PASS（ADMIN/MERCHANT/CUSTOMER 各 200） |
| 9 | 匿名与越权拒绝 | PASS（页面内 401/403；真实 HTTP 权限 8/8） |
| 10 | 真实 HTTP 响应 | PASS（真实状态码与响应正文，无 Mock） |
| 11 | 生产环境默认关闭 | PASS（prod：匿名 401、已认证 ADMIN 403；业务 API 200） |

生产环境关闭验证的细节与原始 HTTP 结果见 `reports/phase13_1-evidence/environment/prod-closure-http.json`。

## 9. 数据与环境保护

| 项目 | 本轮事实 |
| --- | --- |
| 开发库 3306 | **全程未连接、未读取、未修改**（所有数据库操作仅 127.0.0.1:3319 隔离临时实例） |
| 隔离实例 | 独立临时 mysqld（独立 datadir、`--skip-log-bin`、`mysqlx=OFF`、时区 +08:00、root 仅本机空密码），仅三个临时库 |
| 六张核心表 | 结构/SQL/DDL 未修改；原始 SQL 文件 SHA-256 与基线一致 |
| 原始 DOCX | SHA-256 `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7` 未变 |
| 测试数据收尾 | 功能库恢复种子基线 **2/1/4/8/0/0**；JUnit 库 0 行；perf 库 0 行；隔离实例与临时目录、临时凭据收尾清理；8080/5173/3319/8082 停止 |
| 受保护未提交成果 | 上一轮首页、综合验收报告与 `reports/final-acceptance-evidence/` 全部保留，未覆盖、未清理；历史 `reports/PHASE_*.md` 未修改 |

收尾最终状态见 `reports/phase13_1-evidence/environment/final-verification.md`（收尾时生成）。

## 10. 已接受政策与已知限制（保持不变，不借本轮扩大范围）

以下历史接受项与边界**继续有效，本轮未改变**：

- `ACCEPTED-POLICY-01`：不做中国大陆手机号正则强校验（非法 phone 仍按既有行为处理）；
- `REQ-Q04`（超时优先）、`REQ-Q08`（历史快照商家名）；
- `DEC-01`、长期库存容量不足的已接受边界；
- offset 分页非原子、3 秒轮询非强实时、前端 >500 kB chunk 提示；
- 无商家账号启停 API（KN-04 需求歧义未决）；
- Knife4j 4.5.0 与 springdoc 2.9.1 的兼容 shim 为文档专项补偿代码（见专项报告 §2.3）；
- **生产部署/证书/域名未执行**：本轮仅课程项目验收，未部署正式生产环境，不得表述为“已部署生产”。

## 11. 交付建议与停止点

1. **Phase 13 课程项目验收建议 PASS（待负责人审核）**：TC-01～46 全部具备本轮真实证据、45/45 API 与 OpenAPI 一致、后端 633 项/前端 681 项回归通过、双浏览器矩阵 108/108、万单性能 130/130、TC-37 专项 107/107。
2. 本轮完成后**立即停止**，等待负责人审核；不自动进入 Phase 14，不新增任何无关业务功能。
3. 本轮未执行 `git add` / `commit` / `push` / `merge` / `reset` / `rebase` / `clean`；上一轮与本轮全部未提交成果保持原状。
4. 后续（需另行授权）：生产部署与证书、Knife4j 兼容 shim 的长期处理（升级匹配版本）、大型 chunk 分包优化、offset 分页一致性、商家账号启停需求确认。

## 12. 证据索引（本轮新增）

| 证据 | 路径 |
| --- | --- |
| Knife4j/TC-37 专项报告 | [PHASE_13_1_KNIFE4J_REPORT.md](PHASE_13_1_KNIFE4J_REPORT.md) |
| 环境/构建/生产关闭验证 | `reports/phase13_1-evidence/environment/` |
| 后端测试与构建日志 | `reports/phase13_1-evidence/backend-mysql/`、`reports/phase13_1-evidence/backend/` |
| 前端测试与构建日志 | `reports/phase13_1-evidence/frontend/` |
| TC-01～46 真实 HTTP | `reports/phase13_1-evidence/acceptance/` |
| Knife4j/OpenAPI 与浏览器在线调试 | `reports/phase13_1-evidence/knife4j/` |
| Chrome/Edge 18 页面矩阵 | `reports/phase13_1-evidence/browser/` |
| 万单性能 | `reports/phase13_1-evidence/performance/` |
| 历史综合验收（原文保留） | `reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md` |
