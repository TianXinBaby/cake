# Phase 10 双浏览器模拟 API 验收证据

日期：2026-12-10（Asia/Shanghai）。本目录仅记录**真实 Chrome / Edge 浏览器 + Axios 内存模拟 API**，没有访问后端或数据库，不作为真实接口联调计数。

| 浏览器 | 最终结果 | 最终断言 | 最终截图 | 原始记录 |
| --- | --- | --- | --- | --- |
| Chrome 158.0.8127.108 | PASS | 122 项 | 30 张 | [chrome-checks.json](chrome-checks.json) |
| Edge 158.0.4370.61 | PASS | 122 项 | 30 张 | [edge-checks.json](edge-checks.json) |

两浏览器分别在 1366×768、390×844 查看 UI-01、02、03、07、08、09、10、12、13；记录唯一 h1、页面水平边界及商品图片尺寸。已人工查看九页代表截图，并补看 Edge 窄屏注册、商品详情及支付弹窗。最终均没有捕获到未处理 JavaScript 异常或 Vue/组件 console 警告。

主任务锁定最终生产源码后，已再次完整运行相同脚本并覆盖最终 JSON 与截图，结果仍为各 122 项、30 张截图。最终浏览器运行期间记录的 [69 份生产源码 SHA-256](source-manifest.json)与[收尾稳定性比较](source-stability.json)一致，0 份变化；不将源码调整前或 HMR 中途的截图作为最终记录。

额外验证包括：登录 Tab 与可见焦点；三角色登录后的实际路由；匿名选购跳登录并保留 checkout 目标；三角色本人资料布局；只读绑定大整数 ID；注册必填、重复手机号、字段关联、请求白名单及成功跳转；昵称服务端多字段消息、草稿保留、修改成功；错误原密码保留会话、改密成功清除会话；商家搜索分页与本店参数；商品分类归属和售罄禁用；切店取消保持原路由/选购、确认清空；配送地址保留、网络重试复用 requestId、白名单与后端金额；自提隐藏地址、混店阻断；商品历史快照、订单时间线、已支付没有取消按钮；模拟支付免责声明、成功/失败与 409 刷新；手机弹窗边界、Tab 焦点圈定、Escape 与焦点恢复；取消原因验证及确认；截止倒计时禁付并刷新而不改客户端订单状态；404、空态、加载、500 安全错误与重试；40102 清理登录态和角色越权路由阻断。

## 可复现命令

在 `D:\study\cake\frontend`，已有依赖下先启动本地 Vite，再运行脚本：

```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 5180 --strictPort
node.exe src/shop/phase10-browser.mjs
```

预览入口为 `src/shop/phase10-preview.html`，对应 JS 有 DEV 限制，使用真实应用 Vue/Router/Pinia/Element Plus 和业务页面，Axios 请求由两店模拟夹具接管。脚本不安装依赖、不开用户浏览器会话，使用自有 headless 临时 profile、关闭扩展以避免 Edge 外部扩展连接噪声。所有手机号、账号、令牌和密码均为明确模拟夹具；没有读取或保存真实凭据。浏览器由脚本关闭，本轮自启的 5180 Vite 在验收结束后停止。

早期脚本开发曾出现匹配静态成功提示过早、等待弹窗路由 Promise、未等待订单刷新及选择器转义问题，修正的是验证脚本。早期 Edge 临时 profile 还出现外部扩展连接异常，关闭扩展后最终重跑通过。目录中保留 `*-failure-*` 开发失败截图，不计入最终 30 张；最终截图清单严格以两个 JSON 的 `screenshots` 数组为准，重复运行不累加。

## 代表截图

- [登录手机](chrome-ui01-390.png)、[注册手机](edge-ui08-390.png)、[个人中心桌面](chrome-ui07-1366.png)。
- [商家列表桌面](edge-ui12-1366.png)、[店铺详情手机](edge-ui13-390.png)、[本店商品手机长名](chrome-ui02-390.png)、[商品详情手机](edge-ui10-390.png)。
- [确认订单手机](chrome-ui09-390.png)、[我的订单手机](chrome-ui03-390.png)、[模拟支付弹窗手机](edge-payment-dialog-390.png)。
- [注册重复手机号](chrome-register-duplicate-390.png)、[个人资料字段错误](chrome-profile-field-errors-390.png)、[切店确认](chrome-switch-shop-390.png)、[付款截止](chrome-orders-expired.png)、[后端金额](chrome-checkout-backend-amount.png)。

此结果不替代真实数据库幂等、库存、权限或支付事务验证，不将模拟适配器结果计入真实 HTTP 请求数，也不替代 Phase 13 全系统验收。
