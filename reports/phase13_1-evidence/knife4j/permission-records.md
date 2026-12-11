# TC-37 §7 权限验证记录（Knife4j/OpenAPI 在线调试 + 真实 HTTP）

- 生成时间：2026-12-11T14:47:29.991Z
- 后端：http://127.0.0.1:8080（真实 JAR）
- OpenAPI：http://127.0.0.1:8080/v3/api-docs
- 权限证据同时覆盖：真实 HTTP 调用（http-checks.json/http-log.jsonl）与真实 Chrome/Edge 页面 UI 在线调试（browser/<browser>/）

| # | 权限验证点 | 期望 | 结果 | 实际（脱敏） | 证据 |
| --- | --- | --- | --- | --- | --- |
| 1 | 匿名公开接口可访问 | GET /api/merchants 等公开接口无需登录返回 200，OpenAPI 未声明 security | PASS | HTTP-PUBLIC-MERCHANTS: HTTP 200 / code 200 / msg=- / 10ms / records=1 | HTTP-PUBLIC-MERCHANTS（http-log.jsonl http:#8）<br>api-matrix.json：API-02/15/16/33/34 的 security 为空 |
| 2 | CUSTOMER 仅本人数据 | CUSTOMER token 查询本人订单返回 200；页面 UI 在线调试同样 200 | PASS | HTTP-CUSTOMER-ORDERS: HTTP 200 / code 200 / msg=- / 17ms；API-23-status: CDP status=200 DOM 响应码=200 状态栏=显示说明响应码:200耗时:20ms大小:79 B；API-23-status: CDP status=200 DOM 响应码=200 状态栏=显示说明响应码:200耗时:17ms大小:79 B | HTTP-CUSTOMER-ORDERS（http-log.jsonl http:#18）<br>browser/chrome/chrome-evidence.json 检查项 API-23-status<br>browser/edge/edge-evidence.json 检查项 API-23-status<br>browser/chrome/10-customer-orders-200.png<br>browser/edge/10-customer-orders-200.png |
| 3 | MERCHANT 仅本店数据 | MERCHANT token 查询本店订单返回 200；页面 UI 在线调试同样 200 | PASS | HTTP-MERCHANT-ORDERS: HTTP 200 / code 200 / msg=- / 15ms；API-07-status: CDP status=200 DOM 响应码=200 状态栏=显示说明响应码:200耗时:22ms大小:79 B；API-07-status: CDP status=200 DOM 响应码=200 状态栏=显示说明响应码:200耗时:21ms大小:79 B | HTTP-MERCHANT-ORDERS（http-log.jsonl http:#19）<br>browser/chrome/chrome-evidence.json 检查项 API-07-status<br>browser/edge/edge-evidence.json 检查项 API-07-status<br>browser/chrome/09-merchant-merchant-orders-200.png<br>browser/edge/09-merchant-merchant-orders-200.png |
| 4 | ADMIN 平台数据 | ADMIN token 查询平台订单返回 200；页面 UI 在线调试同样 200 | PASS | HTTP-ADMIN-ORDERS: HTTP 200 / code 200 / msg=- / 15ms；API-42-status: CDP status=200 DOM 响应码=200 状态栏=显示说明响应码:200耗时:19ms大小:79 B；API-42-status: CDP status=200 DOM 响应码=200 状态栏=显示说明响应码:200耗时:19ms大小:79 B | HTTP-ADMIN-ORDERS（http-log.jsonl http:#20）<br>browser/chrome/chrome-evidence.json 检查项 API-42-status<br>browser/edge/edge-evidence.json 检查项 API-42-status<br>browser/chrome/07-admin-admin-orders-200.png<br>browser/edge/07-admin-admin-orders-200.png |
| 5 | 未认证拒绝 | 无 token 访问受保护接口返回 401（code 40102）；页面 UI 同样 401 | PASS | HTTP-UNAUTH-ME: HTTP 401 / code 40102 / msg=- / 13ms；HTTP-UNAUTH-ADMIN-ORDERS: HTTP 401 / code 40102 / msg=- / 1ms；API-12-status: CDP status=401 DOM 响应码=401 状态栏=显示说明响应码:401耗时:17ms大小:68 B；API-12-status: CDP status=401 DOM 响应码=401 状态栏=显示说明响应码:401耗时:17ms大小:68 B | HTTP-UNAUTH-ME（http-log.jsonl http:#13）<br>HTTP-UNAUTH-ADMIN-ORDERS（http-log.jsonl http:#14）<br>browser/chrome/chrome-evidence.json 检查项 API-12-status<br>browser/edge/edge-evidence.json 检查项 API-12-status<br>browser/chrome/08-anon-users-me-401.png<br>browser/edge/08-anon-users-me-401.png |
| 6 | CUSTOMER 越权拒绝 | CUSTOMER token 调商家接口返回 403（code 40302）；页面 UI 同样 403 | PASS | HTTP-CUSTOMER-TO-MERCHANT: HTTP 403 / code 40302 / msg=- / 2ms；API-17-status: CDP status=403 DOM 响应码=403 状态栏=显示说明响应码:403耗时:23ms大小:56 B；API-17-status: CDP status=403 DOM 响应码=403 状态栏=显示说明响应码:403耗时:16ms大小:56 B | HTTP-CUSTOMER-TO-MERCHANT（http-log.jsonl http:#15）<br>browser/chrome/chrome-evidence.json 检查项 API-17-status<br>browser/edge/edge-evidence.json 检查项 API-17-status<br>browser/chrome/11-customer-merchant-products-403.png<br>browser/edge/11-customer-merchant-products-403.png |
| 7 | MERCHANT 越权拒绝 | MERCHANT token 调平台接口返回 403（code 40302） | PASS | HTTP-MERCHANT-TO-ADMIN: HTTP 403 / code 40302 / msg=- / 12ms | HTTP-MERCHANT-TO-ADMIN（http-log.jsonl http:#16） |
| 8 | ADMIN 不得履约 | ADMIN token 调商家履约接口返回 403（code 40302） | PASS | HTTP-ADMIN-ACCEPT: HTTP 403 / code 40302 / msg=- / 17ms | HTTP-ADMIN-ACCEPT（http-log.jsonl http:#17） |

## OpenAPI security 声明（逐 API 参考 api-matrix.md）

| API | security 声明 | 声明键 |
| --- | --- | --- |
| API-01 | 否 | [] |
| API-02 | 否 | [] |
| API-03 | 是 | ["bearerAuth"] |
| API-04 | 是 | ["bearerAuth"] |
| API-05 | 是 | ["bearerAuth"] |
| API-06 | 是 | ["bearerAuth"] |
| API-07 | 是 | ["bearerAuth"] |
| API-08 | 是 | ["bearerAuth"] |
| API-09 | 是 | ["bearerAuth"] |
| API-10 | 否 | [] |
| API-11 | 是 | ["bearerAuth"] |
| API-12 | 是 | ["bearerAuth"] |
| API-13 | 是 | ["bearerAuth"] |
| API-14 | 是 | ["bearerAuth"] |
| API-15 | 否 | [] |
| API-16 | 否 | [] |
| API-17 | 是 | ["bearerAuth"] |
| API-18 | 是 | ["bearerAuth"] |
| API-19 | 是 | ["bearerAuth"] |
| API-20 | 是 | ["bearerAuth"] |
| API-21 | 是 | ["bearerAuth"] |
| API-22 | 是 | ["bearerAuth"] |
| API-23 | 是 | ["bearerAuth"] |
| API-24 | 是 | ["bearerAuth"] |
| API-25 | 是 | ["bearerAuth"] |
| API-26 | 是 | ["bearerAuth"] |
| API-27 | 是 | ["bearerAuth"] |
| API-28 | 是 | ["bearerAuth"] |
| API-29 | 是 | ["bearerAuth"] |
| API-30 | 是 | ["bearerAuth"] |
| API-31 | 是 | ["bearerAuth"] |
| API-32 | 是 | ["bearerAuth"] |
| API-33 | 否 | [] |
| API-34 | 否 | [] |
| API-35 | 是 | ["bearerAuth"] |
| API-36 | 是 | ["bearerAuth"] |
| API-37 | 是 | ["bearerAuth"] |
| API-38 | 是 | ["bearerAuth"] |
| API-39 | 是 | ["bearerAuth"] |
| API-40 | 是 | ["bearerAuth"] |
| API-41 | 是 | ["bearerAuth"] |
| API-42 | 是 | ["bearerAuth"] |
| API-43 | 是 | ["bearerAuth"] |
| API-44 | 是 | ["bearerAuth"] |
| API-45 | 是 | ["bearerAuth"] |
