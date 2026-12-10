# Phase 9：前端视觉规范与公共组件体系交付报告

日期：2026-12-10（Asia/Shanghai）。目录：`D:\study\cake`。分支：`lihaideyonghu-dev`。开始及结束 HEAD：`ecc526c190a884c45da4ea4973c9ada2038b7509`。

**验收结论：原计划 Phase 9 授权范围已完成，建议 PASS，等待负责人审核视觉规范及交付证据。完成后停止，不进入 Phase 10。** 本结论仅覆盖前端公共基础，不代表全 17 页面、真实前后端业务联调、实际销售图表或 Phase 13 系统验收通过。

## 1. 授权、项目检查及需求来源

负责人本轮已正式接受 Phase 8、Phase 9.1 为 PASS，并授权原计划 Phase 9。已阅读 AGENTS、PHASE_PLAN、PROJECT_STATUS、TODO、README、PHASE_9_BASELINE_SYNC_REPORT、PHASE_8_FINAL_ACCEPTANCE、PHASE_9_1_REPORT；原 Phase 9 表格逐行核对并保持原文。AGENTS 当前说明中的“仅文档同步”是上一轮授权记录，本轮按负责人更新的明确授权执行；未扩大为后端、数据库或后续业务页授权。

开始实际执行 `git branch --show-current`、`git status -sb`、`git rev-parse HEAD`：分支和 HEAD 与指定值一致。已有 9 份受跟踪修改、23 份未跟踪后端源码/测试/报告，其中包含 Phase 9.1 成果及基线同步报告；没有覆盖、删除、还原或清理。开始为 255 份既有受跟踪与非忽略未跟踪文件建立 SHA-256 清单，最终保护结果见第 10 节。

检查了 frontend/src 全目录、13 个既有路由记录、三份全局 CSS、两份既有后台布局、原公共组件、package.json/lockfile、Vite/Vitest 配置及现有页面测试。现有依赖已包含 Element Plus；无 ECharts。实际 Node `v24.20.0`、npm `11.19.0`，符合 ENV-01；未安装任何软件或依赖，未修改系统环境变量或 ExecutionPolicy。

当前实际需求原件为《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》，V1.1 修订记录 2026-11-26。只读 ZIP/XML 核对了正文与全部表格，重点核对 §3.3.1、§3.6、§5.1.1、§6.1/6.2、§7、TC-36。原件 SHA-256：`6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7`。旧文件名与日期的历史差异沿用既有报告，不改原始 DOCX 或历史转录。

视觉参考直接使用现有 `styles/base.css`、`catalog.css`、`login.css`，以及 `backend/target/phase5-browser/ui-02-shop-products.png`、`ui-04-merchant-products.png`。沿用奶油莓红商城和蓝灰管理工作区，没有整体替换视觉风格。

## 2. 原计划逐项完成情况

依据 [PHASE_PLAN 原 Phase 9](../docs/plan/PHASE_PLAN.md)完整表格，而非仅按本轮组件名称清单判断。

| 原计划要求 | 本轮实现与验证 | 状态 |
| --- | --- | --- |
| 一致、可访问、适配三角色的视觉与交互基础 | Tokens、主题变量、公共样式、三布局及视觉规范；双浏览器截图审阅 | COMPLETE |
| 色彩、字号、间距、表单、表格、弹窗、状态规范 | `tokens.css`、`foundation.css`、`DESIGN_SYSTEM.md`；保持既有品牌定位 | COMPLETE |
| 三类布局、导航、公共退出、权限守卫 | RoleLayout/Customer/Admin/Merchant、PageHeader；共用 API-11；保留现有服务器当前用户角色守卫 | COMPLETE |
| 订单状态标签及详情时间线 | OrderStatus 覆盖全部八状态；OrderTimeline 只展示实际事件，分别支持配送/自提与取消事实 | COMPLETE |
| 店铺卡及统计范围 | MerchantCard；StatisticsRange 的 UI 包含末日/末月，输出北京时间半开区间；日/月边界测试 | COMPLETE |
| 确认、加载、空、错误反馈 | 兼容确认入口、焦点进入/圈定/恢复、同步防重；HTTP 状态安全反馈及重试联动 | COMPLETE |
| 分页、图片占位与图表容器 | 复用 ProductImage；兼容分页；图表适配器 init/update/resize/dispose、KeepAlive、异常重试与文字替代 | COMPLETE |
| 三角色菜单/守卫、状态、确认取消、fieldErrors 等单测 | 最终 19 文件 339 项全部通过，含原有 250 项 | COMPLETE |
| 组件请求联动、公共退出、401/403/404/409/423/500 | 真实 Axios 拦截器接内存适配器；输入保留、字段定位、防双提交、重试；退出失败与会话竞争测试 | COMPLETE |
| 前端测试与生产 build | 339/339；build 成功，包体警告单列，不隐藏或改阈值 | COMPLETE |
| Chrome/Edge、1366×768 及手机、长名称、焦点与确认交互 | 两浏览器各 182 项检查，分别 34 张截图；390×844，另补顾客 320×740 | COMPLETE |
| 无新增编号 API/页面，后续页面不计为完成 | 未增加路由路径、业务 View、统计 API 封装或 UI-06/16/17；预览为开发测试夹具 | COMPLETE |
| 审阅后再进入 Phase 10 | 本报告交付后停止；负责人尚需审核本轮建议 | 等待负责人审核 |

## 3. 设计规范及三角色布局

完整规范见 [DESIGN_SYSTEM.md](../docs/frontend/DESIGN_SYSTEM.md)。Tokens 包含主色、品牌/辅助色、背景/表面、三级文字、成功/警告/错误/信息、输入边界与焦点色；12/13/14/16/20/26/34px 字号；4px 基础间距、圆角、三级阴影、边框和层级；600/700/900/1100px 断点。CSS 变量不能直接作为媒体查询条件，规则使用对应固定值并在规范中要求同步。

管理/商家操作沿用 `#3567d4`，顾客主色沿用 `#a34a4f`；背景为管理 `#f5f7fa`、顾客 `#fbf7f2`。通过公开 Element Plus CSS 变量应用主题，不重写其业务行为。保留原业务 CSS 与兼容类名，新增 `.cake-*` 规则统一公共控件。

RoleLayout 提供顶部品牌/会话区、侧栏、响应式导航、main、标题/内容插槽。PageHeader 提供标题、说明、眉题和操作区。Admin/Merchant 直接替换原布局内部重复骨架，保留原路由与菜单：平台仅商家/用户；商家仅商品/分类/订单。未添加未来统计或平台订单链接。

CustomerLayout 提供完整可复用顾客布局，并以 `embedded` 模式实际接入四个既有顾客路由：`/shop/:merchantId`、`/shop/products/:id`、`/checkout`、`/orders/mine`。该模式只补紧凑会话栏、登录/公共退出与失败提示，原业务 View 的 shop-header/main 保持。浏览器确认没有重复页面头部或 main；订单卡片内部 header 不误计为页面重复导航。

`useSignOut` 调用原 API-11，多个入口共享 pending，网络失败保留会话和可读提示；401 按原 HTTP 层清理后返回登录；旧响应不清除后来登录的新会话。现有 router 权限校验和 API 模块保持契约，菜单与客户端状态不替代后端鉴权。

## 4. 公共组件、业务组件及实际使用位置

| 公共组件 | 实际调用位置 | 说明 |
| --- | --- | --- |
| Button | Form 展示、ErrorState、StatisticsRange、开发预览 | 封装 ElButton，type 为原生提交类型，variant 为颜色语义，loading 禁用 |
| Card | MerchantCard、StatCard、开发预览 | 封装 ElCard 与 header/footer/default 插槽 |
| Form | StatisticsRange、开发预览、请求反馈联动测试 | ElForm；fieldErrors 与 busy/disabled 注入 |
| Input | StatisticsRange、开发预览及联动测试 | ElInput；唯一 ID、label、required、hint、全部错误关联 |
| Select | StatisticsRange、开发预览 | ElSelect/ElOption；真实 combobox 设置错误与必填 ARIA |
| Table | 开发预览及组件测试 | 原生语义表格、caption、表头 scope、cell/row 插槽、可聚焦滚动 |
| Pagination | 原 AdminPagination 委托，现有商城/后台/商家列表继续调用 | 保留 page/size 事件；异步总数减少后仍可返回前页 |
| StatusTag | OrderStatus、开发预览 | ElTag；文字与色调同时表达，neutral 合法映射 |
| ConfirmDialog | 原 catalog/ConfirmDialog 与 admin/StatusConfirm 委托，现有商品/分类/管理操作继续调用 | 保留 props/事件/文字；焦点与 busy/错误恢复增强 |
| EmptyState | Table、OrderTimeline、ChartContainer、预览 | 空状态明文与可选操作 |
| LoadingState | Table、ChartContainer、预览 | role=status、aria-live/busy 与可选骨架 |
| ErrorState | ChartContainer、预览、请求反馈联动测试 | 401/403/404/409/423/500；显式启用重试，隐藏内部异常 |

| 业务基础 | 实际调用位置 | 边界 |
| --- | --- | --- |
| Amount | ProductSummary、StatCard、预览表格与金额展示 | 字符串分组和补两位，不浮点求和、不把缺失金额伪装为0 |
| OrderStatus | 开发预览和状态映射测试 | 0/7/1/5/2/6/3/4；未知状态中性文字，不决定动作 |
| OrderTimeline | 开发预览和分支/取消事实测试 | 服务器事件时间；北京时间；不补造未来事件 |
| ProductSummary | 开发预览、图片失败/售罄/长名称测试 | 真实 image 字段；复用 ProductImage；stock=0 时明确售罄 |
| MerchantCard | 开发预览 | 名称、简介、电话、地址及 actions 插槽，不新增选店流程 |
| StatCard | 开发预览 | 数值/金额/说明，不查询业务数据或生成增长率 |
| StatisticsRange | 开发预览、范围与 UI/接口转换测试 | 包含结束日/月→排他次日/下月1日；≤366天、月初/≤12月 |
| ChartContainer | 开发预览空态及适配器生命周期测试 | 无销售 API、无实际业务图表；文字摘要/data 替代、resize、销毁、重试 |

原 `FieldErrors`、`ProductImage` 直接复用。除已接入的布局、分页和确认框外，其余基础组件在组合组件、开发预览与测试中被实际调用，后续业务页接入留给对应授权阶段；没有把预览展示写成业务页面完成。

图表接受 `chartFactory(element)`，实例提供 `setOption/resize/dispose`，未来可接 ECharts。没有安装 ECharts；本轮用适配器测试证明容器生命周期，没有声称真实 ECharts 引擎或 UI-06/17 已集成。缺少 summary/data 文字替代时不绘制无法读取的图表。

## 5. 新增与修改文件清单

本轮修改既有文件 **10 份**：

- `PROJECT_STATUS.md`、`TODO.md`、`docs/plan/PHASE_PLAN.md`。
- `frontend/src/styles/base.css`：导入新 Tokens/公共样式、根字体/文字/背景引用 Tokens。
- `frontend/src/layouts/AdminLayout.vue`、`MerchantLayout.vue`：委托公共布局。
- `frontend/src/router/index.js`：四个顾客路由包装 embedded 布局，保留原路径/守卫。
- `frontend/src/components/admin/AdminPagination.vue`、`StatusConfirm.vue`、`components/catalog/ConfirmDialog.vue`：兼容委托。

本轮新增 **39 份**：

| 目录 | 文件 |
| --- | --- |
| `frontend/src/styles/` | `tokens.css`、`foundation.css` |
| `frontend/src/layouts/` | `RoleLayout.vue`、`CustomerLayout.vue`、`PageHeader.vue`、`layouts.test.js` |
| `frontend/src/composables/` | `useSignOut.js`、`useSignOut.test.js` |
| `frontend/src/utils/` | `presentation.js` |
| `frontend/src/components/ui/` | `Button.vue`、`Card.vue`、`Form.vue`、`Input.vue`、`Select.vue`、`Table.vue`、`Pagination.vue`、`StatusTag.vue`、`ConfirmDialog.vue`、`EmptyState.vue`、`LoadingState.vue`、`ErrorState.vue`、`formContext.js`、`components.test.js`、`feedback.integration.test.js` |
| `frontend/src/components/business/` | `Amount.vue`、`OrderStatus.vue`、`OrderTimeline.vue`、`ProductSummary.vue`、`MerchantCard.vue`、`StatCard.vue`、`StatisticsRange.vue`、`ChartContainer.vue`、`business.test.js` |
| `frontend/src/components/__tests__/` | `phase9-preview.html`、`preview.js`、`Phase9Preview.vue`、`browser-check.mjs` |
| `docs/frontend/` | `DESIGN_SYSTEM.md` |
| `reports/` | `PHASE_9_REPORT.md` |

开发预览位于组件测试目录，通过 Vite 访问，不注册路由。`preview.js` 有 DEV 限制，使用明确本地展示数据；生产构建没有将该 HTML 设为入口或引入预览模块。浏览器脚本只启动本机现有浏览器，不安装自动化依赖。日志/摘要/截图生成于已忽略的 `frontend/node_modules/.cache/phase9-evidence/`，不作为源码改动或业务资产计入。

## 6. 测试及构建真实结果

下列命令执行目录为 `D:\study\cake\frontend`。日志见 [证据目录](../frontend/node_modules/.cache/phase9-evidence/)。

| 执行命令/检查 | 最终结果 | 证据 |
| --- | --- | --- |
| 修改前 `npm.cmd run test -- --reporter=default` | 14 文件、250 项通过；0失败，无历史失败基线 | `baseline-tests.log` |
| 最终 `npm.cmd run test -- --reporter=default` | **19 文件、339 项通过，0失败/跳过** | `frontend-test.log` |
| `npm.cmd run build` | **成功**，1724 模块；CSS 401.15kB、JS 1218.29kB（gzip 55.97/400.62kB） | `frontend-build.log` |
| `node.exe src/components/__tests__/browser-check.mjs` | Chrome/Edge **各182项通过**，各34张截图 | `browser-run.log`、`browser/*-checks.json` |
| `git diff --check`、文档本地链接/清单/原计划原文检查 | 通过；Git LF/CRLF 提示不视为测试失败 | 收尾静态检查 |

测试计数：原有 250 项全部保留；本轮新增 89 项 = UI 25 + 业务基础 43 + HTTP/反馈联动 7 + 布局 8 + 公共退出 6。完整 339 项已包含这些子集，多次定向/全量运行不相加。浏览器 182 项与 Vitest 分列，不混合计数。

原有登录、商城/商品详情、顾客订单、后台管理、商家商品/分类、商家订单、API、守卫及 Store 测试均继续通过。新增覆盖字段错误/输入保留、全部订单状态、取消/自提/配送事件、十进制大数、图片失败/售罄、日/月范围、确认取消及多弹窗焦点、同步防重、总数减少后的分页、图表异常/文字替代/KeepAlive/监听清理、退出失败/401/并发/会话竞争。

生产 build 仍提示 chunk 大于 500kB（Element Plus 现有整包引入结构，历史报告也已记录同类提示）。未改依赖、构建配置或警告阈值，也未越界重构打包策略；成功构建不等于性能已验收。

开发过程中分次定向测试及最终有效全量测试均通过。浏览器脚本最初因测试表达式转义报 `Invalid regular expression flags`；修正后曾因把订单卡片内部 header 计为重复导航而断言失败，调整为检查主页面 `.shop-header/.admin-header`。独立截图审阅又发现登录夹具已登录而自动跳到本人订单；已将该场景改为匿名，并断言真实登录表单及当前路由后重新验证两浏览器。上述为验证脚本/夹具问题，没有通过修改业务 View 绕过。截图审阅另发现粒度框过窄和交互边界对比不足，已改公共 CSS/Tokens并重跑最终测试、build及双浏览器。

## 7. 浏览器验证与响应式

使用已安装的 **Chrome 158.0.8127.108** 与 **Edge 158.0.4370.61**，独立临时 profile、headless CDP 验证；没有使用用户当前浏览器会话。Vite 仅本机 `127.0.0.1:5179`。测试应用复用真实 Vue/Router/Pinia/Element Plus 和业务 View，通过 Axios 内存适配器提供夹具，不连接后端/数据库，不能据此声称真实登录或业务端到端联调通过。

| 检查范围 | 最终结果 |
| --- | --- |
| 三角色完整布局 | 各在 1366×768、390×844 检查；正确菜单、标题/内容、唯一页面 header/main |
| 窄屏导航 | 默认收起、按钮展开、aria-expanded/controls、Escape关闭/归还焦点；320px 顾客补充检查 |
| 长店名/商品名、表格 | 完整文本换行；表格独立横向滚动；全部已检页面无 document 横向溢出 |
| 表单及确认交互 | 字段错误关联真实输入；禁用按钮；确认同步锁/只发一次；Tab/Shift+Tab圈定、Escape取消、恢复入口 |
| 空/加载/失败与统计范围 | 可读反馈、各HTTP状态和重试；截止日包含转换；粒度控件宽度≥150px，未被裁成单字 |
| 现有页面 | 登录、店铺商品、商品详情、结算、本人订单、商家订单/商品/分类、平台商家/用户，共10个既有页面，分别桌面和手机检查 |
| 控制台 | 两浏览器最终均无未捕获JS异常、无Vue/组件警告或错误 |

浏览器每个各生成 34 张截图，记录路径清单于 [Chrome检查记录](../frontend/node_modules/.cache/phase9-evidence/browser/chrome-checks.json)及 [Edge检查记录](../frontend/node_modules/.cache/phase9-evidence/browser/edge-checks.json)。人工审阅包括三角色桌面/手机完整预览、确认框、现有商城/详情与后台/商家页面；宽度与焦点断言补充视觉检查。

代表截图：[顾客公共基础桌面](../frontend/node_modules/.cache/phase9-evidence/browser/chrome-customer-1366.png)、[手机确认框](../frontend/node_modules/.cache/phase9-evidence/browser/edge-customer-390-dialog.png)、[商家订单手机](../frontend/node_modules/.cache/phase9-evidence/browser/edge-existing-merchant-orders-390.png)、[平台管理桌面](../frontend/node_modules/.cache/phase9-evidence/browser/chrome-existing-admin-merchants-1366.png)。预览数据明确为本地测试，未计入新增业务页面。

## 8. 可访问性检查

公共布局使用 main/nav/中文标签、跳过导航入口、唯一 ID 和焦点可见样式。公共表单 label/required/aria-invalid/describedby 关联真实控件；Select 补齐 Element Plus wrapper 与实际 combobox 的 ARIA 差异。Error/Empty/Loading 有文字与适用 live/status/alert，状态不只用颜色。ConfirmDialog 管理初始/圈定/退出焦点，多实例关闭时焦点留给仍开启的最上层。减少动画偏好有样式支持。

浏览器读取当前主题 Tokens，按线性 sRGB 公式验证普通文字关键配对≥4.5:1，公共控件边界≥3:1；具体前景/背景/比值与输入/选择实际 inset 边界记录在上述 checks.json。管理主色/白约5.20，顾客主色/白约5.75；公共控件边界管理 `#8791a3`/白3.18，顾客 `#9a8172`/白3.65。装饰卡片边框保持浅色；没有把装饰线当作输入识别边界。

本轮检查覆盖公共基础和所列页面回归，未运行屏幕阅读器实机测试或全站 WCAG 合规认证；保留旧业务 CSS 不代表所有历史灰字、弹窗或全部17页已完成可访问性验收。该边界不替代本轮已完成的键盘、焦点、字段、禁用和对比度检查。

## 9. 未解决问题与后续边界

- 本阶段授权的公共基础未发现阻断未完成项；负责人仍需审阅视觉与组件并确认本轮 PASS 建议。
- 实际 ECharts 引擎、统计 API 前端封装、UI-06/16/17、其余用户端/商家端/平台端业务页仍由后续阶段按明确授权推进。
- 真实后端与数据库未在本轮启动或访问；没有把内存适配器浏览器检查写成真实业务联调。
- 构建包体警告保留；性能、全46场景、全17页及生产环境验收仍在原阶段边界。
- Phase 8 长期库存容量处置、既有需求来源差异及其他成员待办保持，不新增业务决定。

## 10. Git、文件保护、收尾与验收结论

开始/结束分支与 HEAD 均为报告首页值，暂存区为空。未运行 git add/commit/push/merge/rebase/reset/clean、分支切换或其他 Git 写操作，未执行 git init。

255 份既有文件复核：**245 份逐字节 SHA-256 不变，10 份变化仅为第5节授权修改，0 份删除**；新增39份均在本轮前端/视觉文档/报告范围。原始 DOCX、全部后端源码与 Phase 9.1 未跟踪成果、API、SQL、package.json、lockfile、业务 View、AGENTS、README、需求追踪与架构文档、原基线同步及其他历史报告均保持开始时内容。`git diff` 中仍显示的其他成员改动是入场前已有状态，不能算成本轮变更。

原 Phase 9 规划表格与修改前保存片段比较为0差异；状态文档仅增量同步当前授权、已接受的两专项状态、本轮交付及停止点，历史章节保留。摘要及文件清单见 `frontend/node_modules/.cache/phase9-evidence/initial-files.json`、`file-protection.json`；初始工作区文本差异与最终状态亦留在证据目录。生成物没有暂存或提交。

本轮浏览器进程已由脚本结束；本轮Vite在收尾停止，不保留本轮开发服务。未创建或清理数据库、未触碰其他既有服务、未删除他人文件。最终静态复核确认文档链接及文件范围成立。

**Phase 9：建议 PASS，交负责人审核。当前开发停止；Phase 10 未开始。**
