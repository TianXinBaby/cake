# TC-37 Knife4j/OpenAPI 45 API 矩阵

- 生成时间：2026-12-11T14:45:37.531Z
- 后端：http://127.0.0.1:8080
- OpenAPI：http://127.0.0.1:8080/v3/api-docs（原始响应见 [openapi.json](openapi.json)）
- 接口文档：http://127.0.0.1:8080/doc.html
- 运行标识：KJ20261211144537

## 判定规则

逐项对比三维来源：① 需求/README 的 45 API 期望清单 + 负责人 Phase 13.1 任务书确认的 10 个 tag 与鉴权口径 ② 真实 `GET /v3/api-docs` 响应 ③ 后端控制器源码中的真实路由。method/path/operationId 必须严格一致；10 个 tag 名称必须与任务书一致（后端实际实现带「1.」～「10.」序号前缀，比较时归一化序号前缀）；公开接口 7 个不得声明 security、其余 38 个必须声明 bearerAuth。任一不一致即 FAIL。

## 总览

| 指标 | 值 |
| --- | --- |
| 期望 API 数 | 45 |
| 期望业务路径数（45 个 method+path 去重） | 37 |
| 矩阵 PASS / FAIL / 合计 | 45 / 0 / 45 |
| OpenAPI 业务 path 数 | 37 |
| OpenAPI 业务 operation 数 | 45 |
| OpenAPI 文档端点 operation 数（已排除出业务统计） | 0 |
| OpenAPI tag 数 | 10 |
| operationId 不匹配 | 0 |
| 重复 operationId | [] |
| 控制器源码路由缺失 | 0 |
| 矩阵总结论 | **PASS** |

## 45 API 逐项矩阵

| API | Method | Path | 期望鉴权 | 控制器源码路由 | OpenAPI 存在 | 实际操作 | operationId | tag | security | 期望模块 | 结论 | 原因 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| API-01 | POST | `/api/auth/login` | PUBLIC | 存在（backend/src/main/java/com/cake/platform/controller/auth/AuthController.java:54） | 是 | POST /api/auth/login | API-01 | ["1. 用户认证与个人资料"] | 否 | 用户认证与个人资料 | PASS | - |
| API-02 | GET | `/api/products` | PUBLIC | 存在（backend/src/main/java/com/cake/platform/controller/catalog/PublicCatalogController.java:54） | 是 | GET /api/products | API-02 | ["2. 公开商家与商品浏览"] | 否 | 公开商家与商品浏览 | PASS | - |
| API-03 | POST | `/api/merchant/products` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:86） | 是 | POST /api/merchant/products | API-03 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-04 | PUT | `/api/merchant/products/{id}` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:116） | 是 | PUT /api/merchant/products/{id} | API-04 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-05 | DELETE | `/api/merchant/products/{id}` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:133） | 是 | DELETE /api/merchant/products/{id} | API-05 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-06 | POST | `/api/orders` | CUSTOMER | 存在（backend/src/main/java/com/cake/platform/controller/order/CustomerOrderController.java:56） | 是 | POST /api/orders | API-06 | ["3. 顾客订单及模拟支付"] | 是（bearerAuth） | 顾客订单及模拟支付 | PASS | - |
| API-07 | GET | `/api/merchant/orders` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/order/MerchantOrderController.java:72） | 是 | GET /api/merchant/orders | API-07 | ["5. 商家订单履约"] | 是（bearerAuth） | 商家订单履约 | PASS | - |
| API-08 | PATCH | `/api/merchant/orders/{id}/status` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/order/MerchantOrderController.java:126） | 是 | PATCH /api/merchant/orders/{id}/status | API-08 | ["5. 商家订单履约"] | 是（bearerAuth） | 商家订单履约 | PASS | - |
| API-09 | GET | `/api/merchant/stats/sales` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/stats/MerchantStatisticsController.java:52） | 是 | GET /api/merchant/stats/sales | API-09 | ["6. 商家销售统计"] | 是（bearerAuth） | 商家销售统计 | PASS | - |
| API-10 | POST | `/api/auth/register` | PUBLIC | 存在（backend/src/main/java/com/cake/platform/controller/auth/AuthController.java:38） | 是 | POST /api/auth/register | API-10 | ["1. 用户认证与个人资料"] | 否 | 用户认证与个人资料 | PASS | - |
| API-11 | POST | `/api/auth/logout` | LOGIN | 存在（backend/src/main/java/com/cake/platform/controller/auth/AuthController.java:68） | 是 | POST /api/auth/logout | API-11 | ["1. 用户认证与个人资料"] | 是（bearerAuth） | 用户认证与个人资料 | PASS | - |
| API-12 | GET | `/api/users/me` | LOGIN | 存在（backend/src/main/java/com/cake/platform/controller/user/UserController.java:33） | 是 | GET /api/users/me | API-12 | ["1. 用户认证与个人资料"] | 是（bearerAuth） | 用户认证与个人资料 | PASS | - |
| API-13 | PATCH | `/api/users/me` | LOGIN | 存在（backend/src/main/java/com/cake/platform/controller/user/UserController.java:45） | 是 | PATCH /api/users/me | API-13 | ["1. 用户认证与个人资料"] | 是（bearerAuth） | 用户认证与个人资料 | PASS | - |
| API-14 | PATCH | `/api/users/me/password` | LOGIN | 存在（backend/src/main/java/com/cake/platform/controller/user/UserController.java:59） | 是 | PATCH /api/users/me/password | API-14 | ["1. 用户认证与个人资料"] | 是（bearerAuth） | 用户认证与个人资料 | PASS | - |
| API-15 | GET | `/api/products/{id}` | PUBLIC | 存在（backend/src/main/java/com/cake/platform/controller/catalog/PublicCatalogController.java:65） | 是 | GET /api/products/{id} | API-15 | ["2. 公开商家与商品浏览"] | 否 | 公开商家与商品浏览 | PASS | - |
| API-16 | GET | `/api/categories` | PUBLIC | 存在（backend/src/main/java/com/cake/platform/controller/catalog/PublicCatalogController.java:81） | 是 | GET /api/categories | API-16 | ["2. 公开商家与商品浏览"] | 否 | 公开商家与商品浏览 | PASS | - |
| API-17 | GET | `/api/merchant/products` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:70） | 是 | GET /api/merchant/products | API-17 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-18 | GET | `/api/merchant/products/{id}` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:101） | 是 | GET /api/merchant/products/{id} | API-18 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-19 | GET | `/api/merchant/categories` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:185） | 是 | GET /api/merchant/categories | API-19 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-20 | POST | `/api/merchant/categories` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:201） | 是 | POST /api/merchant/categories | API-20 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-21 | PUT | `/api/merchant/categories/{id}` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:217） | 是 | PUT /api/merchant/categories/{id} | API-21 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-22 | DELETE | `/api/merchant/categories/{id}` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:234） | 是 | DELETE /api/merchant/categories/{id} | API-22 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-23 | GET | `/api/orders` | CUSTOMER | 存在（backend/src/main/java/com/cake/platform/controller/order/CustomerOrderController.java:93） | 是 | GET /api/orders | API-23 | ["3. 顾客订单及模拟支付"] | 是（bearerAuth） | 顾客订单及模拟支付 | PASS | - |
| API-24 | GET | `/api/orders/{id}` | CUSTOMER | 存在（backend/src/main/java/com/cake/platform/controller/order/CustomerOrderController.java:104） | 是 | GET /api/orders/{id} | API-24 | ["3. 顾客订单及模拟支付"] | 是（bearerAuth） | 顾客订单及模拟支付 | PASS | - |
| API-25 | POST | `/api/orders/{id}/payment` | CUSTOMER | 存在（backend/src/main/java/com/cake/platform/controller/order/CustomerOrderController.java:120） | 是 | POST /api/orders/{id}/payment | API-25 | ["3. 顾客订单及模拟支付"] | 是（bearerAuth） | 顾客订单及模拟支付 | PASS | - |
| API-26 | POST | `/api/orders/{id}/cancel` | CUSTOMER | 存在（backend/src/main/java/com/cake/platform/controller/order/CustomerOrderController.java:138） | 是 | POST /api/orders/{id}/cancel | API-26 | ["3. 顾客订单及模拟支付"] | 是（bearerAuth） | 顾客订单及模拟支付 | PASS | - |
| API-27 | GET | `/api/merchant/orders/{id}` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/order/MerchantOrderController.java:83） | 是 | GET /api/merchant/orders/{id} | API-27 | ["5. 商家订单履约"] | 是（bearerAuth） | 商家订单履约 | PASS | - |
| API-28 | POST | `/api/merchant/orders/{id}/cancel` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/order/MerchantOrderController.java:111） | 是 | POST /api/merchant/orders/{id}/cancel | API-28 | ["5. 商家订单履约"] | 是（bearerAuth） | 商家订单履约 | PASS | - |
| API-29 | PATCH | `/api/merchant/products/{id}/stock` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:148） | 是 | PATCH /api/merchant/products/{id}/stock | API-29 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-30 | PATCH | `/api/merchant/products/{id}/status` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:166） | 是 | PATCH /api/merchant/products/{id}/status | API-30 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-31 | PATCH | `/api/merchant/categories/{id}/status` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/catalog/MerchantCatalogController.java:248） | 是 | PATCH /api/merchant/categories/{id}/status | API-31 | ["4. 商家商品、分类和库存"] | 是（bearerAuth） | 商家商品、分类和库存 | PASS | - |
| API-32 | GET | `/api/merchant/stats/hot-products` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/stats/MerchantStatisticsController.java:73） | 是 | GET /api/merchant/stats/hot-products | API-32 | ["6. 商家销售统计"] | 是（bearerAuth） | 商家销售统计 | PASS | - |
| API-33 | GET | `/api/merchants` | PUBLIC | 存在（backend/src/main/java/com/cake/platform/controller/merchant/PublicMerchantController.java:46） | 是 | GET /api/merchants | API-33 | ["2. 公开商家与商品浏览"] | 否 | 公开商家与商品浏览 | PASS | - |
| API-34 | GET | `/api/merchants/{id}` | PUBLIC | 存在（backend/src/main/java/com/cake/platform/controller/merchant/PublicMerchantController.java:57） | 是 | GET /api/merchants/{id} | API-34 | ["2. 公开商家与商品浏览"] | 否 | 公开商家与商品浏览 | PASS | - |
| API-35 | GET | `/api/admin/merchants` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/admin/AdminController.java:49） | 是 | GET /api/admin/merchants | API-35 | ["7. 平台商家管理"] | 是（bearerAuth） | 平台商家管理 | PASS | - |
| API-36 | POST | `/api/admin/merchants` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/admin/AdminController.java:62） | 是 | POST /api/admin/merchants | API-36 | ["7. 平台商家管理"] | 是（bearerAuth） | 平台商家管理 | PASS | - |
| API-37 | PUT | `/api/admin/merchants/{id}` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/admin/AdminController.java:79） | 是 | PUT /api/admin/merchants/{id} | API-37 | ["7. 平台商家管理"] | 是（bearerAuth） | 平台商家管理 | PASS | - |
| API-38 | PATCH | `/api/admin/merchants/{id}/status` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/admin/AdminController.java:94） | 是 | PATCH /api/admin/merchants/{id}/status | API-38 | ["7. 平台商家管理"] | 是（bearerAuth） | 平台商家管理 | PASS | - |
| API-39 | GET | `/api/admin/users` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/admin/AdminController.java:120） | 是 | GET /api/admin/users | API-39 | ["8. 平台用户管理"] | 是（bearerAuth） | 平台用户管理 | PASS | - |
| API-40 | PATCH | `/api/admin/users/{id}/status` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/admin/AdminController.java:131） | 是 | PATCH /api/admin/users/{id}/status | API-40 | ["8. 平台用户管理"] | 是（bearerAuth） | 平台用户管理 | PASS | - |
| API-41 | POST | `/api/merchant/orders/{id}/accept` | MERCHANT | 存在（backend/src/main/java/com/cake/platform/controller/order/MerchantOrderController.java:96） | 是 | POST /api/merchant/orders/{id}/accept | API-41 | ["5. 商家订单履约"] | 是（bearerAuth） | 商家订单履约 | PASS | - |
| API-42 | GET | `/api/admin/orders` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/order/AdminOrderController.java:67） | 是 | GET /api/admin/orders | API-42 | ["9. 平台订单查询"] | 是（bearerAuth） | 平台订单查询 | PASS | - |
| API-43 | GET | `/api/admin/orders/{id}` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/order/AdminOrderController.java:77） | 是 | GET /api/admin/orders/{id} | API-43 | ["9. 平台订单查询"] | 是（bearerAuth） | 平台订单查询 | PASS | - |
| API-44 | GET | `/api/admin/stats/sales` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/stats/AdminStatisticsController.java:55） | 是 | GET /api/admin/stats/sales | API-44 | ["10. 平台销售统计"] | 是（bearerAuth） | 平台销售统计 | PASS | - |
| API-45 | GET | `/api/admin/stats/hot-products` | ADMIN | 存在（backend/src/main/java/com/cake/platform/controller/stats/AdminStatisticsController.java:79） | 是 | GET /api/admin/stats/hot-products | API-45 | ["10. 平台销售统计"] | 是（bearerAuth） | 平台销售统计 | PASS | - |

## 10 模块 / tag 分组一致性

| 模块 | 期望 API | 实际 tag | 结论 |
| --- | --- | --- | --- |
| 用户认证与个人资料 | API-01,API-10,API-11,API-12,API-13,API-14 | ["1. 用户认证与个人资料"] | PASS |
| 公开商家与商品浏览 | API-02,API-15,API-16,API-33,API-34 | ["2. 公开商家与商品浏览"] | PASS |
| 顾客订单及模拟支付 | API-06,API-23,API-24,API-25,API-26 | ["3. 顾客订单及模拟支付"] | PASS |
| 商家商品、分类和库存 | API-03,API-04,API-05,API-17,API-18,API-19,API-20,API-21,API-22,API-29,API-30,API-31 | ["4. 商家商品、分类和库存"] | PASS |
| 商家订单履约 | API-07,API-08,API-27,API-28,API-41 | ["5. 商家订单履约"] | PASS |
| 商家销售统计 | API-09,API-32 | ["6. 商家销售统计"] | PASS |
| 平台商家管理 | API-35,API-36,API-37,API-38 | ["7. 平台商家管理"] | PASS |
| 平台用户管理 | API-39,API-40 | ["8. 平台用户管理"] | PASS |
| 平台订单查询 | API-42,API-43 | ["9. 平台订单查询"] | PASS |
| 平台销售统计 | API-44,API-45 | ["10. 平台销售统计"] | PASS |

- OpenAPI 实际 tag 集合（10 个）：`4. 商家商品、分类和库存`、`7. 平台商家管理`、`3. 顾客订单及模拟支付`、`5. 商家订单履约`、`1. 用户认证与个人资料`、`8. 平台用户管理`、`2. 公开商家与商品浏览`、`6. 商家销售统计`、`10. 平台销售统计`、`9. 平台订单查询`
- tag 分组与 10 模块集合对比结论：**PASS**

## OpenAPI 业务路径清单（45 条，已排除文档端点）

- `/api/admin/merchants`
- `/api/admin/merchants/{id}`
- `/api/admin/merchants/{id}/status`
- `/api/admin/orders`
- `/api/admin/orders/{id}`
- `/api/admin/stats/hot-products`
- `/api/admin/stats/sales`
- `/api/admin/users`
- `/api/admin/users/{id}/status`
- `/api/auth/login`
- `/api/auth/logout`
- `/api/auth/register`
- `/api/categories`
- `/api/merchant/categories`
- `/api/merchant/categories/{id}`
- `/api/merchant/categories/{id}/status`
- `/api/merchant/orders`
- `/api/merchant/orders/{id}`
- `/api/merchant/orders/{id}/accept`
- `/api/merchant/orders/{id}/cancel`
- `/api/merchant/orders/{id}/status`
- `/api/merchant/products`
- `/api/merchant/products/{id}`
- `/api/merchant/products/{id}/status`
- `/api/merchant/products/{id}/stock`
- `/api/merchant/stats/hot-products`
- `/api/merchant/stats/sales`
- `/api/merchants`
- `/api/merchants/{id}`
- `/api/orders`
- `/api/orders/{id}`
- `/api/orders/{id}/cancel`
- `/api/orders/{id}/payment`
- `/api/products`
- `/api/products/{id}`
- `/api/users/me`
- `/api/users/me/password`

## 文档端点（不计入业务接口统计）

- 无

## securitySchemes

| 名称 | type | scheme | bearerFormat | in | headerName |
| --- | --- | --- | --- | --- | --- |
| bearerAuth | http | bearer | JWT |  |  |
