# Phase 13 最终浏览器验收 summary（Chrome + Edge）

- 生成时间：2026-12-11T13:08:47.838Z
- 数据模式：REAL HTTP backend (Spring Boot :8080) + REAL isolated MySQL :3319; no mock adapter
- 真实前端：http://127.0.0.1:5173（Vite dev server，/api 代理 → http://127.0.0.1:8080）
- 证据目录：reports/final-acceptance-evidence/browser/
- 浏览器：Chrome 版本 `Chrome/158.0.8127.108`；页面矩阵 18/18 页有执行记录
- 浏览器：Edge 版本 `Edg/158.0.4370.61`；页面矩阵 18/18 页有执行记录

## 覆盖矩阵（18 页面 × 3 视口；PASS/FAIL/未执行）

### Chrome（Chrome/158.0.8127.108）

| 页面 | 1366x768 | 1920x1080 | 390x844 |
| --- | --- | --- | --- |
| 首页 / | PASS（18 项） `1366x768-home.png` | PASS（18 项） `1920x1080-home.png` | PASS（20 项） `390x844-home.png` |
| 登录 /login | PASS（15 项） `1366x768-login.png` | PASS（15 项） `1920x1080-login.png` | PASS（15 项） `390x844-login.png` |
| 注册 /register | PASS（13 项） `1366x768-register.png` | PASS（13 项） `1920x1080-register.png` | PASS（13 项） `390x844-register.png` |
| 商家列表 /merchants | PASS（14 项） `1366x768-merchants.png` | PASS（14 项） `1920x1080-merchants.png` | PASS（14 项） `390x844-merchants.png` |
| 商家详情 /merchants/1 | PASS（12 项） `1366x768-merchant-detail.png` | PASS（12 项） `1920x1080-merchant-detail.png` | PASS（12 项） `390x844-merchant-detail.png` |
| 店铺商品 /shop/1 | PASS（13 项） `1366x768-shop.png` | PASS（13 项） `1920x1080-shop.png` | PASS（13 项） `390x844-shop.png` |
| 商品详情 /shop/products/{id} | PASS（13 项） `1366x768-product-detail.png` | PASS（13 项） `1920x1080-product-detail.png` | PASS（13 项） `390x844-product-detail.png` |
| 确认订单 /checkout | PASS（16 项） `1366x768-checkout.png` | PASS（15 项） `1920x1080-checkout.png` | PASS（15 项） `390x844-checkout.png` |
| 我的订单 /orders/mine | PASS（25 项） `1366x768-my-orders.png` | PASS（19 项） `1920x1080-my-orders.png` | PASS（19 项） `390x844-my-orders.png` |
| 个人中心 /profile | PASS（22 项） `1366x768-profile.png` | PASS（14 项） `1920x1080-profile.png` | PASS（14 项） `390x844-profile.png` |
| 商家商品管理 /merchant/products | PASS（19 项） `1366x768-merchant-products.png` | PASS（14 项） `1920x1080-merchant-products.png` | PASS（14 项） `390x844-merchant-products.png` |
| 商家分类管理 /merchant/categories | PASS（13 项） `1366x768-merchant-categories.png` | PASS（10 项） `1920x1080-merchant-categories.png` | PASS（11 项） `390x844-merchant-categories.png` |
| 商家订单管理 /merchant/orders | PASS（21 项） `1366x768-merchant-orders.png` | PASS（18 项） `1920x1080-merchant-orders.png` | PASS（18 项） `390x844-merchant-orders.png` |
| 商家数据统计 /merchant/dashboard | PASS（13 项） `1366x768-merchant-dashboard.png` | PASS（13 项） `1920x1080-merchant-dashboard.png` | PASS（13 项） `390x844-merchant-dashboard.png` |
| 平台商家管理 /admin/merchants | PASS（27 项） `1366x768-admin-merchants.png` | PASS（14 项） `1920x1080-admin-merchants.png` | PASS（14 项） `390x844-admin-merchants.png` |
| 平台用户管理 /admin/users | PASS（18 项） `1366x768-admin-users.png` | PASS（13 项） `1920x1080-admin-users.png` | PASS（13 项） `390x844-admin-users.png` |
| 平台订单 /admin/orders | PASS（19 项） `1366x768-admin-orders.png` | PASS（19 项） `1920x1080-admin-orders.png` | PASS（20 项） `390x844-admin-orders.png` |
| 平台统计 /admin/dashboard | PASS（12 项） `1366x768-admin-dashboard.png` | PASS（12 项） `1920x1080-admin-dashboard.png` | PASS（12 项） `390x844-admin-dashboard.png` |

- 矩阵结果：PASS 54 / FAIL 0 / 未执行 0（共 54 格）
- 断言统计：共 877 条检查，PASS 877，FAIL 0，SKIP 0
- 截图：112 张（页面矩阵 + 交互/状态专项证据）
- 控制台：未捕获异常 0，console.error 0，console.warning 0，环境噪音 1

**截图统计（chrome）**

| 视口 | 页面矩阵截图 | 专项/交互截图 | 合计 |
| --- | --- | --- | --- |
| 1366x768 | 18 | 34 | 52 |
| 1920x1080 | 18 | 12 | 30 |
| 390x844 | 18 | 12 | 30 |
| 合计 | 54 | 58 | 112 |

专项证据截图清单（58 张）：`1366x768--extra-home-search-results.png`、`1366x768--extra-loading-state-merchants.png`、`1366x768--extra-error-state-offline.png`、`1366x768--extra-merchants-search-empty.png`、`1366x768--extra-merchant-detail-not-found.png`、`1366x768--extra-shop-not-found.png`、`1366x768--extra-product-detail-soldout.png`、`1366x768--extra-product-detail-not-found.png`、`1366x768--extra-register-success.png`、`1366x768--extra-checkout-empty.png`、`1366x768--extra-customer-order-submitted.png`、`1366x768--extra-customer-pay-confirm.png`、`1366x768--extra-my-orders-detail.png`、`1366x768--extra-my-orders-search-empty.png`、`1366x768--extra-ui03-customer-before.png`、`1366x768--extra-ui03-merchant-before.png`、`1366x768--extra-ui03-merchant-confirm.png`、`1366x768--extra-ui03-customer-after.png`、`1366x768--extra-ui03-merchant-after.png`、`1366x768--extra-snapshot-order-detail.png`、`1366x768--extra-refresh-requires-login.png`、`1366x768--extra-logout-back-to-login.png`、`1366x768--extra-merchant-order-detail.png`、`1366x768--extra-merchant-order-action-dialog.png`、`1366x768--extra-merchant-product-create-dialog.png`、`1366x768--extra-merchant2-orders.png`、`1366x768--extra-merchant2-products.png`、`1366x768--extra-merchant2-dashboard.png`、`1366x768--extra-admin-merchant-detail.png`、`1366x768--extra-admin-merchant-disable-confirm.png`、`1366x768--extra-admin-merchant-disabled.png`、`1366x768--extra-admin-user-disable-confirm.png`、`1366x768--extra-admin-user-disabled.png`、`1366x768--extra-admin-order-detail-snapshot.png`、`1920x1080--extra-home-search-results.png`、`1920x1080--extra-merchants-search-empty.png`、`1920x1080--extra-merchant-detail-not-found.png`、`1920x1080--extra-shop-not-found.png`、`1920x1080--extra-product-detail-soldout.png`、`1920x1080--extra-product-detail-not-found.png`、`1920x1080--extra-register-duplicate-error.png`、`1920x1080--extra-failure-my-orders.png`、`1920x1080--extra-admin-order-detail-snapshot.png`、`390x844--extra-home-search-results.png`、`390x844--extra-home-mobile-menu.png`、`390x844--extra-merchants-search-empty.png`、`390x844--extra-merchant-detail-not-found.png`、`390x844--extra-shop-not-found.png`、`390x844--extra-product-detail-soldout.png`、`390x844--extra-product-detail-not-found.png`、`390x844--extra-register-duplicate-error.png`、`390x844--extra-failure-my-orders.png`、`390x844--extra-admin-order-detail-snapshot.png`、`1920x1080--extra-checkout-empty.png`、`1920x1080--extra-my-orders-detail.png`、`1920x1080--extra-my-orders-search-empty.png`、`390x844--extra-my-orders-detail.png`、`390x844--extra-my-orders-search-empty.png`

### Edge（Edg/158.0.4370.61）

| 页面 | 1366x768 | 1920x1080 | 390x844 |
| --- | --- | --- | --- |
| 首页 / | PASS（18 项） `1366x768-home.png` | PASS（18 项） `1920x1080-home.png` | PASS（20 项） `390x844-home.png` |
| 登录 /login | PASS（15 项） `1366x768-login.png` | PASS（15 项） `1920x1080-login.png` | PASS（15 项） `390x844-login.png` |
| 注册 /register | PASS（13 项） `1366x768-register.png` | PASS（13 项） `1920x1080-register.png` | PASS（13 项） `390x844-register.png` |
| 商家列表 /merchants | PASS（14 项） `1366x768-merchants.png` | PASS（14 项） `1920x1080-merchants.png` | PASS（14 项） `390x844-merchants.png` |
| 商家详情 /merchants/1 | PASS（12 项） `1366x768-merchant-detail.png` | PASS（12 项） `1920x1080-merchant-detail.png` | PASS（12 项） `390x844-merchant-detail.png` |
| 店铺商品 /shop/1 | PASS（13 项） `1366x768-shop.png` | PASS（13 项） `1920x1080-shop.png` | PASS（13 项） `390x844-shop.png` |
| 商品详情 /shop/products/{id} | PASS（13 项） `1366x768-product-detail.png` | PASS（13 项） `1920x1080-product-detail.png` | PASS（13 项） `390x844-product-detail.png` |
| 确认订单 /checkout | PASS（16 项） `1366x768-checkout.png` | PASS（15 项） `1920x1080-checkout.png` | PASS（15 项） `390x844-checkout.png` |
| 我的订单 /orders/mine | PASS（25 项） `1366x768-my-orders.png` | PASS（19 项） `1920x1080-my-orders.png` | PASS（19 项） `390x844-my-orders.png` |
| 个人中心 /profile | PASS（22 项） `1366x768-profile.png` | PASS（14 项） `1920x1080-profile.png` | PASS（14 项） `390x844-profile.png` |
| 商家商品管理 /merchant/products | PASS（19 项） `1366x768-merchant-products.png` | PASS（14 项） `1920x1080-merchant-products.png` | PASS（14 项） `390x844-merchant-products.png` |
| 商家分类管理 /merchant/categories | PASS（13 项） `1366x768-merchant-categories.png` | PASS（10 项） `1920x1080-merchant-categories.png` | PASS（11 项） `390x844-merchant-categories.png` |
| 商家订单管理 /merchant/orders | PASS（21 项） `1366x768-merchant-orders.png` | PASS（18 项） `1920x1080-merchant-orders.png` | PASS（18 项） `390x844-merchant-orders.png` |
| 商家数据统计 /merchant/dashboard | PASS（13 项） `1366x768-merchant-dashboard.png` | PASS（13 项） `1920x1080-merchant-dashboard.png` | PASS（13 项） `390x844-merchant-dashboard.png` |
| 平台商家管理 /admin/merchants | PASS（27 项） `1366x768-admin-merchants.png` | PASS（14 项） `1920x1080-admin-merchants.png` | PASS（14 项） `390x844-admin-merchants.png` |
| 平台用户管理 /admin/users | PASS（18 项） `1366x768-admin-users.png` | PASS（13 项） `1920x1080-admin-users.png` | PASS（13 项） `390x844-admin-users.png` |
| 平台订单 /admin/orders | PASS（19 项） `1366x768-admin-orders.png` | PASS（19 项） `1920x1080-admin-orders.png` | PASS（20 项） `390x844-admin-orders.png` |
| 平台统计 /admin/dashboard | PASS（12 项） `1366x768-admin-dashboard.png` | PASS（12 项） `1920x1080-admin-dashboard.png` | PASS（12 项） `390x844-admin-dashboard.png` |

- 矩阵结果：PASS 54 / FAIL 0 / 未执行 0（共 54 格）
- 断言统计：共 873 条检查，PASS 873，FAIL 0，SKIP 0
- 截图：112 张（页面矩阵 + 交互/状态专项证据）
- 控制台：未捕获异常 0，console.error 0，console.warning 0，环境噪音 1

**截图统计（edge）**

| 视口 | 页面矩阵截图 | 专项/交互截图 | 合计 |
| --- | --- | --- | --- |
| 1366x768 | 18 | 34 | 52 |
| 1920x1080 | 18 | 12 | 30 |
| 390x844 | 18 | 12 | 30 |
| 合计 | 54 | 58 | 112 |

专项证据截图清单（58 张）：`1366x768--extra-home-search-results.png`、`1366x768--extra-loading-state-merchants.png`、`1366x768--extra-error-state-offline.png`、`1366x768--extra-merchants-search-empty.png`、`1366x768--extra-merchant-detail-not-found.png`、`1366x768--extra-shop-not-found.png`、`1366x768--extra-product-detail-soldout.png`、`1366x768--extra-product-detail-not-found.png`、`1366x768--extra-register-duplicate-error.png`、`1366x768--extra-checkout-empty.png`、`1366x768--extra-customer-order-submitted.png`、`1366x768--extra-customer-pay-confirm.png`、`1366x768--extra-my-orders-detail.png`、`1366x768--extra-my-orders-search-empty.png`、`1366x768--extra-ui03-customer-before.png`、`1366x768--extra-ui03-merchant-before.png`、`1366x768--extra-ui03-merchant-confirm.png`、`1366x768--extra-ui03-customer-after.png`、`1366x768--extra-ui03-merchant-after.png`、`1366x768--extra-snapshot-order-detail.png`、`1366x768--extra-refresh-requires-login.png`、`1366x768--extra-logout-back-to-login.png`、`1366x768--extra-merchant-order-detail.png`、`1366x768--extra-merchant-order-action-dialog.png`、`1366x768--extra-merchant-product-create-dialog.png`、`1366x768--extra-merchant2-orders.png`、`1366x768--extra-merchant2-products.png`、`1366x768--extra-merchant2-dashboard.png`、`1366x768--extra-admin-merchant-detail.png`、`1366x768--extra-admin-merchant-disable-confirm.png`、`1366x768--extra-admin-merchant-disabled.png`、`1366x768--extra-admin-user-disable-confirm.png`、`1366x768--extra-admin-user-disabled.png`、`1366x768--extra-admin-order-detail-snapshot.png`、`1920x1080--extra-home-search-results.png`、`1920x1080--extra-merchants-search-empty.png`、`1920x1080--extra-merchant-detail-not-found.png`、`1920x1080--extra-shop-not-found.png`、`1920x1080--extra-product-detail-soldout.png`、`1920x1080--extra-product-detail-not-found.png`、`1920x1080--extra-register-duplicate-error.png`、`1920x1080--extra-failure-my-orders.png`、`1920x1080--extra-admin-order-detail-snapshot.png`、`390x844--extra-home-search-results.png`、`390x844--extra-home-mobile-menu.png`、`390x844--extra-merchants-search-empty.png`、`390x844--extra-merchant-detail-not-found.png`、`390x844--extra-shop-not-found.png`、`390x844--extra-product-detail-soldout.png`、`390x844--extra-product-detail-not-found.png`、`390x844--extra-register-duplicate-error.png`、`390x844--extra-failure-my-orders.png`、`390x844--extra-admin-order-detail-snapshot.png`、`1920x1080--extra-checkout-empty.png`、`1920x1080--extra-my-orders-detail.png`、`1920x1080--extra-my-orders-search-empty.png`、`390x844--extra-my-orders-detail.png`、`390x844--extra-my-orders-search-empty.png`

## 客户端信息与环境

- chrome：浏览器版本 `Chrome/158.0.8127.108`；Node v24.20.0；路由源文件 SHA-256 `62939d5d2d6ba0c6…`；HomeView SHA-256 `40d45718b9ddb335…`
- edge：浏览器版本 `Edg/158.0.4370.61`；Node v24.20.0；路由源文件 SHA-256 `62939d5d2d6ba0c6…`；HomeView SHA-256 `40d45718b9ddb335…`
- 隔离数据源：127.0.0.1:3319 / cake_order_system_phase13_test；后端 127.0.0.1:8080 真实 JAR；无 Mock API。
- 页面注入钩子：Vite HMR reload 拦截（仅开发服务器重连，不影响业务请求）；无头多标签 visibility 固定 visible（DOM 模拟）。

## UI-03 订单 3 秒自动刷新证据

| 浏览器 | 视口 | 订单ID | 点击确认接单 | 商家端更新 | 顾客页更新 | 自动刷新延迟 | 轮询请求 | 顾客页交互 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chrome Chrome/158.0.8127.108 | 1366x768 | 207 | 2026-12-11T12:59:10.988Z | 131ms | 2026-12-11T12:59:12.204Z | **1216ms** | 1 次 GET /api/orders | 0 |
| edge Edg/158.0.4370.61 | 1366x768 | 276 | 2026-12-11T13:02:25.710Z | 139ms | 2026-12-11T13:02:27.097Z | **1387ms** | 1 次 GET /api/orders | 0 |

前置：顾客通过真实 UI 完成「加购 → 确认订单 → 提交订单 → 模拟支付（跳转待接单）」；商家通过真实 UI 登录 /merchant/orders → 点击「接单」→ 确认弹窗 → 确认；顾客 /orders/mine 页面在无任何手动操作下由 3 秒轮询自动更新为「待制作」，并出现状态更新提醒。

## 专项证据

### Chrome 专项

- TC-5 退出登录：4/4 PASS
- TC-29 历史快照：8/8 PASS
- TC-39 平台商家启停：6/6 PASS
- TC-40 平台用户启停：4/4 PASS
- 权限与守卫：27/27 PASS
- 键盘与弹窗：16/16 PASS
- 加载/错误/空态：87/87 PASS
- 刷新行为：3/3 PASS
- 双商家隔离：4/4 PASS

### Edge 专项

- TC-5 退出登录：4/4 PASS
- TC-29 历史快照：8/8 PASS
- TC-39 平台商家启停：6/6 PASS
- TC-40 平台用户启停：4/4 PASS
- 权限与守卫：27/27 PASS
- 键盘与弹窗：16/16 PASS
- 加载/错误/空态：87/87 PASS
- 刷新行为：3/3 PASS
- 双商家隔离：4/4 PASS

## 控制台与网络

- chrome：未捕获异常 0，console.error 0，console.warning 0，环境噪音 1（明细见 chrome-console-log.json）
- chrome：网络失败/5xx 明细见 chrome-network-log.json（CDP 离线模拟期间产生的 net::ERR_* 已归类为环境噪音，不计为产品缺陷）
- edge：未捕获异常 0，console.error 0，console.warning 0，环境噪音 1（明细见 edge-console-log.json）
- edge：网络失败/5xx 明细见 edge-network-log.json（CDP 离线模拟期间产生的 net::ERR_* 已归类为环境噪音，不计为产品缺陷）

## 缺陷与待确认项

- 未发现导致矩阵 FAIL 的 UI/功能缺陷；未捕获异常 0。

## 复现方式

- 全量：`cd frontend && node src/shop/final-browser-acceptance.mjs --browsers=chrome,edge --sizes=1366x768,1920x1080,390x844`
- 首页增量复测：`node src/shop/final-browser-acceptance.mjs --pages=home`（会把最新首页证据合并进既有 checks.json/summary.md）
- 静态自检：`node src/shop/final-browser-acceptance.mjs --dry-run`；前置为 Lead 维护的 http://127.0.0.1:5173（Vite，/api 代理 8080）与真实后端 8080 + 隔离 MySQL 3319。
- 运行前置（脚本不自行启动/停止）：Vite dev server、真实 Spring Boot JAR、隔离 MySQL、本机 Chrome/Edge、Node.js 24.20.0；脚本只用真实 HTTP/浏览器操作，无 Mock API。

## 数据夹具

- chrome：ADMIN 后四位 0000；商家1 merchantId=1；商品 productId=8；顾客A 后四位 0004（本轮由 浏览器 /register 真实注册）；顾客B 后四位 0002；第二商家 merchantId=10（商品 productId=128）；TC-29 快照订单 orderId=206；UI-03 订单 207
- edge：ADMIN 后四位 0000；商家1 merchantId=1；商品 productId=8；顾客A 后四位 0004（本轮由 复用已注册账号）；顾客B 后四位 0002；第二商家 merchantId=10（商品 productId=128）；TC-29 快照订单 orderId=206；UI-03 订单 276
- 以上数据全部通过真实后端 HTTP API/真实浏览器 UI 创建，未使用 Mock；证据不包含密码与 Authorization。

## 脚本自身问题修复与重跑记录（人工补记，2026-12-11T21:10+08:00）

- 首次全量运行（Chrome+Edge × 3 视口）在 1920×1080 与 390×844 的 /orders/mine 各出现 1 项 FAIL：“页面验收流程未中断：等待超时：我的订单 /orders/mine 就绪”，失败截图为 `1920x1080--extra-failure-my-orders.png`、`390x844--extra-failure-my-orders.png`，截图内容停留在确认订单 /checkout。
- 定位结论：**验收脚本自身缺陷，不是产品页面/功能缺陷**。根因：第 2/3 个视口复用第 1 个视口的订单上下文时未再提交订单，但脚本把 `createdOrder` 跨视口残留，跳过了 `page.spaPush('/orders/mine')`，导致检查停留在 /checkout 并等待超时。
- 修复：脚本改为仅 1366×768 复用本次 UI 订单；其它视口先执行 `page.spaPush('/orders/mine')` 再检查（修复文件 frontend/src/shop/final-browser-acceptance.mjs，未修改产品源码）。
- 重跑：`node src/shop/final-browser-acceptance.mjs --pages=my-orders --sizes=1920x1080,390x844`，Chrome+Edge 共 8 个“页面×视口”组合全部 PASS（各 19 项检查），证据按“同页面同视口覆盖、其余保留”合并回 checks.json 与 summary.md。
- 合并后最终矩阵：Chrome 54/54 PASS，Edge 54/54 PASS；FAIL 断言 0；未捕获异常 0；console.error 0；console.warning 0。
- 旧失败截图保留在证据目录作为过程记录；页面矩阵截图命名 `<宽>x<高>-<页面>.png`，专项/过程截图命名为 `<宽>x<高>--extra-<说明>.png`（脚本对 extra 前缀保留双连字符）。

## 预期内的 4xx / 网络中断（非产品缺陷）

- 唯一 `failed` 请求：错误态专项在 CDP 离线模拟下对 /api/merchants 的请求（net::ERR_INTERNET_DISCONNECTED），用于验证页面离线错误提示与“重新加载”恢复，属于设计内测试。
- 4xx 均为设计内错误态验证：`/api/merchants/999999999`、`/api/products/999999999`、无效店铺对应的 `/api/products`、`/api/categories`（页面错误态验证）；`/api/auth/register` 4xx 为已注册手机号的重复注册错误提示验证；`/favicon.ico` 404 为浏览器默认请求（index.html 未配置 favicon，观察项，不影响功能）。
- 控制台 environment-noise 均为 Vite HMR/DevTools 提示与上述离线模拟产生的 net::ERR_*，未计入产品缺陷。

## 未覆盖/边界说明

- 3 秒自动刷新为非强实时（轮询周期 3 秒）：实测 UI-03 自动刷新延迟 Chrome 1216ms、Edge 1387ms（均 ≤3 秒），数据见上表。
- 浏览器请求全部经真实 Vite 代理访问真实后端；JavaScript 文件/图片等静态资源由真实 Vite dev server 提供；无 Mock API、无 token 注入代替登录（所有角色均通过真实 UI 表单登录，除数据夹具准备阶段使用真实 HTTP API 创建数据）。

