# Phase 13 综合收尾最终验收报告（2026-12-11）

- 报告类型：Phase 13 系统联调、测试与最终交付（完整验收）
- 编写成员：docs（共享任务板 task-6）；验收执行：Lead、home-dev（task-1）、auditor（task-2）、acceptance（task-3）、browser（task-4）、perf（task-5）
- 项目目录：`D:\study\cake`；代码基线：分支 `main`，HEAD `b2c12304b7a890b06e22268f1cddd738fd73c218`
- 证据冻结时点（2026-12-11，+08:00）：后端回归 20:39、首页证据 20:49、性能 20:50、TC 真实 HTTP 21:02、浏览器矩阵 21:09、Lead 最终数据清理 21:10
- **最终结论：`PARTIAL`（TC-01～46 合并口径 45 PASS / 0 FAIL / 1 BLOCKED；唯一阻塞为 TC-37 的 Knife4j/OpenAPI 在线调试子项；需负责人决策，详见 §12、§15）**

> 证据口径：本报告严格区分**本轮真实执行证据（R）**与**历史阶段证据（H）**。历史报告的测试数字仅注明来源作旁证，不当作本轮结果；未执行或无法执行的项目一律写“未执行/BLOCKED”，不写 PASS。

---

## 1. 摘要与结论

### 1.1 总体结论

**本轮综合收尾完成度：功能、接口、页面、性能与数据库收尾均取得本轮真实证据；因 TC-37 的 Knife4j/OpenAPI 在线调试无法执行，最终系统验收结论为 `PARTIAL`，不能写全 PASS。**

| 验收维度 | 本轮结果 | 依据 |
| --- | --- | --- |
| 20 项功能 / 45 个 API | 45/45 API 有真实成功调用与权限/错误码断言；TC 覆盖 20 项功能 | `acceptance/api-coverage.json`、`acceptance/tc-matrix.json` |
| TC-01～46 | **45 PASS / 0 FAIL / 1 BLOCKED**（acceptance 原始 43 PASS/0 FAIL/3 BLOCKED；TC-34 由 1 万订单性能补齐、TC-36 由浏览器矩阵补齐，合并为 PASS；TC-37 保留 BLOCKED） | §9 逐项矩阵 |
| 17 个原始页面 + 新增首页 | Chrome 158 + Edge 158 × 3 尺寸 × 18 页面：**108/108 格 PASS**（Chrome 877 项、Edge 873 项检查）、224 张截图、0 未捕获异常/0 console.error | `browser/summary.md` |
| NFR-01 1 万订单性能 | 26 场景 × 5 轮 = **130/130 轮 ≤2000 ms**，最大 **147.507 ms**；10,000 订单 / 25,000 明细 / 2 商家 | `performance/summary.md` |
| 后端全量测试（含真实 MySQL） | **622 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS** | `backend-mysql/mvn-test-mysql.log` |
| 前端全量测试与构建 | **37 文件 681 项通过**；生产 build 成功（built in 7.65 s，保留既有 >500 kB chunk 提示） | `home/logs/full-test.log`、`home/logs/build.log` |
| 首页专项 | 真实 Chrome 三尺寸 **138 项检查、16 张截图 PASS**；根路径 `/` 不再空白 | `home/README.md`、`HOME_PAGE_REPORT.md` |
| 数据库隔离与收尾 | 仅 3319 临时实例三库；开发库 3306 **从未连接/修改**；最终功能库六表 **2/1/4/8/0/0**，JUnit/性能库 0 行；8080/5173/3319/8082 已停止 | `environment/final-cleanup.md` |
| Git | 本轮无任何 Git 写操作；受保护文件 SHA-256 与基线一致 | §14 |

### 1.2 为什么是 PARTIAL

唯一阻塞点为 **TC-37 的“Knife4j/OpenAPI 在线调试 45 项接口”子项**：`backend/pom.xml` 未包含 springdoc/knife4j 依赖，`/doc.html`、`/v3/api-docs` 不可用；原始需求 8.1(4) 的接口在线调试交付物缺失。该依赖属受保护文件，本轮未自行修改 pom，需负责人决策：

1. **方案 A**：授权补装 springdoc/knife4j（修改 `backend/pom.xml`）→ 重打 JAR → 重跑后端回归与 Knife4j 在线调试，再复核 TC-37；
2. **方案 B**：明确接受为已知交付缺口，在最终交付说明中单列，不把 TC-37 写为 PASS。

除该子项外，TC-01～46 无 FAIL、45/45 API 真实覆盖、18 页双浏览器矩阵全部 PASS、1 万订单性能达标。

### 1.3 已接受政策与已知边界（不影响本轮 TC 判定）

- **ACCEPTED-POLICY-01（负责人 2026-12-11 确认）**：不需要大陆手机号校验；后端保持原实现，非法手机号由数据库 `ck_order_phone` CHECK 拒绝并返回 HTTP 500/50001，整单回滚；不记缺陷、不要求修复。
- **REQ-Q04**：同一支付同时满足“已超时”与“店铺停用/商家账号禁用”时，超时优先返回 40908。
- **DEC-01 与长期库存容量不足**：已接受为已知业务边界（整单事务回滚，不新增库存流水），长期处置未解决、不阻断本轮。
- 其它已知边界：offset 分页非原子、3 秒轮询非强实时、>500 kB chunk 提示、无商家账号启停 API（需求歧义 KN-04）、生产部署/证书未执行。详见 §12。

---

## 2. 授权、基线与环境

### 2.1 本轮授权范围

负责人本轮授权综合收尾：**首页开发、既有页面缺陷修复、Phase 10/11/12 真实验收、完整 Phase 13、文档与最终交付**。禁止项按 AGENTS.md 与任务板执行：不修改原始需求 DOCX、`database/` 下 SQL、`backend/pom.xml`、`frontend/package-lock.json`、历史 `reports/PHASE_*.md`；不写明文密码/JWT/数据库凭据；不执行 Git 写操作；不把未执行项写成 PASS。

### 2.2 代码与受保护文件基线

| 项目 | 值 |
| --- | --- |
| 工作目录 / 分支 | `D:\study\cake` / `main`（`## main...origin/main`） |
| HEAD | `b2c12304b7a890b06e22268f1cddd738fd73c218`（merge: integrate Phase 12 and Phase 13） |
| Git 写操作 | 本轮全程无 add/commit/push/merge/reset/rebase/checkout |
| 受保护文件复核 | 收尾时重新计算 SHA-256，与 `environment/environment-baseline.md` §7 完全一致（下表） |

| 受保护文件 | SHA-256（本轮开始 = 收尾） |
| --- | --- |
| `第5组+肖琳+蛋糕店订单管理系统需求说明书.docx` | `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7` |
| `database/schema/01_create_tables.sql` | `CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902` |
| `database/indexes/02_create_indexes.sql` | `0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667` |
| `database/constraints/03_data_constraints.sql` | `5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4` |
| `frontend/package-lock.json` | `AF9803E0FB863C0599367E905B701615F8C3E1641BA2B786F53E9B29EFEFABB0` |
| `backend/pom.xml` | `371E047F0B7856996C05A5F871CA60ECDC26F77B60D5FC637E92419EE1C6AF93` |

### 2.3 运行时环境

| 组件 | 本轮实际值 |
| --- | --- |
| Node.js / npm | v24.20.0 / 11.19.0（ENV-01 基线） |
| JDK | 18.0.2.1（`D:\study\jdk18`，进程内设置 JAVA_HOME，未改系统环境变量） |
| MySQL | 8.0.19，隔离临时实例 `127.0.0.1:3319`（开发库 `127.0.0.1:3306/cake_order_system` 未连接、未修改） |
| Spring Boot | 3.5.16（后端真实 JAR `backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，34,035,932 字节；验收运行 JAR SHA-256 `F4E9FFE7E168489531BA1435FAC6D73C7CE53A21DA4581A2C797D767345B2ABD`；收尾 `mvnw package` 重建后 SHA-256 `BD9F197A635DE3A0BDEFB093F578FED0BA1E2A420AF7431BCCD6AAB550CE48A7`，两次构建源码相同） |
| 后端 / 前端服务 | 真实 JAR `http://127.0.0.1:8080`（dev profile，DB 指向 3319 功能库）；Vite dev `http://127.0.0.1:5173`（`/api` 代理 8080） |
| 浏览器 | Chrome 158.0.8127.108；Edge 158.0.4370.61（均 `--headless=new`，真实 CDP 驱动，无 puppeteer） |
| 操作系统 | Windows 11 专业工作站版 10.0.26200；Asia/Shanghai +08:00 |
| 前端依赖恢复 | 入场 `frontend/node_modules` 不完整（缺可执行 `.bin`），在 `frontend` 执行 `npm.cmd ci` 按锁文件恢复，未升级依赖 |

---

## 3. 首页设计与功能（本轮新增补充页面）

首页是本轮负责人明确要求新增的**补充页面**，不在原需求 17 页编号内（**不改写为 UI-18，不改变原“17 页”验收口径**），进入本轮 18 页浏览器矩阵。完整实现与证据见[首页报告](HOME_PAGE_REPORT.md)与 `reports/final-acceptance-evidence/home/README.md`。

### 3.1 设计与实现要点

| 维度 | 实现 |
| --- | --- |
| 视觉体系 | 沿用既有奶油白/浅米色背景 + 莓红 `#a34a4f` 强调 + 深棕文字；复用 `frontend/src/styles/tokens.css`、`foundation.css` 的 `--cake-*` 变量与公共组件；仅 `HomeView.vue` 组件内 scoped 样式，未新增样式文件/设计系统/依赖 |
| 图片与内容 | 仅复用项目既有真实蛋糕图 `frontend/public/images/cake-01/02/03.png`；服务介绍只写真实能力，无优惠/销量/评分/用户量等虚构数据 |
| 响应式 | 桌面双栏 Banner + 单列内容区；≤980px 折叠导航（`aria-controls`/`aria-expanded`、Escape 收起并归还焦点、路由切换自动收起）；390×844 单列、无横向溢出 |
| 数据与 API | 仅调用既有公开接口 **API-33 `GET /api/merchants`**（店铺展示 page/size，搜索 keyword），未新增/修改任何后端接口，未使用 Mock 作为正式数据 |
| 技术 | Vue 3 `script setup` + Composition API；复用 Axios 封装、Pinia auth、`useSignOut`、`MerchantCard`/`LoadingState`/`EmptyState`/`ErrorState`/`Card`/`Button` |

### 3.2 六个功能模块

| 模块 | 功能 |
| --- | --- |
| A 顶部导航 | Logo「糕」+ 平台名；首页、商家列表；「我的订单」仅 CUSTOMER；「平台管理」仅 ADMIN；「商家中心」仅 MERCHANT；「个人中心」仅登录后；匿名显示登录/注册；登录后显示头像首字、昵称、角色、退出登录（复用 `useSignOut`，含失败提示）；移动端折叠菜单 |
| B 主视觉 Banner | 主标题「把每一份甜蜜，送到重要的人身边」、副标题「发现心仪的蛋糕店，挑选喜欢的口味，让每一个重要时刻都值得庆祝。」；主按钮「浏览蛋糕店」→ `/merchants`；次按钮「我的订单」仅 CUSTOMER 显示 → `/orders/mine`；真实蛋糕主图 + 叠层装饰 |
| C 平台服务 | 四项真实能力：多家蛋糕店选择、多种蛋糕规格、配送和到店自提、订单进度查询 |
| D 店铺展示 | 真实调用 API-33（page=1,size=3），最多 3 家启用店铺，复用 `MerchantCard`；加载/空/错误重试四态齐全；「查看更多店铺」→ `/merchants` |
| E 店铺搜索 | 复用 API-33 `keyword`（size=6）；本地校验（空白/超 60 字符不发请求）、清空、无结果提示、错误按原关键词重试、请求序号竞争保护；完整列表入口 |
| F 页脚 | 平台名、真实服务说明、商家列表/登录/注册/我的订单（按角色）/个人中心、`© 2026 蛋糕店订单管理系统`；无虚假社交链接 |

### 3.3 权限与路由保留

- `/` → `HomeView`，匿名与 ADMIN/MERCHANT/CUSTOMER 均可访问；受保护路由守卫仍以**服务器当前账号**校验：匿名访问 `/orders/mine`、`/checkout`、`/admin/*`、`/merchant/*`、`/profile` 仍重定向 `/login?redirect=...`；角色不符仍退回 `/?notice=<role>-forbidden`。
- 原 `?notice=` 9 条权限异常文案迁入 HomeView 顶部以 `role="alert"` 渲染（`admin-login/admin-forbidden/admin-unavailable/merchant-*/customer-*`），行为与文案保持不变；原 22 条路由与全部守卫逻辑零改动。
- 唯一必要兼容处理：店铺展示接口在首屏渲染后的下一个任务（`setTimeout 0` + 卸载清理）请求，以兼容 7 个历史守卫测试“越权退回 `/` 后仅允许 `/users/me`”的严格断言；不改历史测试文件。

### 3.4 首页测试与浏览器专项

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 首页单元/集成测试 | `HomeView.test.js` 19 项：匿名/三角色导航、Banner 按钮权限、店铺加载/空/错误重试、搜索校验/清空/无结果/请求竞争、9 条 notice、退出成功/失败、根路由与既有守卫回归 | `frontend/src/views/shop/HomeView.test.js` |
| 前端全量 | 37 文件 681 项通过（入场 36 文件 662 项，净增 19 项） | `home/logs/full-test.log` |
| 生产构建 | 成功，built in 7.65s（保留既有 chunk 提示） | `home/logs/build.log` |
| 真实浏览器专项 | Chrome 158 headless 三尺寸 + 三种登录角色：**138 项检查全部 PASS、16 张截图**；真实店铺「奶油星球」渲染、`GET /api/merchants → 200`、3 张蛋糕图 `naturalWidth>0`、三尺寸 `overflowX=0`、0 console error；390 菜单展开/Escape 收起；`?notice=admin-forbidden` 提示展示 | `home/home-checks.json`、`home/README.md`、16 张 PNG |

---

## 4. 页面与路由修改清单

### 4.1 本轮实际修改的路由/页面文件

| 文件 | 类型 | 修改内容 |
| --- | --- | --- |
| `frontend/src/router/index.js` | 修改 | `/` 路由组件由空白 `FoundationOutlet` 改为 `HomeView`；删除迁入首页的 9 条 notice 文案表与空出口组件；其余 22 条路由、`?notice=` 跳转键、cart/角色/认证守卫全部保持不变 |
| `frontend/src/views/shop/HomeView.vue` | 新增 | 顾客端首页 A–F 六模块与 scoped 样式（详见 §3） |
| `frontend/src/views/shop/HomeView.test.js` | 新增 | 19 项首页测试 |
| `frontend/src/application.test.js` | 最小修改 | 唯一过期断言「根路径 `textContent` 为空」改为「根路径渲染 HomeView 首页」；其余 4 项测试未动；仅在该项内用空店铺响应隔离网络（Lead 明确授权） |
| `frontend/vite.config.js` | 修改（环境修复） | 新增 `server.watch.ignored` 忽略写工具临时目录/文件，避免 Windows 下 Vite 文件监听 EBUSY 崩溃影响页面验收；非业务逻辑 |

除以上文件外，**未修改任何既有业务页面 View、后端 Java、SQL/DDL、依赖清单或历史报告**。

### 4.2 本轮“既有页面缺陷修复”核查结论

- 本轮 TC 真实 HTTP 验收 **0 FAIL**（`acceptance/defects.json` 产品缺陷列表为空），Chrome/Edge 矩阵最终 **0 FAIL**，未发现需要修改既有业务页面或后端的产品缺陷。
- 期间出现的唯一一次页面级 FAIL 是**本轮新增浏览器验收脚本自身的问题**：首轮运行在 1920×1080 与 390×844 的 `/orders/mine` 因脚本跨视口复用订单后未执行 `spaPush('/orders/mine')` 而等待超时（失败截图停留在 `/checkout`），**不是产品页面/功能缺陷**。修复脚本后单独重跑 Chrome+Edge 共 8 个“页面×视口”组合全部 PASS（各 19 项检查），过程记录见 `browser/summary.md`“脚本自身问题修复与重跑记录”。
- Phase 13 补充分项历史上修复的“本次提交订单旧快照覆盖列表新状态导致无状态提醒”属**历史已修复项**（H，见 `reports/PHASE_13_REPORT.md`），本轮仅复核其行为，不重复记为本轮修复。

### 4.3 本轮浏览器验收覆盖的 18 个页面（17 原始页 + 新增首页）

| # | 页面 | 路由 | 主要角色 |
| --- | --- | --- | --- |
| 1 | 登录 | `/login` | 匿名 |
| 2 | 注册 | `/register` | 匿名 |
| 3 | 商家列表 | `/merchants` | 匿名/CUSTOMER |
| 4 | 商家详情 | `/merchants/1` | 匿名/CUSTOMER |
| 5 | 店铺商品 | `/shop/1` | 匿名/CUSTOMER |
| 6 | 商品详情 | `/shop/products/{id}` | 匿名/CUSTOMER |
| 7 | 确认订单 | `/checkout` | CUSTOMER |
| 8 | 我的订单 | `/orders/mine` | CUSTOMER |
| 9 | 个人中心 | `/profile` | 三角色 |
| 10 | 商家商品管理 | `/merchant/products` | MERCHANT |
| 11 | 商家分类管理 | `/merchant/categories` | MERCHANT |
| 12 | 商家订单管理 | `/merchant/orders` | MERCHANT |
| 13 | 商家数据统计 | `/merchant/dashboard` | MERCHANT |
| 14 | 平台商家管理 | `/admin/merchants` | ADMIN |
| 15 | 平台用户管理 | `/admin/users` | ADMIN |
| 16 | 平台订单 | `/admin/orders` | ADMIN |
| 17 | 平台统计 | `/admin/dashboard` | ADMIN |
| 18 | 顾客端首页（本轮新增补充页面） | `/` | 匿名 + 三角色 |

---

## 5. API 对应关系（45 项与首页所用 API-33）

本轮真实 HTTP 对 API-01～API-45 全部 45 项取得真实成功调用，并覆盖 401/403/404/409/500 与业务码 40001/40102/40302/40401/40402/40404/409xx/50001 等断言；合计 593 次 HTTP 请求（Authorization 与密码已脱敏）。明细见 `reports/final-acceptance-evidence/acceptance/api-coverage.json` 与 `http-log.jsonl`。

| API | 方法 | 路径 | 调用/2xx | 状态码覆盖 | 业务码覆盖 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| API-01 | POST | /api/auth/login | 30/20 | 200,401,403,423 | 200,40101,40301,42301 | PASS |
| API-02 | GET | /api/products | 9/5 | 200,400,404 | 200,40001,40404 | PASS |
| API-03 | POST | /api/merchant/products | 44/35 | 201,400,403,404 | 200,40001,40302,40403 | PASS |
| API-04 | PUT | /api/merchant/products/{id} | 10/4 | 200,403,404 | 200,40302,40401,40403 | PASS |
| API-05 | DELETE | /api/merchant/products/{id} | 5/2 | 200,404,409 | 200,40401,40910 | PASS |
| API-06 | POST | /api/orders | 82/50 | 200,201,400,403,404,409,500 | 200,40001,40302,40401,40902,40903,40907,40915,50001 | PASS |
| API-07 | GET | /api/merchant/orders | 20/11 | 200,400,401,403 | 200,40001,40102,40302 | PASS |
| API-08 | PATCH | /api/merchant/orders/{id}/status | 54/40 | 200,400,403,404,409 | 200,40001,40302,40402,40906 | PASS |
| API-09 | GET | /api/merchant/stats/sales | 15/8 | 200,400,403 | 200,40001,40302 | PASS |
| API-10 | POST | /api/auth/register | 17/9 | 201,400,403,409 | 200,40001,40302,40901 | PASS |
| API-11 | POST | /api/auth/logout | 1/1 | 200 | 200 | PASS |
| API-12 | GET | /api/users/me | 15/3 | 200,401,403 | 200,40102,40301 | PASS |
| API-13 | PATCH | /api/users/me | 6/2 | 200,400,403 | 200,40001,40302 | PASS |
| API-14 | PATCH | /api/users/me/password | 3/1 | 200,400,401 | 200,40001,40101 | PASS |
| API-15 | GET | /api/products/{id} | 7/2 | 200,400,404 | 200,40001,40401,40404 | PASS |
| API-16 | GET | /api/categories | 4/2 | 200,400,404 | 200,40001,40404 | PASS |
| API-17 | GET | /api/merchant/products | 4/1 | 200,403 | 200,40302 | PASS |
| API-18 | GET | /api/merchant/products/{id} | 2/1 | 200,404 | 200,40401 | PASS |
| API-19 | GET | /api/merchant/categories | 5/3 | 200,400,403 | 200,40001,40302 | PASS |
| API-20 | POST | /api/merchant/categories | 8/7 | 201,409 | 200,40901 | PASS |
| API-21 | PUT | /api/merchant/categories/{id} | 3/1 | 200,404,409 | 200,40403,40901 | PASS |
| API-22 | DELETE | /api/merchant/categories/{id} | 4/1 | 200,404,409 | 200,40403,40909 | PASS |
| API-23 | GET | /api/orders | 6/4 | 200,403 | 200,40302 | PASS |
| API-24 | GET | /api/orders/{id} | 9/7 | 200,404 | 200,40402 | PASS |
| API-25 | POST | /api/orders/{id}/payment | 36/24 | 200,400,401,404,409 | 200,40001,40102,40402,40904,40906,40908,40914,40915 | PASS |
| API-26 | POST | /api/orders/{id}/cancel | 11/5 | 200,400,404,409 | 200,40001,40402,40905,40906 | PASS |
| API-27 | GET | /api/merchant/orders/{id} | 4/1 | 200,400,404 | 200,40001,40402 | PASS |
| API-28 | POST | /api/merchant/orders/{id}/cancel | 14/4 | 200,403,404,409,500 | 200,40302,40402,40905,40906,50001 | PASS |
| API-29 | PATCH | /api/merchant/products/{id}/stock | 12/2 | 200,400,403,404,409 | 200,40001,40302,40401,40911 | PASS |
| API-30 | PATCH | /api/merchant/products/{id}/status | 34/32 | 200,404,409 | 200,40401,40913 | PASS |
| API-31 | PATCH | /api/merchant/categories/{id}/status | 5/2 | 200,403,404,409 | 200,40302,40403,40909 | PASS |
| API-32 | GET | /api/merchant/stats/hot-products | 4/4 | 200 | 200 | PASS |
| API-33 | GET | /api/merchants | 11/10 | 200,400 | 200,40001 | PASS |
| API-34 | GET | /api/merchants/{id} | 10/6 | 200,400,404 | 200,40001,40404 | PASS |
| API-35 | GET | /api/admin/merchants | 6/2 | 200,400,403 | 200,40001,40302 | PASS |
| API-36 | POST | /api/admin/merchants | 9/3 | 201,400,403,409,500 | 200,40001,40302,40901,50001 | PASS |
| API-37 | PUT | /api/admin/merchants/{id} | 6/4 | 200,403,404 | 200,40302,40404 | PASS |
| API-38 | PATCH | /api/admin/merchants/{id}/status | 6/5 | 200,403 | 200,40302 | PASS |
| API-39 | GET | /api/admin/users | 11/4 | 200,400,401,403 | 200,40001,40102,40302 | PASS |
| API-40 | PATCH | /api/admin/users/{id}/status | 8/4 | 200,403,404 | 200,40302,40405 | PASS |
| API-41 | POST | /api/merchant/orders/{id}/accept | 21/16 | 200,403,404,409 | 200,40302,40402,40906 | PASS |
| API-42 | GET | /api/admin/orders | 9/8 | 200,403 | 200,40302 | PASS |
| API-43 | GET | /api/admin/orders/{id} | 4/3 | 200,404 | 200,40402 | PASS |
| API-44 | GET | /api/admin/stats/sales | 5/4 | 200,403 | 200,40302 | PASS |
| API-45 | GET | /api/admin/stats/hot-products | 3/3 | 200 | 200 | PASS |

**首页所用 API**：仅 **API-33 `GET /api/merchants`**（店铺展示 + keyword 搜索）；首页未新增或修改后端接口、未使用管理员接口替代公开接口，后端契约零变更。

---

## 6. 前后端文件修改清单（含未改后端说明）

### 6.1 前端源码

| 类型 | 文件 | 说明 |
| --- | --- | --- |
| 新增 | `frontend/src/views/shop/HomeView.vue` | 顾客端首页全部模块与 scoped 样式 |
| 新增 | `frontend/src/views/shop/HomeView.test.js` | 19 项首页测试 |
| 修改 | `frontend/src/router/index.js` | `/` 改为 HomeView；notices 表迁入首页；其余路由/守卫零改动 |
| 修改 | `frontend/src/application.test.js` | 唯一过期断言更新（最小 diff） |
| 修改 | `frontend/vite.config.js` | `server.watch.ignored` 环境级修复 |
| 新增（验收脚本） | `frontend/src/shop/phase13-acceptance.mjs` | TC-01～46 真实 HTTP 验收脚本（acceptance 成员，无新依赖） |
| 新增（验收脚本） | `frontend/src/shop/final-browser-acceptance.mjs` | Chrome/Edge CDP 浏览器验收脚本（browser 成员，无 puppeteer 依赖） |

说明：`frontend/package.json`、`frontend/package-lock.json` 未修改；`npm.cmd ci` 仅按锁文件恢复入场缺失的 `node_modules`（不入库）。既有 17 页业务 View 未修改。

### 6.2 后端

**后端源码本轮无最终修改**（`git status` 无 `backend/` 文件变更；`backend/pom.xml` SHA-256 不变）。说明：

- 曾提出对下单 phone DTO 增加大陆手机号校验，因负责人明确 **“不需要大陆手机号校验”（ACCEPTED-POLICY-01）** 已完全撤销，保持原契约（仅文本长度校验，非法手机号由 DB `ck_order_phone` 拒绝返回 500/50001）。
- 后端仅重新执行测试与构建（`backend/target/` 为生成物目录，gitignored），未改业务代码、配置、SQL/DDL 或依赖。

### 6.3 文档与报告

| 类型 | 文件 | 说明 |
| --- | --- | --- |
| 新增 | `reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md` | 本报告（最终验收） |
| 新增 | `reports/HOME_PAGE_REPORT.md` | 首页开发与根路径修复报告（Lead 编写） |
| 新增 | `reports/FINAL_REMAINING_SCOPE_AUDIT.md` | 全项目遗留范围审计与补测清单（auditor 编写） |
| 更新 | `README.md` | 当前状态、首页入口、三库隔离测试、本轮测试结果与报告链接 |
| 更新 | `PROJECT_STATUS.md` | 新增 Phase 13 完整验收章节（保留历史章节原文） |
| 更新 | `TODO.md` | 关闭本轮完成项，明确 Knife4j 决策与剩余边界 |
| 更新 | `docs/requirements/TRACEABILITY_MATRIX.md` | 首页（补充页面）与 Phase 13 验收结果、TC-01～46 本轮状态 |
| 更新 | `docs/plan/PHASE_PLAN.md` | Phase 13 本轮实际执行、交付与 PARTIAL/待决策结论 |
| 新增证据 | `reports/final-acceptance-evidence/**` | environment / backend-mysql / acceptance / performance / browser / home 六类证据 |

受保护文件（原始 DOCX、`database/**` SQL、`backend/pom.xml`、`frontend/package-lock.json`）与历史 `reports/PHASE_*.md` 均未修改。

---

## 7. 数据库操作记录

### 7.1 隔离实例与三库初始化

为避免触碰负责人开发数据，本轮全程使用本机既有 MySQL 8.0.19 启动的**独立临时实例 `127.0.0.1:3319`**（独立 datadir、`--skip-log-bin`、`mysqlx=OFF`、时区 `+08:00`）；**开发库 `127.0.0.1:3306/cake_order_system` 本轮未连接、未修改**。三库均由项目 `database/schema/01_create_tables.sql`、`database/indexes/02_create_indexes.sql`、`database/constraints/03_data_constraints.sql` 初始化（初始化脚本仅在内存替换 `__CAKE_DB_COLLATION__`，**原始 SQL 文件未修改**），六表 74 列校验通过。

| 库名 | 用途 | 初始化后数据 |
| --- | --- | --- |
| `cake_order_system_phase13_test` | TC-01～46 真实 HTTP、Chrome/Edge 浏览器、首页专项、手工冒烟 | 六表；演示种子「奶油星球」1 商家/4 分类/8 商品 + ADMIN/MERCHANT 账号（2 用户/1 商家/4 分类/8 商品/0 订单/0 明细） |
| `cake_order_system_phase13_mysql_test` | 后端 JUnit 真实 MySQL 套件 | 六表空库 |
| `cake_order_system_phase13_perf` | 1 万订单性能测试（独立 8082 后端） | 六表空库 |

### 7.2 种子与测试账号

- 功能库种子：商家「奶油星球」（merchantId=1，4 分类、8 商品）、ADMIN（13800000000）与 MERCHANT（13900000001）账号；ADMIN 直接写入隔离库（项目无 ADMIN 创建 API）。
- CUSTOMER 与第二商家等夹具均由各成员通过真实注册/平台 API 或真实浏览器 UI 创建，手机号使用本轮唯一号段（1393/1394/1395 等）。
- 明文密码、JWT 密钥、数据库凭据只存在于进程/临时 env 文件，**未写入源码、配置、报告或证据文件**；证据仅保留手机号后四位与角色。

### 7.3 夹具创建与清理（TC 真实 HTTP）

- 登记创建（`acceptance/fixtures.json`）：用户 12、商家 3、分类 6、商品 35、订单 41、requestId 75。
- 清理（`acceptance/cleanup-report.json`）：按本轮唯一 ID/归属精确删除（先明细后主表，FK 顺序）；本轮订单 ID 清单 48 个（含脚本重试/补充创建记录），删除后 `ourUsers/ourMerchants/ourProducts/ourOrders` 残留均为 0。
- 清理时六表总行数差异说明：其他成员并发验收（浏览器/首页）期间仍在写入，功能库总量相对运行开始快照存在差异（orders/items 各 +1），未删除他人数据，属并行验收的已知现象；最终由 Lead 统一收尾。

### 7.4 1 万订单性能库清理

性能库 `cake_order_system_phase13_perf`：按批次前缀 `P13B1` + 固定 ID 段精确删除 `cake_order_item` 25,000 → `cake_order` 10,000 → `cake_product` 32 → `cake_category` 8 → `cake_merchant` 2 → `sys_user` 6；清理后六表全部 0 行；独立 8082 后端已停止（PID 30000，端口不再监听）；未访问 3306、未操作 8080 功能库。证据：`performance/cleanup.md`、`performance/logs/cleanup-run.txt`。

### 7.5 最终清理与六表核对（Lead，21:10 实查）

Lead 在全部验收成员完成后对功能库执行最终清理（仅删除本轮非种子夹具并恢复种子行基线），**清理前六表 10/2/5/9/10/10，清理后六表 = 2/1/4/8/0/0**，与种子基线完全一致：8 个商品库存恢复种子值、两个种子账号 `token_version=0`；`cake_order_system_phase13_mysql_test` 与 `cake_order_system_phase13_perf` 六表合计均为 0 行。完整清理 SQL、清理前后 ID 清单与种子复核见 `reports/final-acceptance-evidence/environment/final-cleanup.md`。

| 库 | 最终六表行数 | 结果 |
| --- | --- | --- |
| `cake_order_system_phase13_test` | 2 / 1 / 4 / 8 / 0 / 0 | 与种子基线一致 |
| `cake_order_system_phase13_mysql_test` | 0（六表合计） | JUnit 套件自清理 |
| `cake_order_system_phase13_perf` | 0（六表合计） | 性能批次清理 |

### 7.6 数据库安全声明

- 本轮未连接、未查询、未修改 `127.0.0.1:3306` 上的 `cake_order_system` 开发库，也未操作其他用户库；
- 未对原始 SQL/DDL 文件做任何修改（SHA-256 与基线一致）；TC-37 仅在隔离实例内新建临时 schema 完成六表 DDL 重建验证，验证后已删除该临时 schema；
- 未新增核心表、未新增业务表或报表/库存流水表；
- 隔离临时 mysqld（3319）与临时数据目录在收尾后停止并清理，不影响本机 MySQL80（3306）服务与开发数据；
- 服务收尾：后端真实 JAR 8080、Vite 5173、隔离 MySQL 3319、性能 8082 均已停止；本机 MySQL80（3306）保持原状。

---

## 8. 测试结果

### 8.1 后端回归（本轮真实执行）

| 项目 | 内容 |
| --- | --- |
| 命令 | `backend` 目录，进程内 `JAVA_HOME=D:\study\jdk18`、`CAKE_MYSQL_TEST_ENABLED=true`、`DB_TEST_NAME=cake_order_system_phase13_mysql_test`，执行 `.\mvnw.cmd -B test` |
| 结果 | **Tests run: 622, Failures: 0, Errors: 0, Skipped: 0；BUILD SUCCESS**（2026-12-11T20:39:18） |
| 说明 | 622 项包含 JUnit 真实 MySQL 套件（隔离库）与单元/契约测试，不跳测试；与历史报告数字不累加；后端源码本轮无最终修改 |
| 证据 | `reports/final-acceptance-evidence/backend-mysql/mvn-test-mysql.log`（295,192 字节） |

### 8.2 前端全量测试与构建（本轮真实执行）

| 项目 | 内容 |
| --- | --- |
| 命令 | `frontend` 目录：`npm.cmd ci` 恢复依赖后 `npm.cmd test`、`npm.cmd run build`（Node 24.20.0） |
| 测试结果 | **Test Files 37 passed (37)；Tests 681 passed (681)**（入场 36 文件 662 项，净增首页 19 项） |
| 构建结果 | **成功，built in 7.65s**；保留既有 >500 kB chunk 提示（`ChartContainer` 569.95 kB、`index` 1,299.19 kB），非本轮新增错误 |
| 证据 | `reports/final-acceptance-evidence/home/logs/full-test.log`、`build.log` |

### 8.3 TC 真实 HTTP 验收（acceptance，本轮真实执行）

| 指标 | 数值 |
| --- | --- |
| 执行方式 | `node frontend/src/shop/phase13-acceptance.mjs`；真实 JAR 8080 + 隔离 3319 功能库，无 Mock |
| TC 总数 / 状态 | 46 项：**PASS 43 / FAIL 0 / BLOCKED 3**（TC-34、TC-36、TC-37） |
| 步骤统计 | 步骤 PASS 125 / FAIL 0 / BLOCKED 3 |
| 真实请求 | **HTTP 593 次、SQL 365 次** |
| API 覆盖 | **45/45** |
| 合并后口径 | TC-34 由性能专项、TC-36 由浏览器专项补齐 → **45 PASS / 0 FAIL / 1 BLOCKED（TC-37）** |
| 证据 | `acceptance/run-summary.md`、`acceptance/tc-matrix.json`、`api-coverage.json`、`http-log.jsonl`、`sql-ops.jsonl`、`fixtures.json`、`cleanup-report.json`、`defects.json`、`raw-run.log` |

### 8.4 性能（perf，本轮真实执行）

1 万订单隔离环境（`performance/summary.md`）：26 个固定场景 × 每场景 2 轮 warmup + 5 轮计时 = **130/130 轮 ≤2000 ms 且响应断言全部通过**，单轮最大 **147.507 ms**（约阈值的 7.4%）。详见 §10。

### 8.5 浏览器（browser，本轮真实执行）

真实 Chrome 158 + Edge 158 × 1366×768 / 1920×1080 / 390×844 × 18 页面：**108/108 格 PASS**（Chrome 54/54、877 项检查；Edge 54/54、873 项检查），224 张截图，0 未捕获异常、0 console.error、0 console.warning；UI-03 3 秒自动刷新实测 Chrome 1216 ms / Edge 1387 ms。详见 §11。

### 8.6 首页专项（home，本轮真实执行）

Chrome 158 headless 三尺寸 + ADMIN/MERCHANT/CUSTOMER 三种登录角色：**138 项检查全部 PASS、16 张截图、0 console error**；真实店铺数据、真实图片、无横向溢出、移动端菜单交互与权限提示均验证。详见 §3.4。

---

## 9. TC-01～46 完整验收矩阵

> 状态为本轮真实执行结果；证据路径相对 `reports/final-acceptance-evidence/`。步骤列 “P/F/B” 为 acceptance 原始步骤 PASS/FAIL/BLOCKED 数；TC-34、TC-36、TC-37 为专项合并/阻塞说明。

| TC | 场景（原文） | 本轮状态 | 步骤(P/F/B) | 耗时(ms) | 证据 / 说明 |
| --- | --- | --- | --- | --- | --- |
| TC-01 | 顾客注册与注册契约 | PASS | 2/0/0 | 276 | `acceptance/tc-matrix.json`（TC-01）、`run-summary.md` §2 |
| TC-02 | 公开注册提权拒绝 | PASS | 1/0/0 | 211 | 同上（TC-02） |
| TC-03 | 登录失败锁定与期满重试 | PASS | 3/0/0 | 541 | 同上（TC-03）；SQL 构造时间边界 |
| TC-04 | 禁用账号与 JWT 失效/篡改 | PASS | 3/0/0 | 276 | 同上（TC-04） |
| TC-05 | 退出登录使全部旧令牌失效 | PASS | 1/0/0 | 1410 | 同上（TC-05）；浏览器 TC-5 专项 4/4 PASS |
| TC-06 | 本人资料与密码修改 | PASS | 4/0/0 | 578 | 同上（TC-06） |
| TC-07 | 公开浏览商品、分类、商家 | PASS | 4/0/0 | 128 | 同上（TC-07） |
| TC-08 | 商品创建/编辑与同店规格 | PASS | 3/0/0 | 195 | 同上（TC-08） |
| TC-09 | 分类与商品删除保护 | PASS | 4/0/0 | 253 | 同上（TC-09） |
| TC-10 | 分类维护、唯一性与启停约束 | PASS | 5/0/0 | 140 | 同上（TC-10） |
| TC-11 | 库存增减与 expectedStock 并发 | PASS | 5/0/0 | 281 | 同上（TC-11） |
| TC-12 | 下单计价与客户端篡改拒绝 | PASS | 3/0/0 | 310 | 同上（TC-12） |
| TC-13 | 下单校验、合并与非法手机号口径 | PASS | 4/0/0 | 470 | 同上（TC-13）；按 ACCEPTED-POLICY-01 断言 DB CHECK 拒绝 + 整单回滚 |
| TC-14 | 整单回滚与商品不可用 | PASS | 3/0/0 | 316 | 同上（TC-14） |
| TC-15 | 并发抢最后一件库存 | PASS | 1/0/0 | 124 | 同上（TC-15）；历史欠账已补，并发仅一单成功 |
| TC-16 | 重复请求幂等与内容冲突 | PASS | 3/0/0 | 279 | 同上（TC-16） |
| TC-17 | 下单事务故障注入回滚与重试 | PASS | 2/0/0 | 349 | 同上（TC-17） |
| TC-18 | 三角色订单查询与归属隔离 | PASS | 4/0/0 | 284 | 同上（TC-18）；浏览器三尺寸全 PASS |
| TC-19 | 模拟支付成功与重复支付 | PASS | 2/0/0 | 224 | 同上（TC-19） |
| TC-20 | 模拟支付失败与越权支付 | PASS | 3/0/0 | 192 | 同上（TC-20） |
| TC-21 | 付款超时：手工与后台扫描 | PASS | 2/0/0 | 15182 | 同上（TC-21）；SQL 构造到期 + ≤65s 观察扫描 |
| TC-22 | 截止点支付与超时取消并发 | PASS | 1/0/0 | 57816 | 同上（TC-22） |
| TC-23 | 取消订单规则与回补 | PASS | 3/0/0 | 465 | 同上（TC-23） |
| TC-24 | 并发取消与回补故障回滚 | PASS | 2/0/0 | 482 | 同上（TC-24） |
| TC-25 | 配送订单完整履约链 | PASS | 2/0/0 | 233 | 同上（TC-25） |
| TC-26 | 自提订单完整履约链 | PASS | 1/0/0 | 102 | 同上（TC-26） |
| TC-27 | 非法状态推进与终态保护 | PASS | 2/0/0 | 440 | 同上（TC-27） |
| TC-28 | 接单与取消并发竞争 | PASS | 1/0/0 | 129 | 同上（TC-28） |
| TC-29 | 历史订单快照不可变 | PASS | 1/0/0 | 202 | 同上（TC-29）；浏览器 TC-29 专项各 8/8 PASS |
| TC-30 | 销售统计完成时间口径与边界 | PASS | 5/0/0 | 794 | 同上（TC-30） |
| TC-31 | 统计无数据补零与缺失日期 | PASS | 3/0/0 | 311 | 同上（TC-31） |
| TC-32 | 热销排行排序/快照/下架历史 | PASS | 4/0/0 | 435 | 同上（TC-32） |
| TC-33 | 参数校验与统一异常契约 | PASS | 4/0/0 | 651 | 同上（TC-33）；含 ACCEPTED-POLICY-01 口径 |
| TC-34 | 订单量/分页/隔离与响应计时 | **PASS（合并性能专项）** | 1/0/1（P/F/B，acceptance 脚本内）+ 性能 130/130 | 202 | 功能侧：`acceptance/tc-matrix.json`（TC-34）分页/筛选/隔离 PASS；性能侧：`performance/summary.md` 26 场景 × 5 轮 = 130/130 ≤2000 ms，最大 147.507 ms，10,000 订单/25,000 明细/2 商家；两项证据合并判定 PASS |
| TC-35 | 权限矩阵与搜索注入安全 | PASS | 3/0/0 | 343 | `acceptance/tc-matrix.json`（TC-35）；浏览器权限与守卫 27/27 PASS |
| TC-36 | 两浏览器两分辨率页面完整性 | **PASS（合并浏览器专项）** | 1/0/1（P/F/B，acceptance 脚本内）+ 108/108 格 | 45 | `browser/summary.md`：Chrome 54/54、Edge 54/54 格 PASS；108/108 格、Chrome 877 / Edge 873 项检查、224 张截图、0 未捕获异常/0 console.error；首轮 my-orders 2 视口为脚本导航问题，修复重跑 PASS（过程记录保留） |
| TC-37 | 数据库初始化与 45 接口一致性 | **BLOCKED（2 步 PASS + 1 步 BLOCKED）** | 2/0/1（P/F/B） | 1747 | `acceptance/tc-matrix.json`（TC-37）：六表 DDL 临时 schema 重建 PASS（6 表/74 列/8 外键/29 CHECK/9 唯一/6 主键/14 需求索引）、45 路由一致性 PASS；Knife4j 在线调试 BLOCKED：`backend/pom.xml` 无 springdoc/knife4j，`/doc.html`、`/v3/api-docs` 不可用（`acceptance/defects.json` GAP-TC-37-KNIFE4J）；需负责人决策是否补装 |
| TC-38 | 金额精度与 DECIMAL 上限 | PASS | 4/0/0 | 407 | `acceptance/tc-matrix.json`（TC-38） |
| TC-39 | 平台商家管理与回滚 | PASS | 2/0/0 | 1007 | 同上（TC-39）；浏览器 TC-39 专项各 6/6 PASS |
| TC-40 | 平台用户管理与令牌失效 | PASS | 4/0/0 | 453 | 同上（TC-40）；浏览器 TC-40 专项各 4/4 PASS |
| TC-41 | 商家浏览隔离与店铺停用 | PASS | 3/0/0 | 313 | 同上（TC-41） |
| TC-42 | 商家资源隔离与归属防护 | PASS | 2/0/0 | 482 | 同上（TC-42） |
| TC-43 | 跨店混单与同请求号换店 | PASS | 2/0/0 | 615 | 同上（TC-43） |
| TC-44 | 接单/拒单幂等与制作取消竞争 | PASS | 3/0/0 | 557 | 同上（TC-44） |
| TC-45 | 停用店铺下单/支付/历史履约 | PASS | 3/0/0 | 703 | 同上（TC-45） |
| TC-46 | 平台只读订单与统计（含停用店） | PASS | 4/0/0 | 323 | 同上（TC-46） |

**汇总**：TC 合并口径 **45 PASS / 0 FAIL / 1 BLOCKED（TC-37）**；acceptance 脚本原始 43 PASS / 0 FAIL / 3 BLOCKED（TC-34/36/37）中的 TC-34、TC-36 已分别由性能与浏览器专项补齐并合并为 PASS。

---

## 10. 1 万订单性能结果

### 10.1 数据集与环境

| 项目 | 内容 |
| --- | --- |
| 批次 | `P13B1`（商家/分类/商品/订单号/昵称均带前缀；明细通过订单 ID 关联） |
| 数据量 | `cake_order=10000`、`cake_order_item=25000`、2 商家（6000/4000 单）、3 顾客（5000/3000/2000 单）、8 分类、32 商品、6 账号 |
| 状态分布 | 0=1000、1=500、2=250、3=6000、4=1000、5=500、6=250、7=500（8 种状态齐全；完成 6000） |
| 时间范围 | 创建时间 2025-12-15～2026-12-11（361 天）；完成时间覆盖 13 个自然月并含日/月半开区间边界样本 |
| 完整性 | 订单总额 = 明细合计不一致 0 行（全库合计 3,424,723.50）；完成订单无明细 0；商家名快照不一致 0；29 CHECK/8 FK/14 业务索引全部启用，导入 0 约束报错 |
| 环境 | MySQL 8.0.19 @127.0.0.1:3319 / `cake_order_system_phase13_perf`；独立后端 8082（dev profile、Hikari 池 5、JDK 18 默认 JVM 参数、启动 4.099 s）；测量时 8080/5173/3319 同机运行，CPU 负载 34%→40% |
| 测量口径 | 单客户端（Node 24.20.0 fetch）串行；`performance.now()` 从发起到响应体读完；每场景 2 轮 warmup（不计入）+ 5 轮计时；判定标准 = **每一轮 ≤2000 ms 且响应断言通过**；测量前后 DB 快照逐项一致（`unchanged=true`） |

### 10.2 每项计时摘要（26 场景 × 5 轮）

| 场景 | API / 角色 | 最小 ms | 中位 ms | 最大 ms | 5 轮 ≤2000 |
| --- | --- | --- | --- | --- | --- |
| 07-page1-default | API-07 / merchant | 23.810 | 25.942 | 29.098 | PASS |
| 07-status3-filtered | API-07 / merchant | 22.454 | 25.421 | 26.541 | PASS |
| 07-create-range-status3 | API-07 / merchant | 26.550 | 26.819 | 28.305 | PASS |
| 07-page-deep | API-07 / merchant | 25.606 | 26.202 | 29.200 | PASS |
| 42-page1-default | API-42 / admin | 78.424 | 80.236 | 80.665 | PASS |
| 42-merchant-filtered | API-42 / admin | 23.019 | 25.025 | 26.037 | PASS |
| 42-create-range-status3 | API-42 / admin | 43.550 | 47.608 | 50.195 | PASS |
| 42-page-deep | API-42 / admin | 78.037 | 78.997 | 80.211 | PASS |
| 23-page1-default | API-23 / customer | 40.741 | 43.192 | 44.575 | PASS |
| 23-status3-filtered | API-23 / customer | 37.449 | 40.617 | 40.863 | PASS |
| 23-page-deep | API-23 / customer | 44.646 | 46.225 | 51.618 | PASS |
| 09-sales-day-361 | API-09 / merchant | 12.148 | 28.422 | 29.316 | PASS |
| 09-sales-month-12 | API-09 / merchant | 26.031 | 27.441 | 40.175 | PASS |
| 44-sales-all-day-361 | API-44 / admin | 28.541 | 29.874 | 32.901 | PASS |
| 44-sales-all-month-12 | API-44 / admin | 28.238 | 28.788 | 29.714 | PASS |
| 44-sales-merchant-month-12 | API-44 / admin | 26.474 | 28.120 | 28.527 | PASS |
| 32-hot-full-361 | API-32 / merchant | 91.254 | 95.818 | 101.533 | PASS |
| 32-hot-recent | API-32 / merchant | 37.941 | 41.144 | **147.507** | PASS |
| 45-hot-all-full-361 | API-45 / admin | 104.684 | 117.152 | 124.008 | PASS |
| 45-hot-merchant-full-361 | API-45 / admin | 83.314 | 96.529 | 104.527 | PASS |
| 27-merchant-detail | API-27 / merchant | 21.372 | 23.403 | 25.814 | PASS |
| 43-admin-detail | API-43 / admin | 21.261 | 22.372 | 22.698 | PASS |
| 24-customer-detail | API-24 / customer | 6.472 | 21.831 | 28.130 | PASS |
| 04-merchant-products | API-04 / merchant | 21.904 | 23.186 | 23.851 | PASS |
| 02-public-products | API-02 / anonymous | 20.662 | 21.283 | 23.551 | PASS |
| 16-public-merchants | API-16 / anonymous | 19.748 | 20.544 | 20.846 | PASS |

> 上表为每场景 5 轮计时（warmup 不计入）的最小/中位/最大摘要；**每轮原始毫秒值与响应断言原文**见 `performance/raw-results.json` 与 `performance/raw-results.md`，测量条件/URL/角色固定值见 `raw-results.md` 第 1 节。

### 10.3 判定与瓶颈

- **判定：原需求“各常规分页与筛选响应 ≤2 秒”（NFR-01 / TC-34）在本轮 1 万订单隔离环境达成。** 130/130 轮 ≤2000 ms 且响应结构/数量断言全部通过；最大 147.507 ms 约为阈值的 7.4%；各场景中位耗时区间 20.5～117.2 ms。
- 最慢场景为热销排行 API-32/45（明细表全扫描 + 两次窗口排序 `Using temporary; Using filesort`），中位 95.8～117.2 ms；平台全平台无筛选分页 API-42 约 78～81 ms；销售统计 26～40 ms。
- 最大单轮 147.507 ms 出现在 `32-hot-recent` 第 4 轮（其余 4 轮 37.9～42.1 ms），为同机并行验收任务造成的瞬时抖动，仍远低于阈值；本结论不构成并发压测或生产容量结论。
- 局限：单客户端串行、客户端 wall clock（含回环网络、JSON 序列化、dev profile SQL 事件日志）；未做并发、长时间稳定性、内存/GC、连接池打满、>1 万数据量与真实网络时延测试，均不属本轮 NFR-01 范围。
- 证据：`performance/summary.md`、`dataset.md`、`raw-results.json`、`raw-results.md`、`query-plans.md`、`environment.md`、`cleanup.md` 及 `scripts/`、`logs/`。

---

## 11. Chrome/Edge/三尺寸结果与截图路径

### 11.1 总览

| 项目 | Chrome | Edge | 合计 |
| --- | --- | --- | --- |
| 浏览器版本 | Chrome/158.0.8127.108 | Edg/158.0.4370.61 | — |
| 页面 × 视口矩阵 | 18 页 × 3 视口 = 54 格 **全 PASS** | 54 格 **全 PASS** | **108/108 格 PASS** |
| 断言检查 | 877 项 PASS / 0 FAIL / 0 SKIP | 873 项 PASS / 0 FAIL / 0 SKIP | **1750 项检查** |
| 截图 | 112 张（54 页面矩阵 + 58 专项） | 112 张（同结构） | **224 张** |
| 控制台 | 未捕获异常 0、console.error 0、console.warning 0、环境噪音 1 | 同左 | 0 产品错误 |
| 数据模式 | 真实 HTTP 后端 8080 + 真实隔离 MySQL 3319；无 Mock adapter；真实 Vite 5173 | 同左 | — |

> 两浏览器检查项数略有差异（877 vs 873），来自专项/过程检查项的分支覆盖差异（如注册成功页与重复注册错误态、过程截图检查等）；18 页 × 3 视口矩阵格均为 PASS，不影响结论。

### 11.2 页面矩阵（18 页 × 3 视口；Chrome 与 Edge 均为 PASS，括号为检查项数）

| 页面 | 1366×768 | 1920×1080 | 390×844 |
| --- | --- | --- | --- |
| 首页 `/` | PASS（18） | PASS（18） | PASS（20） |
| 登录 `/login` | PASS（15） | PASS（15） | PASS（15） |
| 注册 `/register` | PASS（13） | PASS（13） | PASS（13） |
| 商家列表 `/merchants` | PASS（14） | PASS（14） | PASS（14） |
| 商家详情 `/merchants/1` | PASS（12） | PASS（12） | PASS（12） |
| 店铺商品 `/shop/1` | PASS（13） | PASS（13） | PASS（13） |
| 商品详情 `/shop/products/{id}` | PASS（13） | PASS（13） | PASS（13） |
| 确认订单 `/checkout` | PASS（16） | PASS（15） | PASS（15） |
| 我的订单 `/orders/mine` | PASS（25） | PASS（19） | PASS（19） |
| 个人中心 `/profile` | PASS（22） | PASS（14） | PASS（14） |
| 商家商品管理 `/merchant/products` | PASS（19） | PASS（14） | PASS（14） |
| 商家分类管理 `/merchant/categories` | PASS（13） | PASS（10） | PASS（11） |
| 商家订单管理 `/merchant/orders` | PASS（21） | PASS（18） | PASS（18） |
| 商家数据统计 `/merchant/dashboard` | PASS（13） | PASS（13） | PASS（13） |
| 平台商家管理 `/admin/merchants` | PASS（27） | PASS（14） | PASS（14） |
| 平台用户管理 `/admin/users` | PASS（18） | PASS（13） | PASS（13） |
| 平台订单 `/admin/orders` | PASS（19） | PASS（19） | PASS（20） |
| 平台统计 `/admin/dashboard` | PASS（12） | PASS（12） | PASS（12） |

### 11.3 截图与证据路径

- 根目录：`reports/final-acceptance-evidence/browser/`；分浏览器：`browser/chrome/`、`browser/edge/`。
- 页面矩阵截图命名：`<宽>x<高>-<页面>.png`（如 `1366x768-home.png`、`390x844-admin-dashboard.png`），每浏览器 54 张。
- 专项/交互/过程截图命名：`<宽>x<高>--extra-<说明>.png`，每浏览器 58 张；每浏览器截图合计 112 张。
- 视口截图统计（Chrome/Edge 相同）：1366×768 = 18 页面 + 34 专项 = 52；1920×1080 = 18 + 12 = 30；390×844 = 18 + 12 = 30。
- 结构化证据：`browser/{chrome,edge}/{浏览器}-checks.json`、`-console-log.json`、`-network-log.json`；汇总：`browser/summary.md`、`browser/{chrome,edge}/summary.md`。

### 11.4 专项交互证据

| 专项（每浏览器） | 结果 |
| --- | --- |
| TC-5 退出登录 | 4/4 PASS |
| TC-29 历史快照 | 8/8 PASS |
| TC-39 平台商家启停 | 6/6 PASS |
| TC-40 平台用户启停 | 4/4 PASS |
| 权限与路由守卫（匿名/越权/角色不符） | 27/27 PASS |
| 键盘 Tab/Enter/Esc 与弹窗 | 16/16 PASS |
| 加载/错误/空态 | 87/87 PASS |
| 刷新行为（Pinia 内存令牌） | 3/3 PASS |
| 双商家隔离 | 4/4 PASS |

### 11.5 UI-03 订单 3 秒自动刷新（真实双端）

| 浏览器 | 视口 | 订单 ID | 商家点确认接单 | 商家端更新 | 顾客页更新 | 自动刷新延迟 | 轮询 | 顾客页手动交互 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chrome | 1366×768 | 207 | 12:59:10.988Z | 131 ms | 12:59:12.204Z | **1216 ms** | 1 次 GET /api/orders | 0 |
| Edge | 1366×768 | 276 | 13:02:25.710Z | 139 ms | 13:02:27.097Z | **1387 ms** | 1 次 GET /api/orders | 0 |

前置：顾客通过真实 UI 完成加购 → 确认订单 → 提交订单 → 模拟支付；商家通过真实 UI 登录、接单、确认；顾客 `/orders/mine` 无任何手动操作，由 3 秒轮询自动更新为「待制作」并出现状态提醒。

### 11.6 过程说明：首轮 my-orders 的 2 视口 FAIL（脚本问题，非产品缺陷）

- 首轮全量运行（Chrome+Edge × 3 视口）在 1920×1080 与 390×844 的 `/orders/mine` 各出现 1 项 FAIL：“页面验收流程未中断：等待超时：我的订单 /orders/mine 就绪”，失败截图停留在 `/checkout`。
- 定位结论：**新增浏览器验收脚本自身缺陷**——第 2/3 个视口复用第 1 个视口订单上下文时未再提交订单，但脚本把 `createdOrder` 跨视口残留，跳过了 `page.spaPush('/orders/mine')`，导致等待超时。
- 修复方式：脚本改为仅 1366×768 复用本次 UI 订单，其它视口先执行 `spaPush('/orders/mine')` 再检查（仅改 `frontend/src/shop/final-browser-acceptance.mjs`，未改产品源码）；随后执行 `node src/shop/final-browser-acceptance.mjs --pages=my-orders --sizes=1920x1080,390x844`，Chrome+Edge 共 8 个“页面×视口”组合全部 PASS（各 19 项检查）并按覆盖规则合并回证据。
- 最终矩阵无 FAIL；旧失败截图保留为过程记录，详细补记见 `browser/summary.md`“脚本自身问题修复与重跑记录”。

---

## 12. 未解决问题与阻塞

### 12.1 阻塞项（影响最终结论）

| 编号 | 类型 | 内容 | 影响 / 待决策 |
| --- | --- | --- | --- |
| BLOCK-01 / RISK-01 | 需求缺口 / 阻塞 | **Knife4j/OpenAPI 未实现**：`backend/pom.xml` 无 springdoc/knife4j 依赖，`/doc.html`、`/v3/api-docs` 不可用，无法完成“Knife4j 在线调试 45 项接口”验收 | TC-37 无法按原文通过，故总体 PARTIAL；需负责人二选一：① 授权补装依赖并重跑后端回归与在线调试；② 明确接受为已知交付缺口并在交付说明单列 |

### 12.2 已知边界与未执行项（不阻断，但不得省略）

| 编号 | 边界 / 未执行项 | 说明 |
| --- | --- | --- |
| B-01 | offset 分页非原子 | 列表为 offset 分页，无跨请求一致性快照/事件游标；并发写入下可能重复/漏行；3 秒轮询仅“读取最新”，非强实时 |
| B-02 | 3 秒轮询非强实时 | 顾客 UI-03 / 商家 UI-05 为轮询，两轮之间瞬时状态可能未被观察；订单量大时轮询成本随页数增长 |
| B-03 | 长期库存容量不足 | 库存 INT 上限 2147483647；DEC-01 方案 A 已接受，长期处置未解决（非本轮阻断） |
| B-04 | >500 kB chunk 提示 | 历史各阶段一致保留，未做分包/性能优化 |
| B-05 | 浏览器模拟边界 | 页面隐藏/恢复、断网为 CDP/DOM 模拟；三种尺寸为浏览器视口模拟，非真机；未覆盖 Safari/Firefox |
| B-06 | Pinia 令牌仅内存 | 刷新页面需重新登录（设计如此，不影响后端 JWT 安全）；生产 JWT 密钥需外部固定注入 |
| B-07 | 平台指标范围 | 无“商家数/顾客数”统计指标；平台订单顾客检索仅支持 userId；API-38 只启停店铺、无商家账号启停（需求歧义 KN-04） |
| B-08 | 生产部署/证书 | 未执行生产部署、HTTPS 证书与生产配置演练；本轮验证基于 dev profile 真实 JAR + Vite dev server |
| B-09 | 性能范围 | 1 万订单为单客户端串行、同机并行负载环境；不构成并发压测/生产容量结论 |
| — | 需求文档类遗留 | NFR 正式编号未在原文定义（说明性引用）；CHG-01 引用的修订报告附件缺失；封面/分工/XXX 等需小组自行确认（历史 TODO 保留） |

### 12.3 已接受政策（不记缺陷）

- **ACCEPTED-POLICY-01（2026-12-11）**：不需要大陆手机号校验；后端保持原实现，非法手机号由 DB `ck_order_phone` 拒绝并返回 500/50001，TC-13/TC-33 按该口径断言，不记缺陷、不修复。
- REQ-Q04：超时优先（40908）；DEC-01：库存回补超限整单回滚；REQ-Q08：仅热销排行店名取当前商家名，普通订单详情保持历史快照。

---

## 13. 环境限制

1. **隔离数据库**：全部数据库操作仅作用于 `127.0.0.1:3319` 的临时 mysqld 实例与三个临时库；开发库 3306 未连接；隔离实例、临时 datadir 与测试数据在收尾后停止/清理。
2. **凭据边界**：数据库临时账号、测试账号密码、JWT 密钥仅存在于进程/临时 env 文件；仓库、报告与证据文件不含明文凭据（仅保留手机号后四位、角色与业务 ID）。
3. **服务拓扑**：8080 真实 JAR、5173 Vite、3319 MySQL 在同机并行运行；验收/浏览器/性能期间另有并行任务，性能测量时 CPU 负载 34%→40%，个别轮次（147.507 ms）为环境噪声。
4. **浏览器**：Chrome/Edge 均为 `--headless=new` 视口模拟（1366×768、1920×1080、390×844），不是物理手机/多设备真机；页面隐藏/恢复与离线为 CDP 模拟；`/favicon.ico` 404 为未配置 favicon 的观察项，不影响功能。
5. **前端服务**：浏览器验收基于 Vite dev server（与验收环境一致）；生产构建已单独通过，但未用 `vite preview` 另起生产静态服务验证。
6. **性能口径**：单客户端串行、客户端 wall clock（含回环网络、JSON 序列化、dev profile SQL 事件日志）；后台订单超时扫描在性能测量期以 Spring 命令行属性临时关闭（未改代码）；未做并发/长时间/内存/GC/连接池/更大数据量测试。
7. **网络/部署**：未模拟真实公网时延、未做生产部署/HTTPS/反向代理/容器化验证；本机 Windows 11 + PowerShell 环境。
8. **历史证据**：Phase 10/11/12 历史浏览器证据为 Mock API；历史测试数字仅在本报告注明来源处作旁证，不当作本轮结果。

---

## 14. Git 状态（只读）

| 项目 | 值 |
| --- | --- |
| 分支 | `main`（`## main...origin/main`） |
| HEAD | `b2c12304b7a890b06e22268f1cddd738fd73c218` |
| 本轮 Git 写操作 | **无**：未执行 add / commit / push / merge / reset / rebase / checkout / stash 等 |
| 工作区变更（只读 `git status -sb` / `git diff --stat`） | 见下 |

**已跟踪文件修改（本轮）**：

- `frontend/src/application.test.js`（首页验收最小调整）
- `frontend/src/router/index.js`（`/` 改为 HomeView）
- `frontend/vite.config.js`（监听忽略环境修复）
- `README.md`、`PROJECT_STATUS.md`、`TODO.md`、`docs/requirements/TRACEABILITY_MATRIX.md`、`docs/plan/PHASE_PLAN.md`（本轮文档同步）

**未跟踪新增（本轮）**：

- `frontend/src/views/shop/HomeView.vue`、`frontend/src/views/shop/HomeView.test.js`
- `frontend/src/shop/phase13-acceptance.mjs`、`frontend/src/shop/final-browser-acceptance.mjs`
- `reports/HOME_PAGE_REPORT.md`、`reports/FINAL_REMAINING_SCOPE_AUDIT.md`、`reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md`、`reports/final-acceptance-evidence/`

**未修改**：后端源码、`database/**` SQL、原始 DOCX、`backend/pom.xml`、`frontend/package.json`/`package-lock.json`、历史 `reports/PHASE_*.md`（受保护文件 SHA-256 复核与基线一致，见 §2.2）。`backend/target/`、`frontend/dist/`、`frontend/node_modules/` 为生成/依赖目录（gitignored，未纳入交付）。

---

## 15. 最终验收建议

1. **当前结论：`PARTIAL`（不能写全 PASS）**。依据：TC-01～46 合并口径 45 PASS / 0 FAIL / **1 BLOCKED**（TC-37 的 Knife4j/OpenAPI 在线调试子项）；45 项 TC、45/45 API、108/108 浏览器矩阵格、130/130 性能轮次均通过，但原始需求 8.1(4) 的接口在线调试交付物缺失。
2. **建议负责人对 Knife4j 缺口作出决定**：
   - 若选择**补装**：授权修改 `backend/pom.xml` 引入 springdoc/knife4j（或等价 OpenAPI 文档方案）→ 重新打包并重启 8080 → 重跑后端 622 项回归与 TC-37 在线调试 → 复核后将 TC-37 与总体结论更新；
   - 若选择**接受缺口**：在最终交付说明中单列“Knife4j/OpenAPI 在线调试未交付（原始需求 8.1(4) 缺口）”，本轮结论保持 PARTIAL，其余证据可直接用于课程演示与答辩。
3. **可交付状态**：代码、测试、证据、文档与数据库收尾均已完成；当前工作区可复现（README 已更新启动/测试说明），未执行任何 Git 写操作，是否提交/推送由负责人决定。
4. **不建议**将本结论扩大为“生产可部署”或“全部 PASS”：生产部署、HTTPS 证书、生产密钥注入、并发容量评估与更高数据量性能均未执行，相关边界已在 §12/§13 单列。
5. **后续（另行授权）**：Knife4j 决策与复核、生产部署/证书、可选的大 chunk 分包优化、offset 分页一致性方案、商家账号启停需求确认（KN-04）。

---

**报告结论：Phase 13 综合收尾完成本轮真实验收；总体 `PARTIAL`——45 PASS / 0 FAIL / 1 BLOCKED（TC-37 Knife4j 在线调试子项），待负责人决策后复核。**
