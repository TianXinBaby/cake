# TC-37 Knife4j / OpenAPI 在线接口调试专项验收计划

- 阶段：Phase 13.1（TC-37 的 Knife4j/OpenAPI 子项补齐）
- 负责人：Lead；执行成员：knife4j-evidence（本文件作者）
- 脚本：`frontend/src/shop/knife4j-acceptance.mjs`（仅新增，不修改产品源码）
- 证据目录：`reports/phase13_1-evidence/knife4j/`
- 状态：**已于 2026-12-11 对 8080 最终 JAR 真实执行（runTag=KJ20261211144537，结论 PASS，退出码 0）**；本文件为执行前计划与期望矩阵，执行结果见 [summary.md](summary.md)、[api-matrix.md](api-matrix.md)、[permission-records.md](permission-records.md)。

## 1. 环境与前置（由 Lead 维护，本脚本只读探测）

| 项目 | 值 |
| --- | --- |
| 后端（真实新 JAR） | `http://127.0.0.1:8080`（dev profile，隔离 MySQL 3319 功能库 `cake_order_system_phase13_1_test`） |
| 接口文档 | `http://127.0.0.1:8080/doc.html` |
| OpenAPI | `http://127.0.0.1:8080/v3/api-docs`、`http://127.0.0.1:8080/v3/api-docs/swagger-config` |
| 隔离 MySQL | `127.0.0.1:3319`，root 空密码（临时隔离实例），**严禁连接 3306** |
| 浏览器 | 本机真实 Chrome `C:/Program Files/Google/Chrome/Application/chrome.exe`、Edge `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` |
| Node | 24.20.0（原生 fetch + WebSocket + CDP，`--headless=new`） |
| 密码来源 | 环境变量 `CAKE_ADMIN_PASSWORD`（ADMIN 138****0000）、`CAKE_MERCHANT_PASSWORD`（MERCHANT 139****0001），由 Lead 在启动消息中给出；**不写入任何证据** |
| CUSTOMER 夹具 | 脚本通过真实 `POST /api/auth/register` 注册，手机号段 `139****xxxx`（随机后缀），结束后按隔离库记录 ID 精确删除 |

## 2. 执行命令与退出码

```powershell
# 完整验收（Chrome + Edge，执行后清理夹具）
$env:CAKE_ADMIN_PASSWORD = '<由 Lead 提供>'
$env:CAKE_MERCHANT_PASSWORD = '<由 Lead 提供>'
node frontend/src/shop/knife4j-acceptance.mjs --browsers=both

# 只检查环境并打印计划（不注册夹具、不执行请求）
node frontend/src/shop/knife4j-acceptance.mjs --dry-run

# 单浏览器 / 调试
node frontend/src/shop/knife4j-acceptance.mjs --browsers=chrome
node frontend/src/shop/knife4j-acceptance.mjs --browsers=edge --no-cleanup
```

- 退出码：全部必需检查 PASS → `0`；任一 FAIL/BLOCKED、45 API 矩阵非全 PASS、任一浏览器在线调试未 PASS 或执行中断 → 非 `0`。
- 脚本不启动/停止 8080、5173、3319；不连接 3306；不执行 Git 写操作；不修改 `backend/**`、`frontend/src` 业务文件。

## 3. 真实 HTTP 检查清单（http-checks.json / http-log.jsonl）

| 编号 | 检查 | 期望 |
| --- | --- | --- |
| HTTP-DOC-HTML | `GET /doc.html` | HTTP 200；HTML 含 Knife4j UI 标志（Knife4j 字样 / webjars/js/app / #app 至少 2 个） |
| HTTP-API-DOCS | `GET /v3/api-docs` | HTTP 200；合法 OpenAPI JSON；**原始响应保存为 openapi.json** |
| HTTP-SWAGGER-CONFIG | `GET /v3/api-docs/swagger-config` | HTTP 200 JSON（springdoc 分组配置） |
| HTTP-PUBLIC-MERCHANTS | 匿名 `GET /api/merchants` | HTTP 200 / code 200 |
| HTTP-LOGIN-ADMIN | `POST /api/auth/login` ADMIN | HTTP 200 / code 200 / 取得 JWT / role=ADMIN（仅成功路径，不重试） |
| HTTP-LOGIN-MERCHANT | `POST /api/auth/login` MERCHANT | 同上 / role=MERCHANT |
| HTTP-REGISTER-CUSTOMER | `POST /api/auth/register` | HTTP 201 / code 200 / role=CUSTOMER / 记录 ID（夹具） |
| HTTP-LOGIN-CUSTOMER | `POST /api/auth/login` CUSTOMER | HTTP 200 / code 200 / JWT |
| HTTP-UNAUTH-ME | 未认证 `GET /api/users/me` | HTTP 401 / code 40102 |
| HTTP-UNAUTH-ADMIN-ORDERS | 未认证 `GET /api/admin/orders` | HTTP 401 / code 40102 |
| HTTP-CUSTOMER-TO-MERCHANT | CUSTOMER token `GET /api/merchant/orders` | HTTP 403 / code 40302 |
| HTTP-MERCHANT-TO-ADMIN | MERCHANT token `GET /api/admin/orders` | HTTP 403 / code 40302 |
| HTTP-ADMIN-ACCEPT | ADMIN token `POST /api/merchant/orders/1/accept` | HTTP 403 / code 40302（不得代商家履约） |
| HTTP-CUSTOMER-ORDERS | CUSTOMER token `GET /api/orders` | HTTP 200 |
| HTTP-MERCHANT-ORDERS | MERCHANT token `GET /api/merchant/orders` | HTTP 200 |
| HTTP-ADMIN-ORDERS | ADMIN token `GET /api/admin/orders` | HTTP 200 |

> 所有 HTTP 日志脱敏：`Authorization`/token/password → `***REDACTED***`；手机号 → 前 3 后 4。

## 4. OpenAPI / 控制器 / 期望 45 API 矩阵（api-matrix.md/json）

矩阵三维对比：**期望清单（需求 5.2 / README 45 API + 负责人确认的 10 tag 分组与鉴权口径）↔ 真实 `/v3/api-docs` ↔ 后端控制器源码真实路由**。
另外核对：OpenAPI 业务 path 总数 = 45、业务 operation 总数 = 45（排除 `/v3/api-docs*`、`/doc.html` 等文档端点）；tag 数 = 10 且逐模块分组一致；operationId 严格等于 API-01～API-45 且唯一；受保护接口声明 security、公开/登录类接口不声明 security。

### 4.1 期望 45 API（method / path / operationId / 鉴权 / 期望模块）

| API | Method | Path | operationId | 鉴权 | 期望模块 |
| --- | --- | --- | --- | --- | --- |
| API-01 | POST | `/api/auth/login` | API-01 | 匿名 | M01 用户认证与个人资料 |
| API-02 | GET | `/api/products` | API-02 | 匿名 | M02 公开商家与商品浏览 |
| API-03 | POST | `/api/merchant/products` | API-03 | MERCHANT | M04 商家商品、分类和库存 |
| API-04 | PUT | `/api/merchant/products/{id}` | API-04 | MERCHANT | M04 商家商品、分类和库存 |
| API-05 | DELETE | `/api/merchant/products/{id}` | API-05 | MERCHANT | M04 商家商品、分类和库存 |
| API-06 | POST | `/api/orders` | API-06 | CUSTOMER | M03 顾客订单及模拟支付 |
| API-07 | GET | `/api/merchant/orders` | API-07 | MERCHANT | M05 商家订单履约 |
| API-08 | PATCH | `/api/merchant/orders/{id}/status` | API-08 | MERCHANT | M05 商家订单履约 |
| API-09 | GET | `/api/merchant/stats/sales` | API-09 | MERCHANT | M06 商家销售统计 |
| API-10 | POST | `/api/auth/register` | API-10 | 匿名 | M01 用户认证与个人资料 |
| API-11 | POST | `/api/auth/logout` | API-11 | 已登录 | M01 用户认证与个人资料 |
| API-12 | GET | `/api/users/me` | API-12 | 已登录 | M01 用户认证与个人资料 |
| API-13 | PATCH | `/api/users/me` | API-13 | 已登录 | M01 用户认证与个人资料 |
| API-14 | PATCH | `/api/users/me/password` | API-14 | 已登录 | M01 用户认证与个人资料 |
| API-15 | GET | `/api/products/{id}` | API-15 | 匿名 | M02 公开商家与商品浏览 |
| API-16 | GET | `/api/categories` | API-16 | 匿名 | M02 公开商家与商品浏览 |
| API-17 | GET | `/api/merchant/products` | API-17 | MERCHANT | M04 商家商品、分类和库存 |
| API-18 | GET | `/api/merchant/products/{id}` | API-18 | MERCHANT | M04 商家商品、分类和库存 |
| API-19 | GET | `/api/merchant/categories` | API-19 | MERCHANT | M04 商家商品、分类和库存 |
| API-20 | POST | `/api/merchant/categories` | API-20 | MERCHANT | M04 商家商品、分类和库存 |
| API-21 | PUT | `/api/merchant/categories/{id}` | API-21 | MERCHANT | M04 商家商品、分类和库存 |
| API-22 | DELETE | `/api/merchant/categories/{id}` | API-22 | MERCHANT | M04 商家商品、分类和库存 |
| API-23 | GET | `/api/orders` | API-23 | CUSTOMER | M03 顾客订单及模拟支付 |
| API-24 | GET | `/api/orders/{id}` | API-24 | CUSTOMER | M03 顾客订单及模拟支付 |
| API-25 | POST | `/api/orders/{id}/payment` | API-25 | CUSTOMER | M03 顾客订单及模拟支付 |
| API-26 | POST | `/api/orders/{id}/cancel` | API-26 | CUSTOMER | M03 顾客订单及模拟支付 |
| API-27 | GET | `/api/merchant/orders/{id}` | API-27 | MERCHANT | M05 商家订单履约 |
| API-28 | POST | `/api/merchant/orders/{id}/cancel` | API-28 | MERCHANT | M05 商家订单履约 |
| API-29 | PATCH | `/api/merchant/products/{id}/stock` | API-29 | MERCHANT | M04 商家商品、分类和库存 |
| API-30 | PATCH | `/api/merchant/products/{id}/status` | API-30 | MERCHANT | M04 商家商品、分类和库存 |
| API-31 | PATCH | `/api/merchant/categories/{id}/status` | API-31 | MERCHANT | M04 商家商品、分类和库存 |
| API-32 | GET | `/api/merchant/stats/hot-products` | API-32 | MERCHANT | M06 商家销售统计 |
| API-33 | GET | `/api/merchants` | API-33 | 匿名 | M03 公开商家 |
| API-34 | GET | `/api/merchants/{id}` | API-34 | 匿名 | M03 公开商家 |
| API-35 | GET | `/api/admin/merchants` | API-35 | ADMIN | M07 平台商家管理 |
| API-36 | POST | `/api/admin/merchants` | API-36 | ADMIN | M07 平台商家管理 |
| API-37 | PUT | `/api/admin/merchants/{id}` | API-37 | ADMIN | M07 平台商家管理 |
| API-38 | PATCH | `/api/admin/merchants/{id}/status` | API-38 | ADMIN | M07 平台商家管理 |
| API-39 | GET | `/api/admin/users` | API-39 | ADMIN | M08 平台用户管理 |
| API-40 | PATCH | `/api/admin/users/{id}/status` | API-40 | ADMIN | M08 平台用户管理 |
| API-41 | POST | `/api/merchant/orders/{id}/accept` | API-41 | MERCHANT | M05 商家订单履约 |
| API-42 | GET | `/api/admin/orders` | API-42 | ADMIN | M09 平台订单查询 |
| API-43 | GET | `/api/admin/orders/{id}` | API-43 | ADMIN | M09 平台订单查询 |
| API-44 | GET | `/api/admin/stats/sales` | API-44 | ADMIN | M10 平台销售统计 |
| API-45 | GET | `/api/admin/stats/hot-products` | API-45 | ADMIN | M10 平台销售统计 |

### 4.2 10 模块（tag）分组期望（口径：负责人 Phase 13.1 任务书，2026-12-11）

| 模块（tag 名称必须严格一致） | API 集合 |
| --- | --- |
| M01 用户认证与个人资料 | API-01、10、11、12、13、14 |
| M02 公开商家与商品浏览 | API-02、15、16、33、34 |
| M03 顾客订单及模拟支付 | API-06、23、24、25、26 |
| M04 商家商品、分类和库存 | API-03、04、05、17、18、19、20、21、22、29、30、31 |
| M05 商家订单履约 | API-07、08、27、28、41 |
| M06 商家销售统计 | API-09、32 |
| M07 平台商家管理 | API-35、36、37、38 |
| M08 平台用户管理 | API-39、40 |
| M09 平台订单查询 | API-42、43 |
| M10 平台销售统计 | API-44、45 |

> 判定规则：OpenAPI `tags` 必须恰好为以上 10 个中文名称（顺序按实际实现，名称逐字一致），每个 operation 恰好声明一个 tag，且每个模块的 API 集合与上表严格一致；任一不一致即矩阵 FAIL。后端已按此实现并由后端单测锁定，本口径取代脚本早期自拟分组。

### 4.3 鉴权期望（口径：负责人 Phase 13.1 任务书，2026-12-11）

- 45 个 operation 的 `operationId` 严格等于 `API-01`～`API-45` 且唯一。
- 公开接口（API-01、02、10、15、16、33、34 共 **7 个**）在 OpenAPI 中**无 security 要求**；其余 **38 个**受保护接口均声明 `security: [{bearerAuth: []}]`（`securitySchemes` 中为 `bearerAuth`，支持 JWT Bearer）。
- Knife4j「Authorize / 全局参数」能力要求：若 securityScheme 能让 Authorize 页生成标准 `Authorization` 头则用 Authorize；否则使用 Knife4j「全局参数设置」注入 header `Authorization: Bearer <JWT>`（两种均为需求允许的 UI 能力，执行时以实际 OpenAPI 判定，并在证据中记录所选方案与原因）。
- 预期实现：`securitySchemes` 为 `http/bearer` 且方案名 `bearerAuth`；Knife4j 4.5 的 Authorize 对 http/bearer 会用方案名做请求头名（`bearerAuth: Bearer ...`），不符合标准 `Authorization` 头 → 脚本将探测 Authorize 页面并改用「全局参数设置」注入 `Authorization: Bearer <JWT>`（截图与 CDP 请求头证据证明页面真实携带该头）。

## 5. 真实浏览器在线调试清单（Chrome + Edge 各自执行）

前置：真实 `--headless=new` Chrome/Edge + Node 原生 CDP；页面所有关键操作（菜单点击、调试 Tab、发送、Authorize/全局参数、清除鉴权）通过 CDP Input/Runtime 驱动真实页面完成；每次页面调试用 CDP `Network.*` 事件记录请求确实由 `doc.html` 页面发出（requestId、URL、method、status、响应体长度、响应体哈希），同时读取页面响应面板的响应码与响应正文并与 CDP 记录交叉核对。

| 步骤 | 操作 | 证据 |
| --- | --- | --- |
| B-01 | 打开 `http://127.0.0.1:8080/doc.html`，等待 Knife4j UI 渲染 | `01-doc-home.png`；doc.html 导航 HTTP 200 |
| B-02 | 展开左侧全部菜单，核对 **10 个模块 / 45 个接口** 可见 | `02-api-menu-10-groups-45-apis.png`；DOM 方法徽标=45、menuData 接口项=45、缺失=0 |
| B-03 | 菜单点击「用户认证与个人资料」→ `API-01 /api/auth/login`，打开详情/调试面板 | `03-api-01-detail.png`、`04-api-01-debug-panel.png` |
| B-04 | 在调试面板填写登录 JSON 请求体（`username`/`password`），点击「发 送」，捕获真实 HTTP 状态码 + 响应正文 | `05-api-01-login-response-200.png`；CDP status=200、页面响应码=200、JWT 来自页面响应且由页面请求产生 |
| B-05 | 通过 Knife4j **Authorize** 或 **全局参数设置** 配置 `Authorization: Bearer <JWT>`（token 来自 B-04 页面登录响应或真实 HTTP 登录；截图脱敏） | `06-auth-config.png`；调试面板请求头含 Bearer |
| B-06 | 页面 UI 调试 ADMIN `GET /api/admin/orders` → 200 | `07-admin-admin-orders-200.png`；请求头带 Bearer、CDP 证明由页面发起 |
| B-07 | Knife4j「注销/删除全局参数」清除 Authorization 后，页面 UI 调试 `GET /api/users/me` → 401（code 40102） | `08-anon-users-me-401.png` |
| B-08 | 配置 MERCHANT JWT，页面 UI 调试 `GET /api/merchant/orders` → 200 | `09-merchant-merchant-orders-200.png` |
| B-09 | 配置 CUSTOMER JWT，页面 UI 调试 `GET /api/orders` → 200 | `10-customer-orders-200.png` |
| B-10 | CUSTOMER JWT 页面 UI 调试 `GET /api/merchant/products` → 403（code 40302） | `11-customer-merchant-products-403.png` |

- 截图前将页面中 JWT、密码、Authorization、完整手机号做脱敏替换（`masked=true`），不改变页面真实发起请求并显示真实状态码/正文的事实；原始值只存在进程内存。
- 若个别 UI 步骤因 Knife4j React/Vue UI DOM 限制不可行：记录具体尝试、截图与回退过程（attempts.json），不伪造；核心「页面发起真实请求并显示真实状态/正文」必须达成，否则如实记 FAIL/BLOCKED 并立即告知 Lead。

## 6. 预期证据文件

`openapi.json`、`openapi-swagger-config.json`、`openapi-info.json`、`api-matrix.json`、`api-matrix.md`、`http-checks.json`、`http-log.jsonl`、`permission-records.md`、`summary.md`、`browser/<chrome|edge>/01～11-*.png`、`browser/<chrome|edge>/*-evidence.json`、`browser/<chrome|edge>/*-console-log.json`、`browser/<chrome|edge>/*-network-debug.json`、`attempts.json`、`cleanup-report.json`、`defects.json`、`raw-run.log`。

## 7. 清理与安全边界

- CUSTOMER 夹具：真实注册，记录 `sys_user.id`；结束后 `DELETE FROM sys_user WHERE id=<本轮记录ID>`（隔离库 3319 功能库），前后计数记录于 cleanup-report.json；不删除、不修改既有种子（奶油星球 / 分类 / 商品 / ADMIN / MERCHANT）。
- 共享 ADMIN/MERCHANT 账号只执行成功登录路径；不做连续失败登录重试（最多 1 次失败即停止相关步骤，避免 5 次失败锁定 10 分钟）。
- 不把密码、JWT、DB 凭据写入证据文件/截图/报告；手机号打码为前 3 后 4。
- 执行期间不停止/重启 Lead 维护的 8080、5173、3319、8082。