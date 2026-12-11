# TC-37 Knife4j/OpenAPI 在线接口调试专项验收 summary

- 运行标识：KJ20261211144537
- 开始时间：2026-12-11T14:45:37.425Z
- 生成时间：2026-12-11T14:47:29.994Z
- 脚本：`frontend/src/shop/knife4j-acceptance.mjs`
- 证据目录：`reports/phase13_1-evidence/knife4j/`
- 后端：http://127.0.0.1:8080（真实 JAR，dev profile）
- 接口文档：http://127.0.0.1:8080/doc.html；OpenAPI：http://127.0.0.1:8080/v3/api-docs；swagger-config：http://127.0.0.1:8080/v3/api-docs/swagger-config
- 隔离库：127.0.0.1:3319/cake_order_system_phase13_1_test（严禁 3306；本脚本只按记录 ID 清理自建 CUSTOMER 夹具）
- 浏览器：Chrome（真实 headless=new，CDP 驱动）、Edge（真实 headless=new，CDP 驱动）
- 执行命令：`node frontend/src/shop/knife4j-acceptance.mjs --browsers=both`

## 结论：**PASS**（退出码 0）

TC-37 的 Knife4j/OpenAPI 子项全部达成：文档端点可用、45 API 与 OpenAPI/控制器一致、三角色在线调试（含 JWT Bearer Authorize/全局参数）在真实 Chrome 与 Edge 中均通过、权限边界完整。

## 验收检查统计

| 分组 | PASS | FAIL | BLOCKED | WARN |
| --- | --- | --- | --- | --- |
http | 16 | 0 | 0 | 0
matrix | 8 | 0 | 0 | 0
browser:chrome | 40 | 0 | 0 | 0
browser | 2 | 0 | 0 | 0
browser:edge | 40 | 0 | 0 | 0
cleanup | 1 | 0 | 0 | 0
合计 | 107 | 0 | 0 | 0

## 文档端点与 OpenAPI

- `/doc.html`：HTTP 200，bytes=1903，Knife4j UI 标志=Knife4j 字样、webjars/js/app 资源引用、#app 挂载点
- `/v3/api-docs`：OpenAPI 蛋糕店订单管理系统 API / V1.1；业务 path=37、业务 operation=45、文档端点 operation=0；tag=10
- securitySchemes：[{"name":"bearerAuth","type":"http","scheme":"bearer","bearerFormat":"JWT","description":"JWT Bearer 认证：登录接口返回 token，放入请求头 Authorization: Bearer <token>"}]
- openapi.json：原始响应已保存（原始 134869 字节，sha256=d33d8223aee2752de59cd6701d2489ac62440a5fde2c4fc1a72bd93c4575d546；按安全要求脱敏后保存 134877 字节）
- 45 API 矩阵：45/45 PASS（结论 PASS）

## 真实浏览器在线调试

### Chrome（Chrome/158.0.8127.108）—— 结论 PASS

- doc.html 首页截图：`browser/chrome/01-doc-home.png`
- 接口清单截图（10 模块/45 接口）：`browser/chrome/02-api-menu-10-groups-45-apis.png`
- 页面 UI 在线调试会话：
  - API-01 页面 UI 在线执行登录接口：requestId=11896.68；POST http://127.0.0.1:8080/api/auth/login；CDP status=200；DOM 响应码=200；响应体长度=450；由页面发起=true；截图=`browser/chrome/05-api-01-login-response-200.png`
  - API-42 ADMIN 页面调试 GET /api/admin/orders：requestId=11896.73；GET http://127.0.0.1:8080/api/admin/orders；CDP status=200；DOM 响应码=200；响应体长度=79；由页面发起=true；截图=`browser/chrome/07-admin-admin-orders-200.png`
  - API-12 匿名页面调试 GET /api/users/me：requestId=11896.78；GET http://127.0.0.1:8080/api/users/me；CDP status=401；DOM 响应码=401；响应体长度=68；由页面发起=true；截图=`browser/chrome/08-anon-users-me-401.png`
  - API-07 MERCHANT 页面调试 GET /api/merchant/orders：requestId=11896.83；GET http://127.0.0.1:8080/api/merchant/orders；CDP status=200；DOM 响应码=200；响应体长度=79；由页面发起=true；截图=`browser/chrome/09-merchant-merchant-orders-200.png`
  - API-23 CUSTOMER 页面调试 GET /api/orders：requestId=11896.88；GET http://127.0.0.1:8080/api/orders；CDP status=200；DOM 响应码=200；响应体长度=79；由页面发起=true；截图=`browser/chrome/10-customer-orders-200.png`
  - API-17 CUSTOMER 页面调试 GET /api/merchant/products（越权）：requestId=11896.93；GET http://127.0.0.1:8080/api/merchant/products；CDP status=403；DOM 响应码=403；响应体长度=56；由页面发起=true；截图=`browser/chrome/11-customer-merchant-products-403.png`
- 截图清单：
  - `browser/chrome/01-doc-home.png`（已脱敏，maskedValues=0）
  - `browser/chrome/02-api-menu-10-groups-45-apis.png`（已脱敏，maskedValues=0）
  - `browser/chrome/03-api-01-detail.png`（已脱敏，maskedValues=2）
  - `browser/chrome/04-api-01-debug-panel.png`（已脱敏，maskedValues=1）
  - `browser/chrome/05-api-01-login-response-200.png`（已脱敏，maskedValues=2）
  - `browser/chrome/06b-authorize-page.png`（已脱敏，maskedValues=0）
  - `browser/chrome/06-auth-config.png`（已脱敏，maskedValues=2）
  - `browser/chrome/07-admin-admin-orders-200.png`（已脱敏，maskedValues=1）
  - `browser/chrome/08-anon-users-me-401.png`（已脱敏，maskedValues=1）
  - `browser/chrome/09-merchant-merchant-orders-200.png`（已脱敏，maskedValues=3）
  - `browser/chrome/10-customer-orders-200.png`（已脱敏，maskedValues=3）
  - `browser/chrome/11-customer-merchant-products-403.png`（已脱敏，maskedValues=1）
- 控制台错误：0 条；网络失败：0 条；失败原因：无

### Edge（Edg/158.0.4370.61）—— 结论 PASS

- doc.html 首页截图：`browser/edge/01-doc-home.png`
- 接口清单截图（10 模块/45 接口）：`browser/edge/02-api-menu-10-groups-45-apis.png`
- 页面 UI 在线调试会话：
  - API-01 页面 UI 在线执行登录接口：requestId=25256.68；POST http://127.0.0.1:8080/api/auth/login；CDP status=200；DOM 响应码=200；响应体长度=450；由页面发起=true；截图=`browser/edge/05-api-01-login-response-200.png`
  - API-42 ADMIN 页面调试 GET /api/admin/orders：requestId=25256.73；GET http://127.0.0.1:8080/api/admin/orders；CDP status=200；DOM 响应码=200；响应体长度=79；由页面发起=true；截图=`browser/edge/07-admin-admin-orders-200.png`
  - API-12 匿名页面调试 GET /api/users/me：requestId=25256.78；GET http://127.0.0.1:8080/api/users/me；CDP status=401；DOM 响应码=401；响应体长度=68；由页面发起=true；截图=`browser/edge/08-anon-users-me-401.png`
  - API-07 MERCHANT 页面调试 GET /api/merchant/orders：requestId=25256.83；GET http://127.0.0.1:8080/api/merchant/orders；CDP status=200；DOM 响应码=200；响应体长度=79；由页面发起=true；截图=`browser/edge/09-merchant-merchant-orders-200.png`
  - API-23 CUSTOMER 页面调试 GET /api/orders：requestId=25256.88；GET http://127.0.0.1:8080/api/orders；CDP status=200；DOM 响应码=200；响应体长度=79；由页面发起=true；截图=`browser/edge/10-customer-orders-200.png`
  - API-17 CUSTOMER 页面调试 GET /api/merchant/products（越权）：requestId=25256.93；GET http://127.0.0.1:8080/api/merchant/products；CDP status=403；DOM 响应码=403；响应体长度=56；由页面发起=true；截图=`browser/edge/11-customer-merchant-products-403.png`
- 截图清单：
  - `browser/edge/01-doc-home.png`（已脱敏，maskedValues=0）
  - `browser/edge/02-api-menu-10-groups-45-apis.png`（已脱敏，maskedValues=0）
  - `browser/edge/03-api-01-detail.png`（已脱敏，maskedValues=2）
  - `browser/edge/04-api-01-debug-panel.png`（已脱敏，maskedValues=1）
  - `browser/edge/05-api-01-login-response-200.png`（已脱敏，maskedValues=2）
  - `browser/edge/06b-authorize-page.png`（已脱敏，maskedValues=0）
  - `browser/edge/06-auth-config.png`（已脱敏，maskedValues=2）
  - `browser/edge/07-admin-admin-orders-200.png`（已脱敏，maskedValues=1）
  - `browser/edge/08-anon-users-me-401.png`（已脱敏，maskedValues=1）
  - `browser/edge/09-merchant-merchant-orders-200.png`（已脱敏，maskedValues=3）
  - `browser/edge/10-customer-orders-200.png`（已脱敏，maskedValues=3）
  - `browser/edge/11-customer-merchant-products-403.png`（已脱敏，maskedValues=1）
- 控制台错误：0 条；网络失败：0 条；失败原因：无

## 权限验证

§7 要求的 8 条权限验证逐条结果见 [permission-records.md](permission-records.md)。

## 失败 / 阻塞项

- 无

## 夹具清理

- 执行：是；目标：sys_user.id=21（139****8516）；前=1、后=0；订单引用=0
- 说明：按记录 ID 精确删除本轮注册的 CUSTOMER 夹具，未删除其他数据；未停止/重启 8080/5173/3319。
- 错误：无

## 证据文件清单

- `openapi.json`：GET /v3/api-docs 原始响应（真实保存）
- `openapi-swagger-config.json`：GET /v3/api-docs/swagger-config 原始响应（真实保存）
- `openapi-info.json`：OpenAPI 摘要（title/version/servers/securitySchemes/tags/计数）
- `api-matrix.json / api-matrix.md`：45 API 逐项矩阵与统计
- `http-checks.json`：真实 HTTP 检查记录（含期望/实际/结论）
- `http-log.jsonl`：全部真实 HTTP 请求脱敏日志
- `permission-records.md`：§7 权限验证记录
- `browser/<chrome|edge>/*.png`：真实浏览器截图（首页/接口清单/调试面板/三角色在线调试/401/403）
- `browser/<chrome|edge>/{浏览器}-evidence.json`：逐浏览器检查、截图、在线调试会话与结论
- `browser/<chrome|edge>/{浏览器}-console-log.json`：浏览器控制台/网络失败日志
- `browser/<chrome|edge>/{浏览器}-network-debug.json`：页面在线调试请求的 CDP Network 记录
- `attempts.json`：浏览器 UI 自动化尝试与回退记录
- `cleanup-report.json`：CUSTOMER 夹具清理结果
- `defects.json`：FAIL/BLOCKED 与限制
- `summary.md`：本文件
- `raw-run.log`：脚本执行日志

## 限制与边界

- 本脚本不修改产品源码、不执行 Git 写操作、不启动/停止 8080/5173/3319。
- 截图在截图前对页面中的 JWT/密码/Authorization/完整手机号做了脱敏替换（证据中 masked=true），不改变「页面确实发起真实请求并显示真实状态码/正文」的事实；原始值只存在于进程内存。
- 真实 HTTP 检查与浏览器在线调试均打真实后端（dev profile）与隔离 MySQL 3319；未连接 3306。
- 共享 ADMIN/MERCHANT 账号只走成功登录路径；脚本不做失败登录重试，避免触发 5 次失败锁定 10 分钟。
