# 成员四剩余工作：销售统计与平台订单查询需求审计

审计日期：2026-12-10（Asia/Shanghai）。项目目录：D:/study/cake。

**结论：商家订单履约已有实现及历史验证交付；API-09、32、42、43、44、45 与 UI-06、16、17 均为 MISSING。** 已有认证、订单快照、QOrder 校验、分页和布局可复用，但不能据此认定目标接口或页面已部分实现。本轮只做需求审计、源码及测试定义盘点，唯一新增文件为本报告；没有实施业务功能，也不对未运行的功能作 PASS 判断。

状态定义：COMPLETE＝已有实现且有相应符合性证据；PARTIAL＝部分完成；MISSING＝尚未实现；MISMATCH＝已有实现或文档陈述与要求不一致。历史验证结果、本轮静态观察和未来验收目标分别记录。

## 1. 当前 Git 分支和 HEAD

| 项目 | 本轮实查 |
| --- | --- |
| 项目路径 | D:/study/cake |
| 仓库 | [TianXinBaby/cake](https://github.com/TianXinBaby/cake)；仅读取本地 remote 配置，未访问远程 |
| 当前分支 | lihaideyonghu-dev，与附件指定一致 |
| 当前 HEAD | ecc526c190a884c45da4ea4973c9ada2038b7509 |
| 跟踪分支 | origin/lihaideyonghu-dev |
| 开始状态 | git status -sb 仅输出分支行；无受跟踪修改、暂存内容或未忽略的未跟踪文件 |
| 历史 HEAD 的适用范围 | 既有最终验收报告记录的 7b40745 属历史基线，不当作本轮 HEAD |

已经执行只读检查：git branch --show-current、git status -sb、git rev-parse HEAD、git remote -v、git diff --cached --name-only、git ls-files。未切换分支，未执行 fetch、add、commit、push、merge、reset、clean、rebase 或 git init。

## 2. 当前工作区状态、保护与依据

开始时工作区干净。本轮新增本报告后，预期唯一变化是未跟踪的 reports/MEMBER_4_REMAINING_SCOPE_AUDIT.md；既有文件不覆盖、不删除、不清理。收尾实查见第 21 节。

已阅读附件要求、根目录 AGENTS、README、PROJECT_STATUS、TODO、正式阶段计划、需求基线和追踪矩阵、订单说明、Phase 8 原报告、Phase 8.2 技术报告及 Phase 8 最终验收报告；并完整读取当前需求 DOCX 正文、24 张表、API 明细、页面及 TC-01～46，结合实际前后端源码和测试定义核对。

| 保护对象 | 开始时证据 |
| --- | --- |
| 全部 232 个受跟踪文件 | 按 git -c core.quotepath=false ls-files 的顺序，将每个相对路径、制表符、文件 SHA-256 以 LF 连接，对 UTF-8 内容计算整体摘要：360BCD4E27764A5AEBA69B28362B9CB32AC32F9618798ED11CBE0C991558972E |
| 当前实际需求文件 | 第5组+肖琳+蛋糕店订单管理系统需求说明书.docx；SHA-256：6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7 |
| PHASE_8_FINAL_ACCEPTANCE.md | SHA-256：6A2B4DA709136B2A66E3DAAB54E5CD5320442BE48A6E7614A4009390049217A8 |
| PHASE_8_REPORT.md | SHA-256：637644BE12DF21B30481DFDC26A182EEACAD762A71760B16C71BB912091BC667 |
| PHASE_8_2_REPORT.md | SHA-256：89A5E2512C47172651F9E94397B340022B249DB3110A58529B3ACADA481B012B |

根 AGENTS 和正式计划仍保留 Phase 0 的历史授权文字及“无 Git 仓库”旧勘察结论；本轮依用户附件明确授权进行只读审计并新增这一份报告。实查已是 Git 仓库，不修改旧规则、不扩展为代码实施授权。

本轮需求定位使用真实章节和表格条目，不提供未渲染核实的页码。DOCX 仅在内存中读取 OOXML，未修改、另存或作版式验收。

## 3. 成员四完整功能范围

| 功能 | 对应编号及页面 | 当前归类 |
| --- | --- | --- |
| 商家本店订单查询、接单 | ORDER-02/07；API-07/27/41；UI-05 | COMPLETE，已有交付与历史验证，最终验收建议仍待负责人确认 |
| 订单状态流转、拒单与取消 | ORDER-03/04 商家侧；API-08/28；UI-05；已批准共享回补方案 A | COMPLETE，同上；保留已接受的长期库存容量边界 |
| 商家销售额、完成订单量及热销排行 | STAT-01/02；API-09/32；UI-06 | MISSING |
| 平台销售额、完成订单量及热销排行 | STAT-01/02；API-44/45；UI-17 | MISSING |
| 平台订单分页与详情 | ORDER-02 平台侧；API-42/43；UI-16 | MISSING |

成员四的剩余范围是六个 GET 接口和三个页面及相应测试。本轮不包含新增订单写操作、管理员代经营、真实支付、退款、SKU、库存流水、报表快照表或其他成员的注册、商品、分类等功能。

## 4. 已完成的商家订单履约功能

当前 [MerchantOrderController](../backend/src/main/java/com/cake/platform/controller/order/MerchantOrderController.java) 第 27～65 行已有五个接口；[MerchantOrderService](../backend/src/main/java/com/cake/platform/service/order/MerchantOrderService.java) 和 [OrderMapper](../backend/src/main/java/com/cake/platform/mapper/OrderMapper.java) 实现本店查询及经营状态转换。

| 已交付项 | 源码及历史交付内容 |
| --- | --- |
| API-07/27 | 本店 QOrder + userId 的分页/详情、快照、联系信息、事件时间；merchantId 来自服务器身份，跨店统一 40402 |
| API-41 | 专用接单 7→1，acceptTime 只写一次，不再次扣库存 |
| API-08 | 1→5；配送 5→2→3；自提 5→6→3；校验原状态、方式、事件和本店归属 |
| API-28 | 0/7/1 取消或拒单；原因、状态、时间与全部原明细回补同事务，保留已发生 payTime/acceptTime，重复不再次回补 |
| 库存方案 A | 任一商品回补超有符号 INT 上限则整单失败回滚；共享恢复器、升序锁、long 计算和 SQL 范围保护保持 |
| UI-05 | /merchant/orders；分页筛选、快照详情、allowedActions、操作确认、原因、自提核验、防重复和失败恢复；现有商家默认登录入口 |

[最终验收报告](PHASE_8_FINAL_ACCEPTANCE.md)第 2～8 节承接旧报告：商家专项为“PASS（Codex 建议，待负责人最终确认）”，Phase 8.2 技术交付完成。指定 11 条 ALTER TABLE 偏差已获限定接受、不要求回滚；历史违反当轮禁令的事实仍保留。长期库存容量不足被接受为非阻断已知边界，长期处置尚未解决，不能因此重开异常处置开发或改自动取消机制。

[Phase 8 报告](PHASE_8_REPORT.md)记录后端 486、前端 190、Chrome/Edge 各 25 项；[Phase 8.2 报告](PHASE_8_2_REPORT.md)记录后端 test/package 各 503、前端 250、真实 MySQL 227（503 子集）、最终 JAR 上 Chrome/Edge 各 69 项。这些是历史阶段记录，不累加、不当作本轮复跑。本轮阅读报告及测试定义，没有重新核验全量原始日志、浏览器截图或数据库。

上述 COMPLETE 表示本专项已有实现和历史符合性证据，不替负责人完成最终批准，也不覆盖 TC-25 的“完成后统计可见”、平台查询、统计、万单性能或系统全量验收。

## 5. API-09 实现情况

**MISSING：GET /api/merchant/stats/sales。** 原文第 3.2、3.6、5.1.1、5.3 API-09 及 UI-06；[追踪矩阵](../docs/requirements/TRACEABILITY_MATRIX.md)第 213～223 行。

| 必需行为 | 当前盘点与待补内容 |
| --- | --- |
| 仅 MERCHANT 本店，服务器取得 merchantId | 无目标入口及本店统计 Service；现有身份链可复用。客户端传 merchantId 应按 40302 拒绝，不能静默忽略 |
| granularity、startDate、endDate 全部必填 | 无统计 DTO；granularity 仅 day/month，日期为北京时间 YYYY-MM-DD 零点 |
| 仅 status=3，按 complete_time 半开范围 | 无聚合查询；不能按 create_time/pay_time，也不能复用订单列表的创建时间口径 |
| 日/月、366 天/月初及 12 个月限制 | 无日期范围校验和时间桶生成 |
| 主表金额及订单量独立聚合 | 无 SUM(total_amount) 与按订单主键计数；一个多明细订单只计一次 |
| totals 与升序补零 series | 无 Sales VO、空数据处理或同请求一致性快照实现 |

Sales 必需字段为 merchantId、granularity、startDate、endDate、totals{salesAmount,orderCount}、series[{period,salesAmount,orderCount}]。金额固定两位字符串，缺桶为 salesAmount="0.00"、orderCount=0；全无数据仍返回完整时间桶。本接口没有专属测试定义或本轮运行证据。

## 6. API-32 实现情况

**MISSING：GET /api/merchant/stats/hot-products。** 原文第 3.6、5.1.1、5.3 API-32；追踪矩阵第 489～499 行。

| 必需行为 | 当前盘点与待补内容 |
| --- | --- |
| 本店已完成订单、complete_time、日期必填且≤366 天 | 无目标 Controller/Service/请求对象；禁止客户端 merchantId |
| 按 product_id 分组 | 无明细 quantity、subtotal 汇总；不同规格对应独立商品 ID，独立排名 |
| 前十及稳定排序 | 无 quantity DESC、明细 salesAmount DESC、product_id ASC 排序和连续 rank |
| 商品历史快照 | 无范围内最新完成明细选择：complete_time DESC、order_id DESC、明细 id DESC，读取其 productName/productSpec |
| 下架商品及历史保留 | 无目标查询；不得通过当前商品上架状态、当前名称或分类启用状态过滤历史 |
| 空数据及隔离 | 无 HotProducts 响应、items=[] 或 A/B 店隔离专属测试 |

HotProducts 必需字段为 merchantId、startDate、endDate、items[{rank,merchantId,merchantName,productId,productName,productSpec,quantity,salesAmount}]；最多十项。原文的“无数据空数组”指对象内 items=[]，不是把整个 data 改为数组。请求不包含 granularity、topN 或分页参数。merchantName 历史快照选择仍有 REQ-Q08，见第 16 节。

## 7. API-42 实现情况

**MISSING：GET /api/admin/orders。** 原文 ORDER-02、5.1 QOrder、5.1.1、5.3 API-42；追踪矩阵第 609～619 行。

[AdminController](../backend/src/main/java/com/cake/platform/controller/admin/AdminController.java)第 18～62 行只有商家及顾客管理；OrderMapper 第 94～114 行是本人查询，第 156～176 行是本店查询，均不能代替平台全范围 list/count。

待补 ADMIN 专用只读入口及 QOrder + merchantId + userId 参数适配，所有已提供筛选共同生效；返回 OrderSummary 分页，固定 allowedActions=[]。

| 参数与返回 | 必须保留的约束 |
| --- | --- |
| page、size | page≥1；size 默认 10、上限 100；超末页 records=[]；现有 page 默认 1 是可复用实现选择，原文没有单独写该默认值 |
| orderNo、status、orderType | orderNo≤32 且精确匹配；状态完整枚举 0～7；orderType 为 1/2 |
| startTime、endTime | 可选但必须成对；带 +08:00 的 ISO 8601 毫秒时间；start<end，≤366 天；按 create_time 的左闭右开区间 |
| merchantId、userId | 可选正十进制字符串；未传不强加当前商家或当前顾客范围 |
| 排序及内容 | createTime DESC、id DESC；经营/平台 Summary 含 userId，不展开 items；ID 为字符串，金额两位字符串，未发生事件为 null |
| 权限与只读 | 非 ADMIN 40302；筛选错误 40001；不提供支付、接单、取消或履约入口 |

现有 OrderRequests.list 第 35～43、87～119 行会把 merchantId/userId 视为受保护参数；商家适配只额外允许 userId。不能将该入口直接接到平台，否则合法筛选会被拒。应增加管理员适配并复用公共 QOrder 校验，保留顾客/商家原白名单。无目标 Controller、平台 Mapper 查询或专属测试；本轮未发送 HTTP 请求。

## 8. API-43 实现情况

**MISSING：GET /api/admin/orders/{id}。** 原文第 5.1.1、5.3 API-43；追踪矩阵第 621～631 行。

缺 ADMIN 专用详情入口、全平台按 ID 读取和安全 VO 组装、40402 及只读测试。响应必须为 OrderDetail，固定 allowedActions=[]，包含：

- OrderSummary 全字段，含 userId、merchantId、下单 merchantName、联系方式及 payTime/acceptTime/completeTime/cancelTime 等摘要事件。
- address、remark、startTime、deliveryTime、readyTime、cancelReason、updateTime。
- items 的 id、productId、productName、productSpec、price、quantity、subtotal，全部使用订单历史快照。

不得暴露 requestHash；requestId/replayed 仅为创建及幂等重放扩展，不是本接口常规字段。订单不存在返回 40402。

已有 [MerchantOrderSummaryView](../backend/src/main/java/com/cake/platform/vo/MerchantOrderSummaryView.java)第 8～19 行和 [MerchantOrderDetailView](../backend/src/main/java/com/cake/platform/vo/MerchantOrderDetailView.java)第 8～25 行含平台所需字段，其 from 方法可显式传空 actions，避免重复 VO；现有顾客 VO 不含 userId。可以复用 OrderItemView、OrderRecord、OrderItemRecord、orderItems 查询及安全映射，不能把 ADMIN 传入强制 MERCHANT/本店的 MerchantOrderService，也不能沿用其经营动作计算。

## 9. API-44 实现情况

**MISSING：GET /api/admin/stats/sales。** 原文第 3.6 STAT-R01～07、5.1.1、5.3 API-44；追踪矩阵第 633～643 行。

缺 ADMIN 入口、统计 Service/Mapper/DTO/VO 及专项测试。必须与 API-09 共用统计口径：三个统计参数必填；status=3、complete_time、北京零点半开区间、日/月限制、主表独立金额/计数、totals 与升序补零 series、同请求一致性快照。

merchantId 不传为全平台，Sales.merchantId 明确返回 null；传值统计指定店，停用仍可查历史，商家不存在返回 40404，参数或范围错误 40001。可复用 AdminMapper 第 23～24 行不按启停过滤的商家读取作存在性判断；不能使用仅公开营业商家的查询来判断历史统计范围。

## 10. API-45 实现情况

**MISSING：GET /api/admin/stats/hot-products。** 原文第 3.6、5.1.1、5.3 API-45；追踪矩阵第 645～655 行。

缺 ADMIN 入口、全平台/指定商家明细排行、查询对象/VO 及测试。必须与 API-32 共用完成订单、完成时间、明细数量/金额、product_id 分组、三层排序、前十、最新商品快照及空 items 规则；每项包含 merchantId、merchantName 等商家与商品历史信息。

merchantId 可选，指定不存在商家同样明确返回 40404；停用店铺的历史已完成订单仍参与。不得因商家账号/店铺停用或商品下架排除历史，不得把公开营业过滤条件复制到统计 SQL。REQ-Q08 的店名快照规则仍待确认；不存在已经实现但需要纠偏的目标排行逻辑。

## 11. UI-06 实现情况

**MISSING：/merchant/dashboard。** 原文第 6.1 UI-06；追踪矩阵第 668 行。

[router/index.js](../frontend/src/router/index.js)第 79～88 行仅注册商家 products/categories/orders；[MerchantLayout](../frontend/src/layouts/MerchantLayout.vue)第 34～38 行没有统计入口。views/merchant 没有 Dashboard 页面，API 模块没有 API-09/32 调用，也无该页测试。

待实现本店日/月及日期查询、销售额、完成订单量、折线图/柱状图、前十热销、空值及零值显示、加载和失败恢复。不得提供商家切换；销售与排行刷新传同一日期范围，排行不携带 granularity。复用现有 MERCHANT 守卫和商家布局；后端仍独立限定本店。保留现有商家默认登录入口 /merchant/orders。

## 12. UI-16 实现情况

**MISSING：/admin/orders。** 原文第 6.1 UI-16；追踪矩阵第 678 行。

router 第 69～77 行管理员子路由只有 merchants/users；[AdminLayout](../frontend/src/layouts/AdminLayout.vue)第 31～34 行没有订单入口；views/admin 无 Orders 页面；[orders.js](../frontend/src/api/orders.js)第 14～51 行仅顾客及商家接口。没有平台分页、完整 QOrder + 商家/用户筛选、只读详情、快照和事件展示或专项测试。

未来应独立实现平台只读页面。已有商家 OrdersView 第 4～6 行导入写请求，第 208～228 行有 submitAction，第 268～270、294 行有经营按钮，不能直接挂载为平台页。可参考其快照/事件渲染并原样复用分页、错误组件；必须无支付、接单、拒单、取消、履约写按钮与请求。

## 13. UI-17 实现情况

**MISSING：/admin/dashboard。** 原文第 6.1 UI-17；追踪矩阵第 679 行。

无路由、导航、Dashboard 页面、API-44/45 请求或专项测试。待实现全平台/指定店、日/月、日期范围、销售额与订单量图表、前十排行、零数据及加载/错误反馈；停用商家仍可选并保留历史。

现有 [admin.js](../frontend/src/api/admin.js)第 8～9 行 listMerchants 可复用，在不按 status 过滤时支持全部店铺；[MerchantsView](../frontend/src/views/admin/MerchantsView.vue)第 105～107 行已体现全部/启用/停用筛选。商家选择不能改用仅公开营业店铺接口。

当前 components 只有 admin/catalog 通用组件，无统计图表。package.json 第 17～29 行及锁文件未发现 ECharts 依赖。原文第 2.3“运行环境与技术选型”表“其他”一行列有 JWT、Knife4j、ECharts，历史基线第 232 行也保留该选型；后续应按原文接入 ECharts 及所需图表能力，如需替代须由负责人确认。本轮不安装依赖。

## 14. 后端缺失功能清单与可复用基础

| 层次 | 状态 | 缺失与复用边界 |
| --- | --- | --- |
| Controller | MISSING | 六个目标 GET；已有商家订单和平台管理 Controller 不包含目标路径 |
| Service | MISSING | 平台全范围只读订单；销售/热销共享口径、范围、补零、存在性及一致性快照 |
| Mapper | MISSING | 平台 list/count/detail、主表销售计数、明细销量金额、最新快照选择和 Top10 |
| DTO | MISSING | 管理员订单筛选适配；严格 YYYY-MM-DD 与 day/month 统计参数白名单/范围校验 |
| VO | MISSING | Sales、HotProducts；平台 OrderSummary/Detail 可复用已有含 userId 的 VO，无须重复建设 |
| Entity/数据投影 | PARTIAL | OrderRecord/OrderItemRecord 已有历史所需字段；统计聚合投影尚无，内部 record 即可按实际需要补充，不等同新增实体表 |
| 权限基础 | COMPLETE（现有基础） | AuthenticationConfiguration 第 23、49～57 行已有 method security 及 ADMIN/MERCHANT 路径规则；JwtAuthenticationFilter 第 32～44 行与 AuthenticationService 第 83～105、147～161 行校验数据库当前身份、角色、启停、版本和绑定。不能据此认定六 API 存在或其权限已验收 |
| 时间/序列化基础 | COMPLETE（现有基础） | application-dev.yml 第 3 行已有 JDBC +08:00 会话，JacksonConfiguration 第 19～36 行已有响应时间格式；统计日期仍需单独校验 |
| 测试 | MISSING（目标专项） | 无六目标 API 的成功、异常、隔离、快照、补零、排序、一致性及平台只读测试 |

[OrderRequests](../backend/src/main/java/com/cake/platform/dto/OrderRequests.java)第 87～119 行、MerchantOrderRequests 第 25～41 行以及现有 OrderRequestsTests/MerchantOrderRequestsTests 提供公共 QOrder、非法参数、366 天与权限字段边界参考；MerchantOrderHttpMySqlTests 第 125～190 行包含本店 AND 查询、历史详情、非商家拒绝等定义。它们不覆盖平台入口或统计。

MerchantOrderService 第 31～35 行、AdminService 第 31～36 行有只读 TransactionTemplate 模式，但 readOnly 标记本身不是 STAT-R06 一致性已完成的证据。当前无目标统计实现/并发测试，应在后续验证同一销售请求的 totals/series 读取同一快照。

## 15. 前端缺失功能清单与可复用基础

| 层次 | 状态 | 当前盘点 |
| --- | --- | --- |
| 请求模块 | MISSING | 六目标 GET 封装、商家/平台各自参数白名单及测试 |
| Vue 页面 | MISSING | 商家统计、平台订单、平台统计三页 |
| Router/导航接入 | MISSING | 三条路由及布局入口；不是已有占位页 |
| 统计图表/排行 | MISSING | 日期范围、日/月图表、零桶、前十榜及快照标签 |
| 页面权限 | PARTIAL（仅基础） | router 第 92～113 行已有 ADMIN/MERCHANT 当前用户守卫；目标页面尚未注册，无页面专项权限证据 |
| 目标前端测试 | MISSING | API 契约、三页面交互、范围/空值/失败/竞态、角色和平台无写操作测试 |

http.js 第 60～82 行、Pinia 服务端用户资料、AdminPagination、FieldErrors 及现有布局可复用。useAdminList.js 第 24～25、50、64 行只处理 keyword/status/page/size，不能直接覆盖完整 QOrder。[application.test.js](../frontend/src/application.test.js)第 59～62 行精确断言现有路由集合，后续增加三路由时需同步测试，不能删除原断言或仅改为宽松存在性检查。

商家履约现有 merchantOrders.test.js 第 123～478 行定义筛选、详情、状态、失败恢复及守卫测试；本轮没有执行。已有 UI-05 的测试和历史浏览器证据不能转用作三个新页面的验收。

## 16. 需求与代码差异、文档差异及待确认

### 16.1 目标功能差异

六接口、三页面全部 MISSING；没有目标实现可认定为“已实现但口径错误”的 MISMATCH。公共类存在与目标交付缺失同时成立。不能将权限通配路径、实体字段、需求追踪行或未来计划当作目标实现。

附件与当前原文的统计及平台订单核心口径一致，下列原文细节须补入后续实施和验收：

| 项目 | 原文要求及边界 |
| --- | --- |
| 参数和错误 | 销售三个参数全部必填；热销仅必填日期；未知普通参数 40001，商家尝试指定 merchantId 为 40302；API-44/45 指定商家不存在为 40404 |
| 空排行结构 | data 是 HotProducts 对象，空数组在 items；不能省略查询范围字段 |
| 商品历史标签 | 已明确范围内最新完成明细及 complete_time/order_id/item id 降序选择，不能将此规则误列待确认 |
| 只读一致性 | STAT-R06 要求各自只读快照、销售同请求 totals/series 一致；不同销售/排行请求可以因新完成订单短暂不同，刷新日期应相同，不要求跨接口同一快照 |
| 时间口径 | 订单列表按 create_time 的 startTime/endTime；统计按 complete_time 的 startDate/endDate，两者不能混用 |
| 显示与查询日期 | 原文第 6.2（5）要求页面显示实际最后包含日；请求仍发排他 endDate；按月端点为月初 |
| 平台对象 | 经营/平台订单含 userId，Summary 不展开 items；详情含 acceptTime 与其他事件，allowedActions 固定为空 |

### 16.2 需要负责人决定或细化的事项

1. **REQ-Q08：排行 merchantName 的历史快照来源。** 原文只明确商品名/规格取哪条最新明细，没有单独规定店名取该明细对应订单快照，还是另选该商家最新完成订单快照。既有基线第 1818 行、追踪矩阵第 825 行及 TODO 第 18 行已记录此项。不得用当前店名替代历史，候选方案不能写成获批规则；完整统计验收前需明确。
2. **响应格式细化。** Sales.series.period 原文只称“日或月”，未单独给格式模板；HotProducts 顶层 merchantId 只写“查询范围”，未像 Sales 明写平台未筛选为 null。后续固定示例时应记录一致的公开契约细化，不能声称原文已明确所有格式。
3. **API-42 的不存在筛选对象行为。** 原文没有明确 merchantId 筛选不存在必须 40404；不能把统计接口的存在性错误外推为订单列表的新业务规则。按公共筛选契约处理，并在后续审阅接口说明时明确，不为此新增接口。

### 16.3 源文件与阶段记录差异

**MISMATCH（文档来源元信息，非本轮业务实现）：** 根规则/旧需求基线仍记录旧文件名“蛋糕店订单管理系统需求说明书_V1.1.docx”、2026-11-24 和 SHA-256 618DAED57C804198D9444F3177E94D00E7836A642CA9CA728979BD9ADD12EBA5；当前该文件名不存在，实际文件见第 2 节，460 个正文/表格块、24 表。当前修订表 V1.1 写 2026-11-26、摘要“分工”，封面完成日期 2026-12-09，另有未填完整的 V2.0 行；现环境表为 JDK 18.0.2.1、Node.js 24.20.0。历史基线是 462 块、25 表及旧环境转录。

本轮直接核对现存原件与历史统计/平台订单契约，相关核心约束一致；不将当前哈希冒充旧哈希，不裁定空白 V2.0 行为新版本批准，不自行认定现存文件整体替代旧执行基线。ENV-01 已确认补充继续遵守，原件和旧基线均不修改。

**PARTIAL（文档状态衔接）：** 正式计划第 26～32、165～179 行把平台订单后端放 Phase 6、四统计接口放 Phase 8、UI-06 放 Phase 11、UI-16/17 放 Phase 12；实际“Phase 8”报告为另获授权的商家履约专项。旧 TODO/订单说明前段保留“商家未实现”或 PARTIAL，后段及最终验收报告已作历史衔接，不能只截取旧段落判断当前状态。本轮不重排阶段、不改旧文档；后续授权应同时写明具体 API/UI。

## 17. 下一阶段开发顺序

以下为负责人审核后的建议顺序，**不是本轮执行计划或下一阶段自动授权**：

1. 审核本报告，确认商家专项最终验收及剩余授权边界；先确认 REQ-Q08，细化 period 与 HotProducts 查询范围字段示例。
2. 补平台订单只读后端 API-42/43：管理员参数适配、平台 Mapper、含 userId 的既有 VO 映射、空 actions、权限/快照/筛选测试；不改商家经营服务。
3. 补共享统计后端：日期与范围校验、销售主表聚合和补零、明细排行与历史快照，再接 API-09/32 与 API-44/45 各自角色/范围；商家和平台共用计算口径。
4. 在对应前端阶段授权下补 UI-06、UI-16、UI-17，复用现有布局/守卫/错误/分页能力；平台订单独立只读，统计页面共用必要图表组件。
5. 分别执行后端和前端回归/构建、真实 MySQL、Chrome/Edge 页面验收与受保护文件检查，形成新阶段报告。性能及系统全量验收仍按正式 Phase 13 单列。

原 Phase 8/8.2/最终验收报告均已存在，后续报告应另用明确获批名称，不能覆盖历史报告。当前停止在审计交付，不进入 Phase 9 或代码实施。

## 18. 预计修改文件清单

**下列全部是候选路径，均未创建或修改，须后续明确授权后按实际最小范围实施。** 后端生产路径以下相对 backend/src/main/java/com/cake/platform/，测试路径相对 backend/src/test/java/com/cake/platform/；不创建重复工程。

| 区域 | 预计新增 | 预计修改/复用 |
| --- | --- | --- |
| 平台订单后端 | controller/order/AdminOrderController.java；service/order/AdminOrderService.java；dto/AdminOrderRequests.java | mapper/OrderMapper.java 增平台 list/count/detail；复用现有 OrderRecord、OrderItemRecord、OrderItemView、PageView、含 userId 的 Summary/Detail |
| 统计后端 | controller/stats/MerchantStatisticsController.java；controller/stats/AdminStatisticsController.java；service/stats/StatisticsService.java；mapper/StatisticsMapper.java；dto/StatisticsRequests.java；vo/SalesView.java；vo/HotProductsView.java | 复用认证、序列化与只读事务模式；聚合投影可按需使用内部 record，避免无必要实体层 |
| 后端测试 | order/AdminOrderRequestsTests.java；order/AdminOrderHttpMySqlTests.java；stats/StatisticsRequestsTests.java；stats/StatisticsHttpMySqlTests.java | 保留已有全部测试；需要时仅扩与新增契约有关的公共测试 |
| 统计请求和页面 | frontend/src/api/stats.js、stats.test.js；frontend/src/views/merchant/DashboardView.vue；frontend/src/views/admin/DashboardView.vue | 不发送商家 merchantId；平台可选商家复用现有 listMerchants |
| 平台订单页面 | frontend/src/views/admin/OrdersView.vue | frontend/src/api/orders.js、orders.test.js 增两个平台 GET，保留已有顾客/商家接口 |
| 前端共享接入 | frontend/src/components/stats/SalesCharts.vue（确需共用时）；必要局部统计样式 | frontend/src/router/index.js；layouts/AdminLayout.vue、MerchantLayout.vue；application.test.js |
| 图表依赖接入 | 无需另建工程 | frontend/package.json、frontend/package-lock.json：预计在后续获授权时接入原文 ECharts 选型，先核对可复用资源；本轮不安装或改依赖 |
| 前端测试 | frontend/src/merchant/merchantStats.test.js；frontend/src/admin/adminStats.test.js；frontend/src/admin/adminOrders.test.js | 继续复用请求层/分页/错误测试模式，保留旧路由和页面断言 |
| 文档 | 后续获授权的新阶段报告及必要统计说明 | 仅获授权后最小同步 README、PROJECT_STATUS、TODO、追踪矩阵及订单说明 |

原文技术选型包含 ECharts，当前缺少相应依赖和图表实现；依赖清单及锁文件列入预计接入范围，确切改动以获批实施时的资源核对为准。无必要更改 JWT、数据库表、DDL、种子、库存、支付、取消或履约源码；发现确有范围外依赖或缺陷须单列影响并依授权处理。

## 19. 对其他成员代码和数据库的影响

| 对象 | 后续最小影响与保护 |
| --- | --- |
| 成员一 | 共享 ADMIN/MERCHANT 布局、路由及认证基础接入；复用已有商家查询。保留商家/顾客管理、登录、角色与用户契约 |
| 成员二 | 仅读取订单中已有商品快照；不改商品、分类、库存、上下架或 UI-04，不用当前商品资料覆盖历史 |
| 成员三 | OrderMapper 为共享触点，只增加平台只读方法；保留顾客 DTO 白名单、VO 字段、下单/幂等/支付/取消/超时、fieldErrors 与 RequestError.data |
| 成员四已交付部分 | 五商家 API、UI-05、默认入口、状态机、allowedActions、方案 A 事务与锁顺序、错误安全提示/恢复保持；不重复开发履约 |
| 数据库 | 本轮零连接、零查询、零写入、零初始化。后续目标读取现有六表，主要为 cake_order/cake_order_item；不新增表、字段、迁移、报表快照或库存流水 |

[既有索引脚本](../database/indexes/02_create_indexes.sql)第 11 行有 merchant_id/status/complete_time/id，第 14 行有 status/complete_time/id，第 12～13 行有平台创建时间/状态分页索引。这里只核对脚本文本，没有连接真实库验证索引，也没有 EXPLAIN/性能证据；不以统计开发为由预先修改 SQL 或假定查询已达性能目标。

## 20. 后续验收标准

本节全部为未来验收目标，本轮没有执行，不标 PASS。

| 编号 | 范围与必须取得的证据 |
| --- | --- |
| AC-01 | 六接口按原方法/路径/参数/响应实现；三页面在精确路由可访问；拒绝未声明普通参数，受保护归属字段和错误码保持原契约 |
| AC-02 | 无 JWT、非法/过期 JWT、数据库当前角色/启停/版本变化分别验证；CUSTOMER 与 MERCHANT 不能访问平台；ADMIN 不能调用商家经营接口 |
| AC-03 | A/B 商家数据隔离；API-09/32 强制当前店，传 merchantId 拒绝；API-44/45 全平台/指定店正确，指定不存在店 40404，停用店历史仍在 |
| AC-04 | 仅 status=3；构造 create/pay/complete 跨日跨月，统计只按 complete_time；起点包含、终点不包含，北京零点/闰日/跨年正确 |
| AC-05 | 日期非法、缺必填、start≥end、超过 366 天；month 非月初或超过 12 个月均 40001；合法极限覆盖，所有统计接口同时受 366 天约束 |
| AC-06 | 一个多明细订单仅计一次，销售额为主表 total_amount；主表金额/计数不受明细 JOIN 膨胀；返回金额固定两位字符串 |
| AC-07 | 空范围 totals 为 0.00/0，缺日/月补零、完整 series 升序；全无数据仍保留桶，HotProducts.items=[] |
| AC-08 | 超过十种商品、同销量、同金额、不同规格；按 quantity DESC/subtotal 汇总额 DESC/product_id ASC 稳定前十，rank 连续 |
| AC-09 | 商品/商家改名及商品下架、商家停用后历史保留；商品名称/规格使用范围内最新完成明细，时间并列按订单/明细 ID 决定；merchantName 按负责人确认的快照规则 |
| AC-10 | 真实 MySQL 并发完成订单时，同一销售请求 totals/series 一致；排行自身为只读一致性快照；不要求两个独立请求跨接口锁成同一快照，不新增报表表 |
| AC-11 | API-42 所有 QOrder+merchantId+userId 联合筛选、精确订单号、create_time 半开范围、分页上下限/超末页、倒序及大 ID；不能误用 complete_time |
| AC-12 | API-42/43 正确 Summary/Detail、经营/平台 userId、历史店名与商品明细、联系信息、acceptTime 及全部事件；actions 始终 []，缺失订单 40402，无 requestHash 或创建专用字段泄漏 |
| AC-13 | 六 GET 不改变任何订单/库存/事件，不触发写操作或超时补写；管理员页面及请求封装无支付、接单、取消、履约动作 |
| AC-14 | UI-06 不可换店；UI-17 可选含停用商家；日/月、可见最后包含日与排他 endDate 转换、按原文 ECharts 选型实现折线/柱状图、前十、长名称、零数据/加载/错误/重试可用 |
| AC-15 | UI-16 完整筛选分页及只读详情；三页对未登录/错误角色拒绝，切换筛选或详情不会展示过期响应；Chrome/Edge 实际点击与桌面/窄屏截图留证 |
| AC-16 | 后端/前端有意义的契约、角色、归属、异常及真实库测试并通过完整相关回归/构建；保留 UI-04/05、平台管理、顾客订单/支付和公共错误行为 |
| AC-17 | TC-18 平台部分、TC-29 相关快照、TC-30～32、TC-33 参数、TC-35/42 隔离及 TC-46 平台只读按范围追踪；TC-36 新页面检查不冒充全 17 页通过 |
| AC-18 | TC-34 至少两商家/1 万订单常规查询≤2秒保留 Phase 13 的原始计时要求；本轮及商家专项历史结果不能代替；测试夹具按授权隔离并精确清理，原件和历史报告有保护证据 |

后续命令应采用现有 Windows/PowerShell、Maven Wrapper、npm.cmd 和 ENV-01 Node.js 24.20.0；测试库准备与每条初始化脚本须先核查当轮授权。本报告不运行这些命令，不把临时库安全性当成违反 SQL 命令禁令的理由。

## 21. 本轮验证、变更和停止边界

| 本轮检查 | 结果及证据边界 |
| --- | --- |
| 分支/HEAD/状态 | 开始符合指定分支，工作区干净；收尾保持同一分支和 HEAD |
| 原始需求读取 | 内存 OOXML 读取正文/表格，460 块、24 表；章节、对象、接口、页面和验收与相关历史转录交叉核对；不是版式验收 |
| 文件与代码盘点 | rg --files、rg -n、Get-Content 检查 Controller/Service/Mapper/Entity/DTO/VO、前端 API/Vue/Router/图表/守卫和测试定义 |
| 目标路径全局搜索 | backend/src/main、backend/src/test、frontend/src 对 stats/sales、stats/hot-products、/api/admin/orders、merchant/dashboard、admin/dashboard 无命中；rg 此时 exit 1 表示无匹配，不是 HTTP 测试结果 |
| 文档结构/链接/保护 | 检查本报告必需项目、现存引用路径及受跟踪文件摘要；收尾结果记录在下方 |
| 测试/构建/浏览器 | 均未执行；本轮仅审计，不生成业务测试结果，不以静态阅读替代运行或视觉验收 |
| 数据库/SQL/依赖/环境 | 均未操作；没有连接数据库、执行初始化、安装依赖或修改系统配置 |

哈希枚举首次遇到 Git 中文路径转义，两个 DOCX 未纳入该次摘要；随后使用进程内 -c core.quotepath=false 纠正并完整覆盖 232 个受跟踪文件，只采用纠正后的摘要。没有持久修改 Git 配置。

本轮文件变更：**新增 1，修改既有文件 0，删除 0**。唯一新增：reports/MEMBER_4_REMAINING_SCOPE_AUDIT.md。原始 DOCX、Java/Vue/测试、SQL、依赖和全部既有报告保持本轮开始内容。未暂存、提交、推送、合并或切换分支。

收尾核对：232 个受跟踪文件整体摘要与第 2 节一致；git diff --name-only 与 git diff --cached --name-only 无输出；git status -sb 仅在分支行外列出本报告为未跟踪新增。本报告本地引用目标存在，必需审计对象齐全。

**本轮审计报告已完成；功能结论仍是六 API、三页面 MISSING。完成后停止，等待项目负责人审核，不直接进入代码实施。**
