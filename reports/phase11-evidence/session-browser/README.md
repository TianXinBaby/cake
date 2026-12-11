# Phase 11 本轮独立浏览器验收

日期：2026-12-11（Asia/Shanghai）。真实 Chrome 158.0.8127.108 与 Edge 158.0.4370.61；每个浏览器最终 **154 项断言通过、0 失败、0 未捕获 JS 异常、0 console 警告或错误、37 张最终截图**。`chrome-checks.json` 和 `edge-checks.json` 是本轮最终结果，分别包含全部断言、场景观察值和精确截图清单。两浏览器各自运行前后的 77 份生产 Vue/JS/CSS 文件 SHA-256 均一致，`sourceStability.changed=[]`。

**API 模式为 MOCK。** 浏览器实际运行项目业务页面和公共组件，通过独立 DEV 夹具中的 Axios 内存 adapter 返回模拟数据；没有访问后端、数据库、正式账号或线上服务。浏览器通过不等于真实接口联调或数据库验收通过。

执行目录 `D:\study\cake\frontend`，实际命令：

```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 5182 --strictPort
node.exe src/merchant/session-phase11-browser.mjs
```

使用独立 `session-phase11-preview.html/js` 和 `session-phase11-browser.mjs`，未修改已有 `phase11-preview.html/js`、`phase11-browser.mjs` 或历史 `browser/` 证据。仅启动本轮 Vite 5182 和自有临时 profile 的浏览器；没有安装依赖。

结束后停止本轮 Vite 并关闭自有临时 profile 浏览器。`runtime-cleanup.json` 记录 5182 无监听、两个最终临时 profile 没有遗留浏览器进程。

四页 UI-04/05/06/11 均覆盖 1366×768、1920×768、390×844；检查唯一页面标题、无页面级横向溢出、蓝灰管理布局和四个商家导航。窄屏表格可在表格区域横向滚动，商品长表单弹窗可在弹窗内纵向滚动。商品/分类/库存/拒单/自提弹窗另覆盖桌面及窄屏的尺寸、焦点与 Escape 恢复。统计页检查实际既有 ECharts SVG、日/月参数、补零明细、当前店名与商品历史快照、空态和安全错误反馈。

订单新增专项实际观察：

- 首次完整待接单队列只建立基线；默认计时器随后请求已有 API-07。新增待付款订单不提醒、不发声，变为待接单后才出现含订单号、金额及历史商品摘要的提醒。
- 提醒可打开对应订单；同一 ID 在后续刷新只有一条提醒、一次音频调度。真实鼠标点击开启提示音后才创建 AudioContext；显式关闭后新订单继续页面提醒且不再调度声音。拒绝播放通过夹具模拟浏览器音频权限失败，页面提示和订单刷新继续。这里验证的是浏览器音频 API 调度，没有物理音箱听验。
- 独立队列夹具真实执行状态筛选、createTime/id 降序、分页 slice 与 total。103 笔历史待接单需读取 size=100 的两页；零条初始提醒。商家屏幕保持第 2 页及待接单筛选时，新订单仍被独立扫描识别，待接单总量成为 104。
- 刷新时未提交筛选草稿、正在查看的详情和拒单原因保持。队列请求的 `maxPendingPolls=1`；操作未由轮询自动提交。
- 点击暂停后下一完整 3 秒周期无订单请求，恢复立即读取。隐藏/恢复通过显式模拟 `document.visibilityState` 与 `visibilitychange` 事件验证，不是操作系统切换真实窗口的人工验收。
- 模拟网络中断时保留当前数据、仅一个行内失败状态且没有连续消息弹窗；恢复网络后自动刷新并清除失败状态。离开路由、清空登录会话后，观察下一完整周期不再发订单请求。
- 新提醒的商品摘要 API-27 延迟时，暂停轮询触发 AbortSignal；“正在读取商品摘要”收束为“商品摘要暂不可用，请查看订单。”，查看入口仍能取得对应订单详情，提醒保持唯一。模拟账号被禁用返回 40301 后清除当前会话、显示登录页，下一完整周期没有订单请求。
- URL 中伪造 merchantId 不进入经营请求白名单；匿名、CUSTOMER、ADMIN 的页面访问和前端守卫覆盖，仅证明前端交互隔离。后端独立权限与归属依据源码静态审计及历史报告，本轮没有后端请求验证。

`observations` 保留各场景最后 12 条模拟请求（含方法、路径、参数、模拟请求起始时间）、待接单数量、提醒内容、音频创建/调度次数与最大同时队列请求数。没有凭据和真实业务数据。

初次准备运行中，原有库存回补失败场景在错误文本出现后立即读取按钮 disabled，发生时序断言失败；截图确认状态/原因保留且按钮随后恢复。本轮仅在脚本增加等待按钮恢复，没有为此修改或放宽产品业务规则。两张 `*-failure-restore-failure.png` 保留早期失败证据，不计入最终每浏览器 37 张。`attempt-2-*.json` 保留先前每浏览器 149 项结果；`attempt-3-*.json` 保留后一次 Chrome 151 项通过及 Edge 因运行期间生产源码 HMR 导致的失败。新增摘要中断修复后，以当前最终 JSON 的 154 项和源码稳定性为准，完整重跑两浏览器通过，不累加历史次数。

代表截图：`chrome-ui04-1920.png`、`chrome-ui06-390.png`、`chrome-realtime-notices.png`、`chrome-realtime-draft-preserved.png`、`chrome-realtime-cross-page.png`、`chrome-realtime-mobile-audio-denied.png`、`chrome-realtime-summary-canceled.png`、`edge-realtime-network-failure.png`。`chrome-contact-sheet.png` 与 `edge-contact-sheet.png` 为最终截图目录总览，不额外计入验收截图数量。

分页可靠性仍受既有 API 的 offset 分页与跨请求快照边界限制：夹具的稳定跨页和重复检测通过，不能证明频繁并发变化时绝不遗漏瞬时待接单状态，也不能将 3 秒轮询称为推送或强实时。
