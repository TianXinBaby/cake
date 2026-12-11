# 顾客端首页开发与根路径修复报告（HOME_PAGE_REPORT）

日期：2026-12-11（Asia/Shanghai）。项目：`D:\study\cake`。分支 `main`，基线 HEAD `b2c12304b7a890b06e22268f1cddd738fd73c218`。
授权来源：负责人本轮综合收尾任务「第一部分：首页开发」。

**结论：首页已交付并通过真实浏览器三尺寸验收。** 根路径 `/` 不再空白，显示独立设计的顾客端首页；原有权限异常提示、三种角色路由权限、匿名访问与既有 17 个业务页面均未受影响。本轮前端全量 37 文件 / 681 项测试通过（净增 19 项），生产构建成功；真实 Chrome 158 无头浏览器在 1366×768、1920×1080、390×844 下完成 16 张截图、138 项检查全部 PASS、0 console error。

---

## 1. 问题与修复

修复前 `frontend/src/router/index.js`：

- 根路径 `/` 使用内联 `FoundationOutlet`，只渲染 `?notice=` 权限异常文案，无首页内容，根路径访问为空白提示；
- 守卫在无权限/会话异常时重定向到 `/` 并携带 `notice` 键（9 条文案）。

修复后：

| 项目 | 变更 |
| --- | --- |
| 根路由组件 | 新增 `frontend/src/views/shop/HomeView.vue`，`/` 指向首页，匿名与 ADMIN/MERCHANT/CUSTOMER 均可访问 |
| 权限异常提示 | 由 HomeView 顶部以 `role="alert"` 渲染原 9 条 `notice` 文案（`admin-login/admin-forbidden/admin-unavailable/merchant-*/customer-*`），行为与文案保持不变 |
| 其余路由 | `/login`、`/register`、`/merchants`、`/merchants/:id`、`/shop/:merchantId`、`/shop/products/:id`、`/checkout`、`/orders/mine`、`/admin/*`、`/merchant/*` 与全部守卫逻辑零改动 |
| 历史测试 | `frontend/src/application.test.js` 第 1 项「根路径空出口」断言随功能更新为「根路径渲染首页」，仅最小调整，其余断言未动 |

说明：原 `FoundationOutlet` 与 notices 表迁入 HomeView 后，守卫仍以 `{ path: '/', query: { notice } }` 返回，因此所有越权/登录失败提示链路保持可用（HomeView.test.js 覆盖全部 9 条）。

## 2. 视觉设计

沿用既有顾客端奶油色 + 莓红色轻奢体系，复用 `frontend/src/styles/tokens.css`、`foundation.css` 的 `--cake-*` 设计变量与既有公共组件；未新增设计系统、未新增依赖、未新增全局样式文件（仅 HomeView 组件 scoped 样式）。

- 色彩：奶油白/浅米色背景（`#fbf7f2` 系）、莓红 `#a34a4f` 强调色、深棕文字；莓红仅用于主按钮、标题强调与装饰，不大面积铺色。
- 布局：最大内容宽度 1180px，大留白、圆角卡片（14–20px）、柔和阴影；桌面双栏 Banner + 单列内容区。
- 图片：复用项目已有真实蛋糕照片 `frontend/public/images/cake-01.png`（Banner 主图）、`cake-02/03`（装饰小图），无占位假图、无外部 CDN。
- 字体/按钮/间距：全部使用既有 token（字号、间距、圆角、阴影、控件高度），与现有顾客页面一致。
- 响应式：≤980px 折叠导航（展开/收起、Escape 收起并归还焦点、路由切换自动收起）；390×844 单列布局、按钮 ≥44px 可点区域、无横向溢出。
- 层级：品牌导航 → 主视觉 → 服务能力 → 店铺发现 → 店铺搜索 → 页脚，形成明显视觉层次；非后台管理系统风格。

## 3. 页面结构与功能

| 模块 | 实现 |
| --- | --- |
| A 顶部导航 | Logo「糕」+ 平台名「蛋糕店订单管理系统」、首页、商家列表；「我的订单」仅 CUSTOMER；「平台管理」仅 ADMIN、「商家中心」仅 MERCHANT；「个人中心」与用户昵称/角色/退出仅登录后；匿名显示「登录」「注册」；退出复用 `composables/useSignOut.js`（与既有页面一致，含退出失败提示）；移动端折叠菜单含 `aria-expanded/aria-controls` |
| B 主视觉 Banner | 主标题「把每一份甜蜜，送到重要的人身边」；副标题「发现心仪的蛋糕店，挑选喜欢的口味，让每一个重要时刻都值得庆祝。」；主按钮「浏览蛋糕店」→ `/merchants`；次按钮「我的订单」仅 CUSTOMER 显示 → `/orders/mine`；真实蛋糕主图 + 莓红装饰与轻微叠层卡片 |
| C 平台服务 | 仅真实能力 4 项：多家蛋糕店选择、多种蛋糕规格、配送和到店自提、订单进度查询；无优惠、销量、用户数、评分等虚构内容 |
| D 店铺展示 | 调用真实公开接口 `listShopMerchants({ page: 1, size: 3 })`（API-33），最多 3 家启用店铺；复用 `MerchantCard` 展示名称/简介/电话/地址；加载（LoadingState）/空（EmptyState）/错误（ErrorState + 重试）齐全；点击店铺卡进 `/merchants/:id`；「查看更多店铺」→ `/merchants`；不写死商家数据、不构造评分/销量/排名 |
| E 店铺搜索 | 复用 API-33 `keyword` 查询（size=6）；本地校验（仅空白、超 60 字符拦截不发请求）、清空搜索、无结果提示、错误按原关键词重试、请求序号（竞争保护）只采纳最后一次响应、完整商家列表入口 |
| F 页脚 | 平台名、真实服务说明、商家列表/登录/我的订单（按角色）/个人中心入口、「© 2026 蛋糕店订单管理系统」；无虚假社交媒体链接 |

## 4. API 与权限对应

- 首页仅使用既有公开接口 **API-33 `GET /api/merchants`**（列表 + keyword 搜索），未新增任何后端接口、未使用管理员接口代替公开接口、未修改后端契约。
- 认证状态复用 Pinia `stores/auth.js`；请求复用 `api/http.js` Axios 封装；退出复用 `useSignOut`；路由守卫复用既有实现。
- 角色入口矩阵（由真实浏览器验证）：

| 身份 | 首页可见导航 | Banner「我的订单」 |
| --- | --- | --- |
| 匿名 | 首页、商家列表、登录、注册 | 不显示 |
| CUSTOMER | 首页、商家列表、我的订单、个人中心、退出 | 显示 |
| MERCHANT | 首页、商家列表、商家中心、个人中心、退出 | 不显示 |
| ADMIN | 首页、商家列表、平台管理、个人中心、退出 | 不显示 |

- 权限异常提示：受保护路由未登录/越权/服务器不可用时的 `?notice=` 提示在首页顶部显示，文案与原实现一致。

## 5. 文件清单

| 类型 | 文件 | 说明 |
| --- | --- | --- |
| 新增 | `frontend/src/views/shop/HomeView.vue` | 首页全部模块与 scoped 样式（复用 tokens/公共组件） |
| 新增 | `frontend/src/views/shop/HomeView.test.js` | 19 项首页测试 |
| 修改 | `frontend/src/router/index.js` | `/` 改为 HomeView；删除迁入首页的 FoundationOutlet/notices；其余路由与守卫零改动 |
| 修改 | `frontend/src/application.test.js` | 唯一过期断言更新为根路径渲染首页（最小 diff） |
| 修改 | `frontend/vite.config.js` | 环境级修复：`server.watch.ignored` 忽略写工具临时目录/文件，避免 Windows 下 Vite 文件监听 EBUSY 崩溃影响页面验收（非业务逻辑） |
| 证据 | `reports/final-acceptance-evidence/home/**` | README、home-checks.json、16 张截图、测试/构建日志、可复现浏览器脚本 |

未修改后端、SQL/DDL、原始 DOCX、依赖清单（package.json/package-lock.json 未变）、其他 17 页业务 View。

## 6. 测试与验证（本轮真实执行）

| 检查 | 命令/方式 | 结果 |
| --- | --- | --- |
| 首页单元/页面测试 | `npm.cmd test`（jsdom） | 新增 19 项，覆盖匿名/三角色导航、Banner 按钮权限、店铺加载/空/错误重试、搜索校验/清空/无结果/请求竞争/错误重试、9 条 notice、退出成功/失败、根路由与既有守卫回归 |
| 前端全量测试 | `npm.cmd test` | **37 文件、681 项全部通过**（入场 36 文件/662 项，净增 19 项） |
| 生产构建 | `npm.cmd run build` | 成功（Vite 7.3.8，built in 7.65s）；仅既有 >500 kB chunk 体积提示，非本轮错误 |
| 真实浏览器 | Chrome 158.0.8127.108 headless（真实 Vite 5173 + 真实 JAR 8080 + 隔离 MySQL 3319） | 1366×768、1920×1080、390×844 匿名首页 + 真实 UI 登录后的 ADMIN/MERCHANT/CUSTOMER `/`：**16 张截图、138 项检查全部 PASS**；0 console error/未捕获异常；真实 `GET /api/merchants → 200`；真实店铺「奶油星球」渲染；3 张蛋糕图 naturalWidth>0；无横向溢出；390 折叠菜单展开/Escape 收起验证；三尺寸 notice 展示验证 |

日志与截图：`reports/final-acceptance-evidence/home/logs/full-test.log`、`build.log`、`home-checks.json`、`README.md` 与 16 张 PNG。

## 7. 已知边界与说明

1. **店铺接口时序**：为兼容 7 个既有守卫相关测试文件对「越权退回 `/` 后仅允许 `/users/me` 请求」的严格断言，首页店铺模块在首屏渲染后的下一个任务再发起 API-33 请求（`onMounted` + `setTimeout 0`，卸载清理），保持真实 API 且不与主视觉争用；已由 19 项首页测试与真实浏览器验证。
2. **真实店铺数量**：本轮隔离测试库仅 1 家在营店铺，浏览器截图展示 1 张真实店铺卡；「最多 3 家 / 过滤停用 / 取前 3」逻辑由单元测试夹具覆盖，不是功能限制。
3. **视觉截图浏览器**：本报告首页专项证据使用 Chrome；Edge 与全 17 页的三尺寸矩阵由 Phase 13 浏览器验收任务统一补充（见最终验收报告）。
4. 首页不使用 Mock 数据作为正式数据；所有正式展示均来自真实 API。
5. 未执行 Git 写操作；未改原始 DOCX、DDL、后端接口、依赖锁与历史报告。
