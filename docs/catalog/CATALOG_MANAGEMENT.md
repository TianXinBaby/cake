# Phase 5 商品、分类与库存管理

日期：2026-11-28（Asia/Shanghai）。需求依据为根目录《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》（V1.1，实际修订 2026-11-24）第 3.2、3.4、3.7、4.3、5.1、5.3、6.1、8.2 节；原始 DOCX 未修改。

第 1～6 节保留 Phase 5 当时的实现、测试和遗留记录；其中订单页、下单及登录落点的描述属于历史状态。后续订单实现见[订单管理说明](../order/ORDER_MANAGEMENT.md)，本次 Phase 8.2 库存调整修复见第 7 节，不改写历史验证结果。

**当前状态（Phase 8.2.3，2026-12-09）**：UI-04 合法负数 `delta` 误拦截修复已完成，API-29 后端原契约保持不变；本次仅归档既有修复和负责人决策，Phase 8 整体继续 **PARTIAL**，见第 8 节及[负责人决策归档](../../reports/PHASE_8_2_3_DECISION_ARCHIVE.md)。

本轮对应小组成员二的分工：PROD-01～04、API-02～05、API-15～22、API-29～31、UI-02/04/10/11，数据表 `cake_category`、`cake_product`。两表已在 Phase 2 按原字典建立，本轮不需要新增或修改 DDL。完整验证记录见 [Phase 5 报告](../../reports/PHASE_5_REPORT.md)。

## 1 接口与返回

所有接口沿用统一响应 `{"code":200,"msg":"success","data":...}`；创建成功 HTTP 201、业务 code 仍为 200。ID 为十进制字符串，金额为两位小数字符串，时间为 `+08:00` ISO 8601 毫秒字符串。公开接口匿名可访问；经营接口要求 MERCHANT，并在服务层再次用登录账号绑定店铺，不采信客户端 merchantId。

| 编号 | 方法与路径 | 接收字段 | 成功结果与业务边界 |
| --- | --- | --- | --- |
| API-02 | GET `/api/products` | Query：merchantId 必填；page、size、categoryId、keyword 可选 | Product 分页；仅启用店铺、启用分类、已上架商品；售罄仍返回 |
| API-15 | GET `/api/products/{id}` | Path：id | Product；下架、分类禁用返回 40401，店铺不可用返回 40404 |
| API-16 | GET `/api/categories` | Query：merchantId 必填 | 仅该启用店铺的启用分类，按 sort、id 升序 |
| API-17 | GET `/api/merchant/products` | Query：page、size、categoryId、keyword、status 可选 | 本店 Product 分页，含下架商品、真实库存和上下架状态 |
| API-18 | GET `/api/merchant/products/{id}` | Path：id | 本店 Product；他店或不存在返回 40401 |
| API-19 | GET `/api/merchant/categories` | Query：status（0/1）可选 | 本店完整分类数组，含禁用分类 |
| API-03 | POST `/api/merchant/products` | categoryId、name、spec、price 必填；image、description 可空；可选 stock，默认 0 | HTTP 201，Product；status 固定 0，merchantId 取自登录绑定 |
| API-04 | PUT `/api/merchant/products/{id}` | 完整 PEdit：categoryId、name、spec、price 必填；image、description 可空 | Product；收 stock、status、merchantId 返回 40302，库存与归属不变 |
| API-05 | DELETE `/api/merchant/products/{id}` | Path：id | `{id,deleted:true}`；任一订单明细（含已取消）引用返回 40910 |
| API-29 | PATCH `/api/merchant/products/{id}/stock` | delta 非零整数、expectedStock 非负整数 | `{id,stock,updateTime}`；条件更新，旧值失配返回 40911，越界返回 40001 |
| API-30 | PATCH `/api/merchant/products/{id}/status` | status 0/1 | Product；分类禁用时上架返回 40913；同值返回当前对象且不改 updateTime |
| API-20 | POST `/api/merchant/categories` | name 必填；sort 可选默认 0 | HTTP 201，Category；status 固定 1，同店重名返回 40901 |
| API-21 | PUT `/api/merchant/categories/{id}` | name、sort 均必填 | Category；不接收 status；同店重名 40901，他店 40403 |
| API-22 | DELETE `/api/merchant/categories/{id}` | Path：id | `{id,deleted:true}`；仍有商品返回 40909 |
| API-31 | PATCH `/api/merchant/categories/{id}/status` | status 0/1 | Category；禁用它须无上架商品，否则 40909；同值不改 updateTime |

返回对象严格按 5.1.1：公开 `Product` 为 id、merchantId、merchantName、categoryId、categoryName、name、spec、price、stock、image、description、status；商家端另含 createTime、updateTime。公开 `Category` 为 id、merchantId、name、sort、status；商家端另含 createTime、updateTime。

## 2 公开可见性与筛选

公开列表固定 `merchant.status=1 AND category.status=1 AND product.status=1`；库存为 0 只影响下单，不影响展示。分类筛选只能命中本店分类，传入他店或禁用分类自然返回空数组，不泄露后台数据。keyword 去除首尾空白后最长 60 字符，按商品名称字面包含匹配，固定 `ESCAPE '!'` 转义 `!`、`%`、`_`，反斜杠按字面处理。商品按 id 降序、分类按 sort、id 升序，分页 page≥1、size 1～100，超出末页返回空 records。

公开详情先按 id 查询商品，再区分三种不可见原因：商品不存在或下架、分类禁用统一 40401；所属店铺不存在或停用统一 40404，不返回后台字段。

## 3 事务、锁与并发

商家写接口在事务内锁定当前 `sys_user`，复核角色=MERCHANT、status=1、token_version 与 JWT 一致，再从 `cake_merchant.user_id` 读取店铺，避免使用请求或旧会话中的归属。

| 操作 | 锁顺序与条件 | 冲突结果 |
| --- | --- | --- |
| 新增商品 | 锁本店分类 → 插入 status=0 商品 | 分类不存在/非本店 40403 |
| 编辑商品 | 锁目标分类 → 锁商品 → 再读商品 | 商品 40401、分类 40403、已上架改入禁用分类 40913 |
| 上下架 | 读商品取分类 → 锁分类 → 锁商品 → 复核分类未变 → 条件更新 | 分类禁用 40913，分类被并发改变 40911 |
| 库存调整 | 锁商品 → `stock=stock+delta` 条件更新，WHERE 同时校验 merchant_id、stock=expectedStock、结果在 0～2147483647 | 旧值 40911；delta=0、调整后负数或超限 40001 |
| 删除商品 | 锁商品 → 统计全部订单明细（含已取消）→ 删除 | 有引用 40910；外键在并发新增引用时兜底 |
| 分类启停 | 锁分类 → 禁用时锁本分类上架商品 → 更新 | 仍有上架商品 40909；同值幂等 |
| 分类删除 | 锁分类 → 锁本分类全部商品 → 删除 | 仍有商品 40909；外键兜底 |

商品与分类维护统一按“分类 → 商品”加锁，与分类停用检查使用同一分类行锁；库存只锁商品行，不覆盖订单扣减或回补结果。删除校验与删除同事务，唯一键 `(merchant_id,name)` 与 `(id,merchant_id)` 复合外键提供最终一致性保护。

## 4 参数错误与接口实现选择

- 参数失败仍为 HTTP 400／40001，`data.fieldErrors` 仅含实际公开字段与字符串数组；未知普通字段返回不可定位的 40001，受保护字段（id、merchantId、status、stock、createTime 等）优先 40302。
- price 只接受最多两位小数的十进制字符串，`>0` 且 `≤99999999.99`；stock、sort、delta、expectedStock 只接受 JSON 整数；分类/商品 ID 只接受正十进制字符串（最长 64 位无符号范围）。
- image 允许空、`/` 开头的站内路径或 http(s) URL，最长 255；description 最长 500，图片与纯文本不在前端执行。
- 普通编辑不接收 stock/status/merchantId；新商品即使传入 status 也返回 40302，服务层固定为 0。
- 公开与后台 keyword 均只匹配商品名称；分类名称不参与商品关键字搜索。这是原文未细化的实现选择。
- 编辑接口先校验分类再校验商品，因此“商品不存在且分类也非法”时返回 40403；单资源场景仍按原文 40401/40403 区分。
- API-30/31 同值返回当前对象且不改 updateTime，属于原文明确要求的幂等；API-04/21 的普通编辑每次刷新 updateTime。

## 5 页面

| 页面 | 路由 | 已实现内容 | 边界 |
| --- | --- | --- | --- |
| UI-01 登录页（协助补齐） | `/login` | 三角色共用、无角色选择、按服务器角色跳转、安全 redirect、401/403/423 提示 | 成员一评审归属；MERCHANT 暂无订单页，登录后落在商品管理 |
| UI-02 本店商品页 | `/shop/:merchantId` | 店铺名、电话、地址、简介、分类切换、关键字、分页、商品卡；售罄标识；40404/参数错误/空状态/加载态 | 电话/地址来自 API-34；下单动作等待订单模块 |
| UI-10 商品详情页 | `/shop/products/:id` | 商家、分类、规格、价格、库存、图片、纯文本详情；售罄禁止下单；40401/40404 友好提示与返回本店商品 | 下单按钮等待订单模块（Phase 6/10），当前明确禁用并说明 |
| UI-04 商家商品管理 | `/merchant/products` | 本店筛选分页、创建、编辑、库存增减（带 expectedStock）、上下架确认、删除确认、字段错误、40911 刷新提示 | 无他店切换、无平台入口；merchantId 只读 |
| UI-11 商家分类管理 | `/merchant/categories` | 分类列表、状态筛选、新增/改名/排序、启停确认、删除确认、40901/40909 就地提示 | 当前无分类商品数统计接口，页面不推测数量 |

商家路由守卫每次进入读取服务器当前账号；未登录访问后台/商家页跳转 `/login` 并保留目标地址，登录后按服务器角色返回。真实照片位于 `frontend/public/images/cake-01.png`～`cake-08.png`（4:3），`ProductImage.vue` 在图片地址为空或加载失败时回退到 `cake-placeholder.svg`。演示店铺「奶油星球」的数据由可提交的 `database/seed/05_demo_seed.sql` 提供（无明文密码，账号密码单独提供）；`database/demo/` 是旧的本机脚本，不提交。

## 6 验证范围与遗留

本轮完成 54 项 Catalog 契约、19 项 Catalog 集成、13 项公开商家契约、3 项公开商家集成、全量 452 项后端套件（MySQL 8.0.46，失败/错误/跳过 0）、151 项前端测试、生产构建、JAR 真实启动和 28 项 HTTP 联调检查，并用 8 张真实照片与「奶油星球」演示数据重拍 UI-01/02/04/10/11、表单与移动端截图。真实浏览器验证使用隔离临时 MySQL；UI-01 用真实登录后进入商家三页，不再依赖临时会话页，结束后已删除临时数据，不影响开发库。

未完成/待确认：

1. API-33/34 与 UI-01 由成员二协助补齐，需成员一评审归属；如成员一已有同名实现，以其版本为准合并测试。
2. 成员一 UI-05 商家订单页尚未实现，MERCHANT 登录后暂落在商品管理，不伪造订单入口；UI-07/08/12/13 仍待页面阶段。
3. MySQL 测试断言与 `DatabaseTool` 已按用户决定放宽为 8.0.x，全量套件在 8.0.46 通过；不再强制全组安装 8.0.19，临时实例验证后已删除，未改用户数据库。
4. 真实照片已接入（`frontend/public/images/cake-0X.png`），单张最大约 1.7 MB，本地演示可用；部署或弱网演示前建议压缩到 300～500 KB。
5. 完整 TC-07～11、29、35、36、38、41、42、46 仍需等待订单、统计等模块后在 Phase 13 统一验收，本轮只验证商品分类库存及公开店铺/登录相关部分。

## 7 Phase 8.2：UI-04 合法负数增减量修复（2026-12-08）

### 7.1 既有接口契约与实际缺陷

API-29 后端原已支持合法负数 `delta`，本次未修改其路径、请求字段、服务或 SQL。前端 `catalog/validation.js` 的 `stockInput` 复用了只接受非负数的整数解析，导致 UI-04 拒绝合法减库；输入框本身没有 `min=0`，无需替换组件或重新设计页面。

修复后仅 `delta` 使用有符号整数解析，`expectedStock`、初始库存和分类排序仍使用非负整数解析。输入转换后明确检查 `Number.isSafeInteger`，不使用 `parseInt` 截断小数，不将空值转换为 0。库存调整保持以下范围：

- `delta` 为 `-2147483647～2147483647` 内的非零整数；正数增加，负数减少。
- `expectedStock` 为 `0～2147483647` 内的整数。
- `expectedStock + delta` 必须在 `0～2147483647`；减至 0、增加至 INT 上限均合法，负结果或超上限不提交。
- 空白、非数字、小数、NaN、Infinity、非安全整数及非法 `expectedStock` 均显示字段错误，不发送调整请求。

### 7.2 提交、冲突与失败恢复

页面继续调用 `PATCH /api/merchant/products/{id}/stock`，JSON 只有 `delta`、`expectedStock`，不直接覆盖库存。成功提示使用 API-29 返回的真实 `stock`，随后重新查询商品列表。失败保留输入与原显示值，不伪造库存变化；提交期间禁用相关按钮，并在函数入口防止重复请求。

40911 仍表示库存已变化：读取该商品最新库存作为新的 `expectedStock`，保留用户输入的增减量，并提示核对后重试。网络异常恢复按钮状态、保留输入，允许后续重新提交。弹窗现明确说明正负含义及调整结果的范围。

### 7.3 与已确认方案 A 的关系及验证边界

负责人批准的 DEC-01 规定，订单回补越界时整笔取消回滚；库存本身确有真实业务变动依据时，才可使用 API-29 合法调整后重新尝试取消。已提交的库存调整与后续取消是两个事务：取消再次失败不会撤销前一次真实调整，调整后也不保证取消必然成功。禁止虚构损耗、无依据减库或直接修改数据库绕过上限。

新增测试覆盖用户指定的完整 12 行库存边界矩阵、异常输入，以及页面合法正负调整、减至零、40911、网络失败和重复提交。具体测试执行、构建、真实 MySQL 与 Chrome/Edge 结果见[Phase 8.2 报告](../../reports/PHASE_8_2_REPORT.md)；测试用例和组件模拟不代替浏览器或数据库事务验收。

## 8 Phase 8.2.3：库存调整修复归档（2026-12-09）

Phase 8.2 已完成 UI-04 对合法负数 `delta` 的误拦截修复。正数和合法负数均允许；`delta=0`、小数及调整结果超出 `0～2147483647` 的请求拒绝，其他非法输入继续按第 7 节处理。API-29 后端原本支持合法负数，本次归档不改变 `PATCH /api/merchant/products/{id}/stock`、`delta`/`expectedStock` 字段、条件更新、返回对象或错误码契约。

方案 A 继续要求库存回补溢出时整笔取消事务回滚；只在库存确有真实业务变动依据时使用既有 API-29 合法调整后重新尝试取消，不虚构损耗、不截断或丢弃应回补库存。长期库存容量不足已由负责人接受为已知业务边界，不作为 Phase 8 最终验收阻断项；长期业务处置尚未解决。超过 INT 上限时取消事务失败，订单及全部库存保持原状；不新增重试、延期、终止、自动放弃回补或人工干预规则。

本轮未运行测试、构建或连接数据库，修复验证结果引用原[Phase 8.2 报告](../../reports/PHASE_8_2_REPORT.md)，不计作本轮重跑。三项负责人决策及 11 条 ALTER TABLE 偏差的限定接受范围见历史[决策归档](../../reports/PHASE_8_2_3_DECISION_ARCHIVE.md)，历史测试、PARTIAL 结论及偏差证据保留；最新专项状态为 **PASS（Codex 建议，待负责人最终确认）**，Phase 8.2 技术交付完成，依据见[最终验收报告](../../reports/PHASE_8_FINAL_ACCEPTANCE.md)。完成后停止，不进入 Phase 9。

## 9 Phase 8 最终验收衔接（2026-12-09）

UI-04 正负 delta、完整整数边界与失败恢复，以及 UI-05 库存失败提示的历史验证证据已复核；API-29 后端契约保持。自动取消保持默认 60 秒、每轮最多 500 笔、原排序、单笔回滚及后续扫描重试，不承诺容量长期不足订单最终取消。不新增异常状态、数据库表、API、管理员页面、复杂调度或独立库存审计模块，不再要求 Phase 8.4 额外异常处理开发。11 条 ALTER 偏差仍属于负责人已接受的已记录执行偏差，不要求回滚；保留分类 A 和原违反禁令事实，不扩大到 CREATE DATABASE、CREATE TABLE、CREATE INDEX 或 ALTER USER，不描述成完全合规。
