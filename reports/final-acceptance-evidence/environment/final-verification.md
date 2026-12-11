# 最终验证与收尾记录（2026-12-11，Asia/Shanghai）

本文件由 Lead 在全部验收成员完成后执行，记录最终测试/构建、受保护文件复核、服务停止与 Git 状态。所有结果均为本轮真实执行。

## 1. 后端最终验证（Maven Wrapper + 隔离 MySQL 真实套件）

环境：`JAVA_HOME=D:\study\jdk18`（JDK 18.0.2.1），`CAKE_MYSQL_TEST_ENABLED=true`，`DB_TEST_NAME=cake_order_system_phase13_mysql_test`（隔离实例 127.0.0.1:3319），`JWT_SECRET_BASE64` 进程内随机生成；工作目录 `D:\study\cake\backend`。

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 测试 | `.\mvnw.cmd -B test` | **Tests run: 622, Failures: 0, Errors: 0, Skipped: 0；BUILD SUCCESS**（52.2s；含真实 MySQL 集成/HTTP/并发/回滚套件） |
| 打包 | `.\mvnw.cmd -B package -DskipTests` | **BUILD SUCCESS**（2.6s）；产物 `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，34,035,932 字节，2026-12-11 21:11:09，SHA-256 `BD9F197A635DE3A0BDEFB093F578FED0BA1E2A420AF7431BCCD6AAB550CE48A7`（验收运行使用同源码前一构建 JAR，SHA-256 `F4E9FFE7E168489531BA1435FAC6D73C7CE53A21DA4581A2C797D767345B2ABD`；两次构建源码一致） |

- 测试后复核 JUnit 测试库六表合计行数 = 0（套件自清理）。
- 日志：`reports/final-acceptance-evidence/backend-mysql/final-mvn-test.log`、`final-mvn-package.log`。
- 说明：`package -DskipTests` 在 `test` 已完整执行 622 项通过之后运行，避免重复执行同一套件；两命令均使用项目自带 Maven Wrapper（Maven 3.9.11），未依赖全局 Maven。

## 2. 前端最终验证

环境：Node v24.20.0、npm 11.19.0；工作目录 `D:\study\cake\frontend`；依赖由 `npm.cmd ci` 按锁文件恢复（未升级）。

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 全量测试 | `npm.cmd test` | **Test Files 37 passed (37)；Tests 681 passed (681)**，exit 0（25.5s） |
| 生产构建 | `npm.cmd run build` | **BUILD SUCCESS**（Vite 7.3.8，9.48s）；保留既有 >500 kB chunk 体积提示（非本轮错误） |

- 日志：`reports/final-acceptance-evidence/home/logs/final-full-test.log`、`final-build.log`。
- 依赖恢复背景：入场时 `frontend/node_modules` 不完整（`vitest`/`vite` 无 `.bin` 入口导致报错），执行 `npm.cmd ci` 恢复后测试与构建均通过；`package.json`/`package-lock.json` 未修改。

## 3. 受保护文件复核（SHA-256，与开轮基线一致）

| 文件 | SHA-256 |
| --- | --- |
| `第5组+肖琳+蛋糕店订单管理系统需求说明书.docx` | `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7` |
| `database/schema/01_create_tables.sql` | `CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902` |
| `database/indexes/02_create_indexes.sql` | `0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667` |
| `database/constraints/03_data_constraints.sql` | `5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4` |
| `frontend/package-lock.json` | `AF9803E0FB863C0599367E905B701615F8C3E1641BA2B786F53E9B29EFEFABB0` |
| `backend/pom.xml` | `371E047F0B7856996C05A5F871CA60ECDC26F77B60D5FC637E92419EE1C6AF93` |

以上文件本轮均未修改；原始需求 DOCX、SQL/DDL、依赖锁与 pom 保持不变。

## 4. 数据清理与服务收尾

- 功能测试库最终六表：`sys_user=2, cake_merchant=1, cake_category=4, cake_product=8, cake_order=0, cake_order_item=0`（与种子基线一致），详见 `final-cleanup.md`；
- JUnit 测试库、性能测试库六表合计均为 0；
- 开发库 `127.0.0.1:3306/cake_order_system` 本轮从未连接、从未修改；本机 MySQL80 服务保持运行（仅该开发服务，与本轮隔离实例无关）；
- 隔离 MySQL 实例（127.0.0.1:3319，独立临时 mysqld）已 `mysqladmin shutdown` 停止，端口关闭，临时数据目录 `%TEMP%\cake-phase13-acceptance` 已删除（删除前校验路径位于系统 TEMP 下且目录名精确匹配；其中现场凭据文件随目录一并删除）；
- 后端真实 JAR（8080）、Vite dev server（5173）、性能测试后端（8082）均已停止；8080/5173/8082/3319 端口最终确认不再监听；
- 本轮浏览器验收产生的 25 个临时浏览器 profile 目录（`%TEMP%\cake-final-chrome-*`、`cake-final-edge-*`、`cake-home-chrome-*`、`cake-probe*`、`cake-debug*`）已全部删除（删除前逐个校验位于系统 TEMP 下且名称匹配本轮前缀）；历史阶段的 `cake-phase8～13` 等旧临时目录不属于本轮，保持原样未删除；
- 收尾后仅本机 MySQL80 服务（3306，用户开发服务）保持运行，本轮未连接该服务。证据文件明文凭据复核：`acceptance/fixtures.json` 中测试账号密码字段已改为 `<redacted-ephemeral-test-secret>`，`environment-baseline.md` 账号表不再记录密码明文；`acceptance/http-log.jsonl` 中密码字段为 `***REDACTED***`、无 Authorization token；全量扫描无明文密码/JWT/DB 凭据。

## 5. Git 状态

- 本轮未执行任何 Git 写操作（无 add/commit/push/merge/reset/rebase/checkout）；
- 分支 `main`，基线 HEAD `b2c12304b7a890b06e22268f1cddd738fd73c218`；工作区最终修改/新增文件以清理后 `git status` 为准（业务源码改动仅前端：HomeView、HomeView.test.js、router/index.js、application.test.js、vite.config.js；另新增两个验收脚本、首页专项报告、审计报告、三份最终交付报告、证据目录与文档更新；后端源码最终无改动）；
- 验收脚本与证据目录未提交，等待负责人审核后自行决定是否提交。

## 6. 本轮最终检查结论

| 检查项 | 结果 |
| --- | --- |
| 根路径首页（真实浏览器） | PASS：Chrome/Edge × 1366×768/1920×1080/390×844，首页矩阵全 PASS（详见 browser summary 与 HOME_PAGE_REPORT） |
| 17 个原始页面 | PASS：Chrome 54/54、Edge 54/54 页面×视口组合 PASS，1750 项断言全 PASS |
| 后端测试/打包 | PASS：622 项 0 失败 0 跳过；package 成功 |
| 前端测试/构建 | PASS：37 文件 681 项；build 成功 |
| 真实 MySQL 联调 | PASS：隔离实例、真实 JAR、真实 HTTP（593 次请求/365 次 SQL） |
| 数据清理 | PASS：功能库归种子基线、其余两库 0 行、开发库未触碰 |
| 受保护文件 | PASS：SHA-256 与开轮基线一致 |
| 待决策 | TC-37 Knife4j 在线调试（BLOCKED，需负责人决定是否补装依赖）；详见 Phase 13 最终验收报告 |
