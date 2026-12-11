# Phase 9 前端视觉规范与公共组件体系

本规范服务于现有 Vue 3、Element Plus 前端及后续 Phase 10～12 的已授权页面。2026-12-10 本轮只建立公共基础，不新增编号 API 或业务页面，不将组件预览、模拟数据或布局基础计为 UI-01～17 的实现。需求原件、业务状态、权限及统计规则仍以项目需求与已确认契约为准；本规范不新增业务规则。

## 1. 视觉定位与样式入口

沿用已交付页面的定位：管理与商家工作区使用蓝灰色、白色卡片和清楚的表格边界；顾客商城和登录使用奶油底色与莓红品牌色。商家品牌标记继续为莓红，经营操作继续使用既有管理蓝。保留 `base.css`、`catalog.css`、`login.css` 的原页面样式和 `.admin-*`、`.shop-*` 兼容选择器，不统一重绘已交付页面。

`main.js` 仍依次加载 Element Plus CSS、`base.css`、`catalog.css`、`login.css`。`base.css` 首部加载 `tokens.css` 与 `foundation.css`；新增公共组件使用 `.cake-*` 前缀。公共规则用组件作用域和明确选择器防止现有 `.admin-shell button/input` 覆盖 Element Plus 内部排版。后续优先使用公共组件与 tokens，不复制一套控件样式。

## 2. 设计 Tokens

Tokens 位于 `frontend/src/styles/tokens.css`，名称统一为 `--cake-*`。

| 类别 | Token / 规则 | 默认工作区 | 顾客与登录作用域 |
| --- | --- | --- | --- |
| 品牌 | `color-brand` | `#a34a4f` 莓红 | 同左 |
| 主色 | `color-primary` / `primary-hover` / `primary-soft` | `#3567d4` / `#2959bd` / `#edf3ff` | `#a34a4f` / `#8f3e43` / `#f8e8e4` |
| 辅助色 | `color-secondary` | `#6b4c3d` | 同左 |
| 页面背景 | `color-bg` | `#f5f7fa` | `#fbf7f2` |
| 表面 | `color-surface` / `surface-soft` | `#ffffff` / `#f8f9fc` | `#ffffff` / `#fcf8f4` |
| 文字 | `color-text` / `text-muted` / `text-subtle` | `#253047` / `#5b6577` / `#69758b` | `#3d2f2a` / `#7a5a4c` / `#8a6a58` |
| 边框 | `color-border` / `border-soft` | `#d9dfe8` / `#e6eaf0` | `#e2cfc0` / `#efe2d6` |
| 控件边界 | `color-control-border` | `#8791a3` | `#9a8172` |
| 成功 | `color-success` / `success-soft` | `#1b7153` / `#eaf7f1` | 同左 |
| 警告 | `color-warning` / `warning-soft` | `#885619` / `#fff4e5` | 同左 |
| 错误 | `color-danger` / `danger-soft` | `#b33240` / `#fff2f3` | 同左 |
| 信息 | `color-info` / `info-soft` | `#285cc6` / `#edf3ff` | 同左 |
| 焦点 | `color-focus` | `#1f4fa3` | `#8f3e43` |

上表省略共同前缀 `--cake-`。状态必须同时展示文字，不能仅以红绿颜色区分。保留原页面历史配色不代表其所有历史文字已通过整站可访问性验收；本轮新增基础的对比度、浏览器与响应式证据由阶段报告列明。

浅 `border` / `border-soft` 只承担卡片、表格分隔等装饰层次；公共 Input、Select 和默认 Button 使用独立深色 `control-border`。Input 映射 Element Plus 公开 `--el-input-border-color` / hover / focus 变量，Select 在自身作用域映射 `--el-border-color`，wrapper 统一以 inset box-shadow 绘制边界；字段错误与聚焦分别覆盖为 danger / focus。默认 Button 仅覆盖公开 `--el-button-border-color`，有色按钮保留对应语义色。公共会话、确认与分页的原生按钮/选择框同样使用 control-border；原业务页面控件与装饰卡片的历史浅边框不批量修改。

Node 按 WCAG 线性 sRGB 相对亮度公式计算的新控件边界对比度：管理 `#8791a3` / 白底 `#ffffff` 为 **3.18:1**、对工作区浅表面 `#f8f9fc` 为 **3.02:1**；顾客 `#9a8172` / 白底为 **3.65:1**、对暖色浅表面 `#fcf8f4` 为 **3.45:1**。均达到非文字控件边界 3:1。该计算针对这些配对，不替代最终浏览器样式检查或整站可访问性验收。

| 类别 | 规范 |
| --- | --- |
| 字体 | `font-family`：Microsoft YaHei、PingFang SC、system-ui、sans-serif；不下载外部字体 |
| 字号 | `font-size-xs/sm/md/lg/xl/2xl/3xl`：12 / 13 / 14 / 16 / 20 / 26 / 34px |
| 字重、行高 | regular 400、medium 600、bold 700；正文 `line-height` 1.6 |
| 间距 | `space-1/2/3/4/5/6/7/8/10/12`：4 / 8 / 12 / 16 / 20 / 24 / 28 / 32 / 40 / 48px |
| 圆角 | `radius-sm/md/lg/xl/pill`：6 / 10 / 14 / 20 / 999px |
| 阴影 | `shadow-sm` 用卡片，`shadow-md` 用浮层，`shadow-lg` 用对话框；避免以阴影替代表格边界 |
| 边框 | `border-width` 1px、`border-style` solid；语义与层次使用 border / border-soft |
| 层级 | `z-base/sticky/overlay/dialog/toast`：0 / 10 / 50 / 100 / 3000；沿用既有 Element Plus 浮层层级 |
| 控件 | `control-height` 40px；600px 以下公共按钮至少 44px 高 |
| 内容宽度 | `content-max` 1180px；工作区主体 `min-width: 0`，表格独立横向滚动 |

断点 `breakpoint-sm/nav/md/lg` 为 600 / 700 / 900 / 1100px。CSS 自定义属性不能用于原生媒体查询条件，因此 `foundation.css` 的媒体查询使用同值常量；后续修改必须同时同步 token 和查询条件。700px 以下角色导航改为按钮展开；600px 以下范围选择与操作区换行；900px 与 1100px 分别缩减卡片间距与会话显示宽度。原业务页面既有 480 / 600 / 620 / 700 / 900 / 1100px 适配继续保留。

Element Plus 通过公开 `--el-*` 变量继承主色、状态色、字体、字号、圆角、边框和文本色。组件不修改 Element Plus 的运行逻辑。被传送到 body 的 Element Plus 浮层使用根主题；需要顾客专属浮层时应使用其支持的 class/append 配置明确传递主题作用域，不能依赖父级继承穿过 Teleport。

## 3. 三角色布局和权限

`RoleLayout.vue` 提供顶栏、角色标记、会话区、跳过导航链接、侧栏、响应式菜单、主体与内容插槽。`PageHeader.vue` 提供标题、说明、eyebrow 和 actions 插槽；未传标题的布局不会额外生成 h1，保留现有页面自己的标题。

| 布局 | 已有菜单 | 本轮使用位置 |
| --- | --- | --- |
| `AdminLayout.vue` | `/admin/merchants`、`/admin/users` | 原有平台管理父路由，委托 RoleLayout |
| `MerchantLayout.vue` | `/merchant/products`、`/merchant/categories`、`/merchant/orders` | 原有商家父路由，委托 RoleLayout |
| `CustomerLayout.vue` | `/orders/mine`，游客提供 `/login` | 完整布局供后续复用；现有 4 个 shop 路由使用 embedded 模式补公共会话入口，保留原 shell |

顾客完整布局接受 title / description / eyebrow，default slot 可提供内容，缺省渲染 RouterView，并透传 heading-actions。embedded 模式仅提供紧凑的顾客会话区和退出失败提示，不额外生成 header/main；路由包装原有商城列表、商品详情、结算及本人订单页面，无需修改其业务 View。店铺入口需要实际 merchantId，不生成虚构首页地址。所有菜单只指向已存在的路由，不提前加入 UI-06、UI-16、UI-17。

菜单过滤只负责导航展示。现有 router 的服务器当前用户检查、认证失效处理和角色守卫继续承担前端路由保护；后端仍独立验证 JWT、当前角色、启停状态、令牌版本与资源归属。公共布局不能替代权限控制。

`useSignOut.js` 复用现有 API-11：同一 store 的多个退出入口共享 pending 状态，防止并发提交；网络失败保留会话并显示可朗读错误，401 按原请求层清理后返回登录；旧请求响应不会清理或跳转后来登录的新会话。不新增 token 持久化，不改变 API 路径或后端会话规则。

## 4. 公共组件使用约定

| 组件目录 `components/ui/` | 使用方式和边界 |
| --- | --- |
| Button | Element Plus Button；`variant` 表达语义、`type` 表达原生 button/submit/reset；loading 同时禁用并提供处理文案 |
| Card | Element Plus Card；title/header/footer 与默认内容插槽，卡片标题不替代页面 h1 |
| Form | Element Plus Form；submit 事件、fieldErrors 注入、busy/disabled；不内置业务请求 |
| Input / Select | Element Plus 控件；必须提供 label；name 对应原契约字段，关联 hint 与全部字段错误；不擅改字段名 |
| Table | 语义 table、caption、scope=col；rows/columns；cell-* 和 row 插槽；加载/空态与可聚焦滚动区域 |
| Pagination | page/size/total；发出 page 与 size；防止越界、禁用状态和重复查询由调用方控制 |
| StatusTag | 明文标签与 primary/success/warning/danger/info/neutral 色调；业务状态统一经 OrderStatus 映射 |
| ConfirmDialog | confirm/cancel 事件；busy 禁止取消及重复确认；聚焦、Tab 圈定、Escape 与焦点恢复；error/fieldErrors 支持失败重试 |
| EmptyState | 无数据时说明含义，可在默认插槽提供已授权操作 |
| LoadingState | role=status、aria-live 与 aria-busy；可选 Skeleton；不显示误导性的成功文案 |
| ErrorState | 401/403/404/409/423/500 安全文案；调用方显式启用重试；不直接回显服务器内部异常 |

复用原组件入口的兼容层为 `components/admin/AdminPagination.vue`、`components/admin/StatusConfirm.vue` 与 `components/catalog/ConfirmDialog.vue`。保留原 props、事件和既有业务文案，使现有页面通过这些入口实际复用公共基础。原 FieldErrors 与 ProductImage 继续复用，不复制错误白名单或图片占位实现。

Form 的 busy/disabled 注入会禁用 Input/Select；提交按钮仍应传入对应 busy/disabled。确认对话框确认后同步锁定，异步操作必须由调用方驱动 busy 变更；发生失败时传入新的 error/fieldErrors，关闭后再成功的业务状态由调用方处理。字段前端校验不能替代后端校验；接到后端 data.fieldErrors 时沿用原页面白名单，未知字段不得自行渲染为可编辑业务字段。

## 5. 业务基础组件与图表

| 组件目录 `components/business/` | 约定 |
| --- | --- |
| Amount | 金额统一显示人民币符号、两位小数与千分位；无效值显示 —；不得把展示格式化结果用作提交金额或统计计算 |
| OrderStatus | 显示需求中的 8 个订单状态，不增加按钮权限或状态迁移 |
| OrderTimeline | 仅展示服务器返回的订单事件时间；北京时间；缺失事件不推断完成，取消原因原样作为文本展示 |
| ProductSummary | 商品名、规格、价格、可选数量和明确 stock=0 时的售罄文字；复用 ProductImage 的图片及占位逻辑，长名称换行 |
| MerchantCard | 店名、描述、电话与地址；actions 插槽；不内置选择店铺或店铺权限判断 |
| StatCard | 统计名称、数值、可选金额与说明；不自行求和或访问 API |
| StatisticsRange | 仅构建时间范围与粒度公共基础；UI 包含起止日/月，向调用方输出按北京时间定义的半开范围；规则遵循当前需求及契约，不生成统计业务页 |
| ChartContainer | 图表初始化/更新/缩放/销毁、加载/空/错误/重试、文字摘要与 data 插槽；不请求销售数据 |

StatisticsRange 的起止包含语义、按月边界与区间限制在 `utils/presentation.js` 统一校验，不在页面各写一套转换。完成订单统计使用 status=3、completeTime 和北京时间；平台订单查询的时间字段属于另一契约，不复用统计范围偷换字段。具体组件契约、测试与原始需求对应见本轮报告。

现有 package.json 没有 ECharts，本轮不添加任何依赖。ChartContainer 接受同步 `chartFactory(element)` 适配器，返回提供 `setOption(options)`、`resize()`、`dispose()` 的实例；未来在明确授权且依赖可用时可用 `(element) => echarts.init(element)` 对接。当前组件及 mock adapter 的生命周期测试不等同真实 ECharts 集成或实际销售统计页面验收。

图表容器宽度 100%、绘图区高度 240px，使用 ResizeObserver，缺失时回退 window resize；卸载与 KeepAlive 停用清理实例与监听，恢复时重建；错误进入可重试反馈。可视图表外必须提供 summary 和/或 data 文字/表格供用户读取，不能把 canvas 作为唯一数据来源。

## 6. 响应式与可访问性规则

1. 页面使用一个 main 和一个主 h1。布局顶栏/导航/内容区保留语义元素和中文 aria-label；装饰品牌字符、加载图形不重复朗读。
2. 所有可交互控件可通过键盘访问，`:focus-visible` 使用 3px 清楚轮廓；跳过导航链接聚焦后可见。窄屏菜单有 aria-expanded 与 aria-controls，Escape 收起并归还按钮焦点，导航后将焦点移入 main。
3. 标签与输入 ID 关联，错误和帮助文字经 aria-describedby 关联；错误字段设置 aria-invalid，并给出文字解释。表单加载期间禁用重复提交。
4. 禁用按钮保留原生 disabled，不只降低透明度；loading 文案明确等待状态。失败与空数据区分；重试不自动改变权限。
5. 长店名、商品名、地址、页面标题允许换行，容器使用 min-width:0；表格保留语义并在独立区域横向滚动，不让整个页面溢出。
6. 新 token 文字按普通文字 4.5:1、非文字焦点/边界按适用规则检查；状态不依赖颜色单独表达。装饰性浅边框不用作唯一输入/状态提示。
7. `prefers-reduced-motion: reduce` 停止持续动画与位移动画；加载状态仍保留可见文案与 aria-busy。

## 7. 本轮验证边界

最终定向布局/退出测试：`npm.cmd test -- src/layouts/layouts.test.js src/composables/useSignOut.test.js`，2 文件、14 项通过。覆盖三角色菜单、标题/内容插槽、顾客 embedded 无重复 header/main、公共退出、防并发、会话竞争、失败反馈和键盘焦点行为；不证明真实浏览器的 CSS 几何布局。开发中还执行过管理页联动回归，最终完整回归数量统一见阶段报告，不累加多次运行。

完整前端测试、生产构建、Chrome/Edge、1366×768 和手机尺寸预览、现有页面回归、色彩对比度、文件保护与 Git 状态统一以 `reports/PHASE_9_REPORT.md` 本轮真实记录为准。未执行、受环境限制或仍待负责人审阅的项目必须保留，不能因公共组件测试通过而宣称全 17 页面或 Phase 10～12 完成。
