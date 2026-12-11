# Phase 13.1 最终收尾与验证记录

- 执行时间：2026-12-11T22:55:31+08:00
- 执行范围：仅本机隔离临时环境（127.0.0.1:8080 最终 JAR、127.0.0.1:5173 Vite、127.0.0.1:3319 临时 MySQL 8.0.19）
- 开发库：`127.0.0.1:3306/cake_order_system` **本轮从未连接、未读取、未修改**；系统 MySQL80 服务未停止
- Git：本轮未执行任何写操作（add/commit/push/merge/reset/rebase/clean/checkout 均未执行）

## 1. 清理前六表行数（隔离临时库）

| 库 | sys_user/cake_merchant/cake_category/cake_product/cake_order/cake_order_item |
| --- | --- |
| `cake_order_system_phase13_1_test` | 2/1/4/8/0/0 |
| `cake_order_system_phase13_1_mysql_test` | 0/0/0/0/0/0 |
| `cake_order_system_phase13_1_perf` | 0/0/0/0/0/0 |

> 功能库应为种子基线 `2/1/4/8/0/0`；JUnit 与 perf 库应为 0 行。测试夹具均由各验收任务按记录 ID 精确清理，最终行数见上表。

## 2. 服务与实例停止

| 对象 | 结果 |
| --- | --- |
| 后端 8080（最终 JAR） | stopped pid=24668 (verified java + final jar command line) |
| Vite 5173 | stopped pid=20204 (verified node + vite command line) |
| 隔离 MySQL 3319 | stop-mysql-3319.ps1 exit=0 (shutdown + RemoveData) |
| TEMP 临时数据/凭据目录 | 已删除（路径校验通过） |

## 3. 端口最终状态

| 端口 | 状态 |
| --- | --- |
| 8080 | not listening |
| 8081 | not listening |
| 8082 | not listening |
| 5173 | not listening |
| 3319 | not listening |

## 4. 受保护文件 SHA-256（与基线对比）

| 文件 | 校验 |
| --- | --- |
| `第5组+肖琳+蛋糕店订单管理系统需求说明书.docx` | actual=6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7 expected=6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7 unchanged=True |
| `database\schema\01_create_tables.sql` | actual=CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902 expected=CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902 unchanged=True |
| `database\indexes\02_create_indexes.sql` | actual=0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667 expected=0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667 unchanged=True |
| `database\constraints\03_data_constraints.sql` | actual=5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4 expected=5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4 unchanged=True |
| `frontend\package-lock.json` | actual=AF9803E0FB863C0599367E905B701615F8C3E1641BA2B786F53E9B29EFEFABB0 expected=AF9803E0FB863C0599367E905B701615F8C3E1641BA2B786F53E9B29EFEFABB0 unchanged=True |

- **受保护文件（不改动项）全部不变：True**。`backend/pom.xml` 属本轮负责人授权修改项（Knife4j/springdoc 依赖），其最终 SHA-256 见闭环报告。
- 最终 JAR SHA-256：`99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`

## 5. Git 只读快照

- 分支：`main`；HEAD：`b2c12304b7a890b06e22268f1cddd738fd73c218`
- 工作区状态（只读 `git status -s` 快照）：

```
 M PROJECT_STATUS.md
 M README.md
 M TODO.md
 M backend/pom.xml
 M backend/src/main/java/com/cake/platform/config/AuthenticationConfiguration.java
 M backend/src/main/java/com/cake/platform/controller/admin/AdminController.java
 M backend/src/main/java/com/cake/platform/controller/auth/AuthController.java
 M backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java
 M backend/src/main/java/com/cake/platform/controller/catalog/PublicCatalogController.java
 M backend/src/main/java/com/cake/platform/controller/merchant/PublicMerchantController.java
 M backend/src/main/java/com/cake/platform/controller/order/AdminOrderController.java
 M backend/src/main/java/com/cake/platform/controller/order/CustomerOrderController.java
 M backend/src/main/java/com/cake/platform/controller/order/MerchantOrderController.java
 M backend/src/main/java/com/cake/platform/controller/stats/AdminStatisticsController.java
 M backend/src/main/java/com/cake/platform/controller/stats/MerchantStatisticsController.java
 M backend/src/main/java/com/cake/platform/controller/user/UserController.java
 M backend/src/main/resources/application-dev.yml
 M backend/src/main/resources/application-prod.yml
 M backend/src/main/resources/application.yml
 M docs/plan/PHASE_PLAN.md
 M docs/requirements/TRACEABILITY_MATRIX.md
 M frontend/src/application.test.js
 M frontend/src/router/index.js
 M frontend/vite.config.js
?? backend/src/main/java/com/cake/platform/docs/
?? backend/src/test/java/com/cake/platform/docs/
?? frontend/src/shop/final-browser-acceptance.mjs
?? frontend/src/shop/knife4j-acceptance.mjs
?? frontend/src/shop/phase13-acceptance.mjs
?? frontend/src/views/shop/HomeView.test.js
?? frontend/src/views/shop/HomeView.vue
?? reports/FINAL_REMAINING_SCOPE_AUDIT.md
?? reports/HOME_PAGE_REPORT.md
?? reports/PHASE_13_1_KNIFE4J_REPORT.md
?? reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md
?? reports/PHASE_13_FINAL_CLOSURE_REPORT.md
?? reports/final-acceptance-evidence/
?? reports/phase13_1-evidence/
```

- 本轮未执行任何 Git 写操作；上一轮与本轮全部未提交成果保持原状。

## 6. 结论

- 隔离验收环境已收尾：服务停止、端口关闭、临时库数据按任务清理、TEMP 数据与临时凭据删除。
- 受保护文件与开发库未被修改；课程项目验收结论见 `reports/PHASE_13_FINAL_CLOSURE_REPORT.md`。
- 正式生产环境未部署：本轮仅完成课程项目验收，不得表述为“已部署生产”。
