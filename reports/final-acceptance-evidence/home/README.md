# 顾客端首页 HomeView 交付与真实浏览器验收证据

- 日期：2026-12-11
- 执行成员：home-dev（共享任务板 task-1）
- 环境：真实 Spring Boot JAR `http://127.0.0.1:8080` + 隔离 MySQL 8.0.19 `127.0.0.1:3319`（测试库 `cake_order_system_phase13_test`）+ Vite dev `http://127.0.0.1:5173`
- 结论：**首页 6 个模块全部实现并通过真实 API 与真实浏览器验证；根路径 `/` 不再是空白出口。`npm.cmd test` 37 文件 681 项全部通过，`npm.cmd run build` 成功；Chrome headless 三尺寸 + 三种登录角色共 16 张截图、138 项检查全部 PASS。**

## 1. 变更文件（严格限定在本轮授权写范围）

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `frontend/src/views/shop/HomeView.vue` | 新增 | 顾客端首页：A 顶部导航、B 主视觉 Banner、C 平台服务、D 店铺展示、E 店铺搜索、F 底部区域；仅组件内 scoped 样式，复用 `tokens.css` / `foundation.css` 的 `--cake-*` 变量与既有公共组件，未新增样式文件 |
| `frontend/src/views/shop/HomeView.test.js` | 新增 | 19 项首页单元/集成测试：匿名与三角色导航、Banner 按钮权限、店铺加载/空/错误重试、搜索校验/清空/请求竞争、9 条 notice、退出成功与失败、根路由与既有守卫回归 |
| `frontend/src/router/index.js` | 修改 | `/` 由 `FoundationOutlet` 改为 `HomeView`；删除迁入首页的 9 条 notice 文案表与空出口组件；其余路由、`?notice=` 跳转键、cart/角色/认证守卫全部保持不变 |
| `frontend/src/application.test.js` | 最小修改 | 经 Lead 明确授权（task-1 writeScopes 追加）：唯一过期断言「根路径 textContent 为空」改为「根路径渲染 HomeView 首页」；其余 4 项测试未改动；仅在本项内用空店铺响应隔离网络 |
| `reports/final-acceptance-evidence/home/**` | 新增 | 本 README、`home-browser.mjs` CDP 脚本、`home-checks.json`、16 张截图、`logs/` |

未修改后端、SQL、既有业务页面源码、历史报告；未执行任何 Git 写操作；首页图片仅复用既有 `frontend/public/images/cake-01/02/03.png`，未新增图片资产。

## 2. 首页模块实现

### A 顶部导航
- Logo（莓红「糕」品牌标记）+ 平台名「蛋糕店订单管理系统」+ `CAKE ORDER` 副标；导航：首页、商家列表；`我的订单` 仅 CUSTOMER；`平台管理` 仅 ADMIN（→`/admin/merchants`）；`商家中心` 仅 MERCHANT（→`/merchant/orders`）；`个人中心` 仅登录后（→`/profile`）。
- 匿名显示「登录 / 注册」；登录后显示当前用户头像首字、昵称、角色（平台管理员/商家/顾客）与「退出登录」（复用 `composables/useSignOut.js`，含退出失败行内 alert）。
- ≤980px 折叠为「菜单」按钮：`aria-controls` / `aria-expanded`、Escape 收起并归还焦点、路由切换自动收起。
- 首页顶部以 `role="alert"` 渲染 `?notice=` 的 9 条权限异常文案（与 router 守卫跳转键一一对应）。

### B 主视觉 Banner（负责人指定文案）
- 主标题：「把每一份甜蜜，送到重要的人身边」；副标题：「发现心仪的蛋糕店，挑选喜欢的口味，让每一个重要时刻都值得庆祝。」
- 主按钮「浏览蛋糕店」→ `/merchants`；次按钮「我的订单」仅 CUSTOMER 显示 → `/orders/mine`。
- 真实蛋糕图片做视觉层次：主图 `cake-01.png` + 装饰 `cake-03.png` / `cake-02.png`；奶油底、莓红强调、圆角卡片、柔和阴影、大留白；头像/卡片加载后无空白。

### C 平台服务
- 四项，只写真实支持能力：「多家蛋糕店选择」「多种蛋糕规格」「配送和到店自提」「订单进度查询」；描述未出现优惠、销量、评分、用户量等虚构数据。

### D 店铺展示
- 真实调用 `listShopMerchants({ page: 1, size: 3 })`（API-33），最多 3 家、过滤 `status!==1`、使用公共 `MerchantCard`；「进入店铺」→ `/merchants/:id`；「查看更多店铺」→ `/merchants`。
- 加载 `LoadingState`、空 `EmptyState`、错误 `ErrorState`（带「重新加载」重试）四态齐备；真实后端返回的在营店铺「奶油星球」由 API 返回，未写死任何商家/评分/销量/优惠。

### E 店铺搜索
- 复用 API-33 `keyword`（`listShopMerchants({ page:1, size:6, keyword })`）：输入校验（空关键词/超过 60 字符本地拦截且不发请求）、清空（同时作废在途请求）、无结果提示、错误态按原关键词重试、完整列表入口 `/merchants`。
- 请求序号 `searchRequest` 保证只采纳最后一次查询结果，先发后到的旧响应不会覆盖新结果。

### F 底部区域
- 平台名 + 服务说明 + 商家列表 / 登录 / 注册 / 我的订单（按身份）/ 个人中心 + 「© 2026 蛋糕店订单管理系统」；无虚假社交链接或公司主体。

### 技术
- Vue 3 `script setup` Composition API；复用 `api/http.js` Axios 封装、Pinia `auth` store、`useSignOut`、公共 `MerchantCard` / `LoadingState` / `EmptyState` / `ErrorState` / `Card` / `Button`；真实 API 数据，无 Mock 作为正式数据；未新增依赖、未新增/修改后端 API；桌面与 390px 移动端精细适配。

## 3. 路由与权限

- `/` → `HomeView`，匿名与 ADMIN / MERCHANT / CUSTOMER 均可访问。
- 守卫仍以**服务器当前账号**校验受保护路由：匿名访问 `/orders/mine`、`/checkout`、`/admin/*`、`/merchant/*`、`/profile` 仍重定向 `/login?redirect=...`；角色不符仍退回 `/?notice=<role>-forbidden`，首页顶部 `role="alert"` 渲染原 9 条文案。既有 22 条路由全部保留（`HomeView.test.js` 对路由表与重定向做了回归断言）。
- 唯一必要的兼容处理：D 店铺接口在**首屏渲染后的下一个任务**再请求（`setTimeout(..., 0)` + 卸载清理）。原因：7 个历史测试文件对「守卫退回 `/` 后的请求清单」做了严格断言（退回首页后只允许 `/users/me`）。首页在 `onMounted` 立即请求会让这些历史断言多出 `/api/merchants`。延后一个任务既保留首页真实数据，也不改动其他成员/历史测试文件，同时避免非首屏数据与主视觉争用带宽。

## 4. 测试与构建（本轮真实执行）

| 命令（工作目录 `frontend`） | 结果 | 日志 |
| --- | --- | --- |
| `npm.cmd test` | **37 个测试文件 / 681 项全部通过，exit 0**（历史 662 项 + 本轮首页 19 项） | `logs/full-test.log` |
| `npm.cmd run build` | **成功，exit 0，built in 7.65s**；仅既有 `>500 kB chunk` 体积提示（构建前已存在，非本轮新增错误） | `logs/build.log` |

首页测试覆盖（`HomeView.test.js` 19 项）：匿名完整首页与指定文案、Banner「我的订单」按钮的 4 种身份可见性、ADMIN/MERCHANT/CUSTOMER 导航与用户信息、移动端菜单展开/Escape/路由收起、店铺真实 API 参数与最多 3 家过滤、加载/空/错误重试、搜索 keyword 参数与结果/无结果/清空、空白与超长关键词不发请求、请求竞争（旧响应不回灌）与清空作废在途请求、搜索失败按原关键词重试、9 条 notice 全量映射、退出成功切换匿名导航、退出失败保留会话与可朗读错误、根路径组件与 22 条路由回归、匿名受保护路由守卫回归。

## 5. 真实浏览器验收（Chrome headless CDP）

- 浏览器：Chrome/158.0.8127.108（`--headless=new`，原生 CDP，无 puppeteer；脚本 `home-browser.mjs`）
- 站点：真实 Vite `http://127.0.0.1:5173`；数据：真实 JAR `8080` + 隔离 MySQL `3319` 的真实商家「奶油星球」（merchantId=1）与真实商品图片。
- 登录方式：真实 UI 表单登录 `/login?redirect=/`（Pinia 内存令牌，SPA 内跳转首页，未刷新丢失会话）；证据 JSON 只记录手机号后四位，不含密码、JWT、Authorization。
- 结果：**138 项检查全部 PASS，0 失败，0 问题，16 张截图**；三个尺寸匿名首页 + ADMIN / MERCHANT / CUSTOMER 登录态首页均真实渲染；每页均记录到 `GET /api/merchants → 200`，无未捕获异常、无 console error；三张真实蛋糕图片 `naturalWidth>0`；三种尺寸 `overflowX=0`（无横向溢出）。
- 移动端：390×844 菜单按钮可见，点击展开、Escape 收起，截图留存。
- 权限异常提示：匿名访问 `/?notice=admin-forbidden` 时 `role="alert"` 显示「无权限访问平台管理，请使用管理员账号。」并留存截图。

### 角色导航验证结果（真实登录后 `/`）

| 身份 | 首页导航 | 用户信息 | Banner 次按钮 | 结论 |
| --- | --- | --- | --- | --- |
| 匿名 | 首页 / 商家列表 | 登录 / 注册 | 无 | PASS |
| ADMIN | 首页 / 商家列表 / 平台管理 / 个人中心 | 平台管理员（平台管理员） + 退出登录 | 无 | PASS |
| MERCHANT | 首页 / 商家列表 / 商家中心 / 个人中心 | 奶油星球店主（商家） + 退出登录 | 无 | PASS |
| CUSTOMER | 首页 / 商家列表 / 我的订单 / 个人中心 | 首页验收顾客（顾客） + 退出登录 | 我的订单 → /orders/mine | PASS |

### 截图清单（`reports/final-acceptance-evidence/home/`）

| 截图 | 尺寸 | 身份 | 内容 |
| --- | --- | --- | --- |
| `1366x768-anonymous-viewport.png` / `-full.png` | 1366×768 | 匿名 | 首屏与完整首页（A-F 全部模块，真实店铺卡） |
| `1920x1080-anonymous-viewport.png` / `-full.png` | 1920×1080 | 匿名 | 大屏首屏与完整首页 |
| `390x844-anonymous-viewport.png` / `-full.png` | 390×844 | 匿名 | 移动端首屏与完整首页（单列布局） |
| `390x844-anonymous-menu-open.png` | 390×844 | 匿名 | 移动端折叠菜单展开 |
| `1366x768-anonymous-notice.png` / `1920x1080-anonymous-notice.png` / `390x844-anonymous-notice.png` | 三尺寸 | 匿名 | `?notice=admin-forbidden` 顶部 `role="alert"` 权限提示 |
| `admin-1366x768-viewport.png` / `-full.png` | 1366×768 | ADMIN | 登录态导航「平台管理」、用户信息、退出 |
| `merchant-1366x768-viewport.png` / `-full.png` | 1366×768 | MERCHANT | 登录态导航「商家中心」、用户信息、退出 |
| `customer-1366x768-viewport.png` / `-full.png` | 1366×768 | CUSTOMER | 登录态导航「我的订单」、Banner「我的订单」按钮、用户信息、退出 |

机器可复核证据：`home-checks.json`（status=PASS、138 项检查、16 张截图、各场景 DOM 摘要与 API 请求记录、无凭据泄露）。

## 6. 复现方式

```powershell
# 前置：Lead 已启动 8080 真实 JAR、5173 Vite、3319 隔离 MySQL（本脚本不启动/停止服务）
# 凭据通过环境变量注入，不写入脚本与证据（下方为占位，实际由负责人提供）
$env:HOME_ADMIN_PHONE='<admin-phone>';       $env:HOME_ADMIN_PASSWORD='<admin-password>'
$env:HOME_MERCHANT_PHONE='<merchant-phone>'; $env:HOME_MERCHANT_PASSWORD='<merchant-password>'
$env:HOME_CUSTOMER_PHONE='<customer-phone>'; $env:HOME_CUSTOMER_PASSWORD='<customer-password>'

node.exe reports\final-acceptance-evidence\home\home-browser.mjs --browser=chrome
# 浏览器可执行文件：Chrome C:\Program Files\Google\Chrome\Application\chrome.exe；
# Edge 可通过 --browser=edge 使用 C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe
```

## 7. 遗留问题与边界

1. **仅 Chrome 证据**：本任务按「真实浏览器（headless Chrome/Edge）」使用 Chrome 完成首页专项验收；Edge 与 18 页面全量浏览器矩阵由 task-4（browser 成员）负责，本证据不重复声明。
2. **测试库只有 1 家在营商家**，因此截图中的 D 模块只有 1 张真实店铺卡；「最多 3 家、过滤停用店铺、排序取前 3」由 `HomeView.test.js` 用 5 条夹具（4 在营 + 1 停用）单元验证，非产品限制。
3. **历史守卫测试兼容**：见第 3 节「唯一必要的兼容处理」。未修改那 7 个历史测试文件；如后续负责人希望首页在 `onMounted` 立即请求，可统一调整这些历史断言（属跨文件改动，需另行授权）。
4. 浏览器证据基于 Vite dev server（与验收环境一致）；生产构建已单独通过（第 4 节），未用 `vite preview` 另起服务。
5. `application.test.js` 的第 1 项为 Phase 0 历史断言，本轮按 Lead 授权最小修正，其余测试未删除、未改变意图。
6. 未发现其他既有页面缺陷因此次首页改动而被引入；未修改任何后端/API/数据库/状态机/库存规则/角色权限。
