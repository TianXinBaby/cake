# 基于 Spring Boot 与 Vue 的蛋糕店订单管理系统

2026-12-11 Phase 13.1 最终闭环（当前）：本轮由负责人授权补齐 TC-37 的 Knife4j/OpenAPI 在线接口文档，并在最终版本上重跑完整回归。**Phase 13 最终结论由 `PARTIAL` 更新为 `PASS`（课程项目验收口径，待负责人审核；生产部署/证书未执行，不得表述为“已部署生产”）**：TC-37 **PASS**（专项 107/107 检查），TC-01～46 合并 **46/46 PASS**，后端 **633 项**、前端 **37 文件 681 项**与生产构建通过，Chrome/Edge 18 页面矩阵 **108/108 格 PASS（1744 条断言 0 FAIL，218 张截图）** 与万单性能 **130/130 轮 ≤2000 ms（最大 162.869 ms）** 均有本轮真实证据。历史 Phase 13 综合收尾的 `PARTIAL`（45 PASS / 1 BLOCKED）结论保持原文，不在下文及[最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)中回写；本轮闭环依据见[Phase 13.1 Knife4j 专项报告](reports/PHASE_13_1_KNIFE4J_REPORT.md)与[Phase 13 最终闭环报告](reports/PHASE_13_FINAL_CLOSURE_REPORT.md)。

2026-12-11 Phase 13 综合收尾（当轮历史结论；其 PARTIAL 已由 Phase 13.1 闭环更新为 PASS，原文与数字保留）：本轮由负责人授权完成顾客端首页、既有页面缺陷排查、Phase 10/11/12 真实环境验收、完整 Phase 13（TC-01～46、45 个 API、18 页面浏览器矩阵、1 万订单性能）、文档与最终交付。**最终结论为 `PARTIAL`**：TC-01～46 中 45 项 PASS、1 项 BLOCKED（仅 TC-37 的 Knife4j/OpenAPI 在线调试子项，后端无 springdoc/knife4j 依赖，需负责人决策是否补装），其余功能、权限、性能与 Chrome/Edge 三尺寸页面验收均有本轮真实证据。详见[Phase 13 最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)、[首页报告](reports/HOME_PAGE_REPORT.md)与[全项目遗留范围审计](reports/FINAL_REMAINING_SCOPE_AUDIT.md)；下面后端专项描述与历史报告保留历史范围，不回写历史结论。

面向校园周边及社区的多商家蛋糕订购平台，设置平台管理员（ADMIN）、商家（MERCHANT）和顾客（CUSTOMER）三类角色。完整需求覆盖选店、商品浏览、下单、模拟支付、商家接单、配送或自提及销售统计。

**当前代码已包含基础工程、六表数据库方案、认证与权限、平台管理、商品分类库存、顾客订单与支付、Phase 8 商家订单管理与履约、Phase 8.2 库存边界修复、Phase 9.1 四个统计和两个平台订单只读查询接口，以及 Phase 10/11/12 交付的完整前端页面（UI-01～UI-17）；本轮新增原需求之外的顾客端首页（`/`，补充页面，不占 UI 编号）。** Phase 10/11/12 历史报告保持当时的 PARTIAL 结论；其真实环境验收缺口已由本轮 Phase 13 综合收尾的真实 HTTP、真实浏览器与 1 万订单性能证据补齐；Phase 13.1 已补齐 Knife4j/OpenAPI 在线接口文档并使 TC-37 转 PASS。

README 更新日期：2026-12-11（Asia/Shanghai）。唯一开发目录为 `D:\study\cake`，当前分支 `main`，本轮基线 HEAD 为 `b2c12304b7a890b06e22268f1cddd738fd73c218`，本轮全程未执行 Git 写操作（add/commit/push/merge/reset/rebase/checkout 均未运行）。Phase 13 最终验收结论为 **PARTIAL（45 PASS / 1 BLOCKED，待负责人决策 Knife4j）**，本轮真实证据见[最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)；其唯一阻塞 TC-37 已由本轮 Phase 13.1 授权补齐并更新为 PASS（课程项目验收口径，待负责人审核；生产部署未执行），见[Phase 13 最终闭环报告](reports/PHASE_13_FINAL_CLOSURE_REPORT.md)。Phase 9.1 六接口历史结论为 PASS（负责人已接受）；[Phase 9.1 报告](reports/PHASE_9_1_REPORT.md)保留当时“PASS 建议，待负责人审核”原文。Phase 8 商家专项 **PASS（负责人已接受）** 及其边界见[最终验收报告](reports/PHASE_8_FINAL_ACCEPTANCE.md)；[Phase 8.2 技术报告](reports/PHASE_8_2_REPORT.md)、[Phase 8.2.1 原始审计](reports/PHASE_8_2_1_DEVIATION_AUDIT.md)、[Phase 8 历史报告](reports/PHASE_8_REPORT.md)与 [Phase 8.1 提案](reports/PHASE_8_1_PROPOSAL.md)保持原状，原阶段计划编号保留。

## 当前功能与阶段状态

| 模块 | 已有实现 | 状态与边界 |
| --- | --- | --- |
| 基础工程 | Spring Boot / Vue 工程、统一响应与异常、ID/金额/时间序列化、Axios 请求层 | Phase 1 交付，历史遗留的参数错误结构已在 Phase 3.1 补齐 |
| 数据库 | 六张核心表、74 个字段及索引、唯一键、外键、CHECK；独立初始化工具 | Phase 2 交付；正式管理员和演示商家种子仍暂缓 |
| 认证与本人资料 | 注册、登录、退出、查询本人、修改昵称、修改密码；JWT、BCrypt、失败锁定及令牌失效 | 后端沿用 Phase 3；Phase 10 补齐 UI-01/07/08，当前验收边界见文首及 Phase 10 报告 |
| 参数错误 | `data.fieldErrors` 字段到字符串数组的错误映射 | Phase 3.1 交付；无法可靠定位时 `data=null` |
| 平台管理 | ADMIN 商家查询、创建、编辑、启停；CUSTOMER 查询和启停；两个管理页面 | Phase 4 报告记录已验证、待审核，范围为 MERCH-01、USER-05、API-35～40、UI-14/15 |
| 商品、分类与库存 | 公开分类/商品分页与详情；商家本店商品、分类、上下架、库存增减；四个页面 | Phase 5 报告记录已验证、待审核，范围为 PROD-01～04、API-02～05/15～22/29～31、UI-02/04/10/11 |
| UI-01 登录与 API-33/34 | 三角色登录、按角色跳转；公开商家列表/详情 | 成员二协助补齐，待成员一评审；解开商家页与店铺电话/地址的演示阻塞 |
| 顾客订单与支付 | 下单（幂等、整单事务、防超卖）、本人订单分页与详情、模拟支付、取消、30 分钟超时扫描；确认订单页与我的订单页 | Phase 6/7 报告记录已验证、待审核，范围为 ORDER-01/02/04/05/06 顾客侧、API-06/23/24/25/26、UI-03/09 |
| 商家订单与履约 | 本店订单分页及详情、接单、拒单和取消、制作、配送和自提；UI-05 `/merchant/orders` | 本次 Phase 8 专项；不改变顾客接口与六表结构，最终验证与未决边界见本轮报告 |
| 演示数据 | 奶油星球、4 个分类、8 个商品、真实蛋糕照片 | `database/seed/` 为可提交种子（无明文密码）；`database/demo/` 为本地临时数据，不提交 |
| 统计与平台订单查询后端 | API-09/32/44/45 商家及平台统计，API-42/43 平台只读订单分页和详情 | Phase 9.1 后端专项历史验证通过；UI-06/16/17 已由 Phase 11/12 交付，本轮真实浏览器验收通过 |
| 公开商家与后续页面 | Phase 10 已新增公开商家 UI-12/13；Phase 11/12 已交付 UI-06/16/17；上述 17 个编号页面 + 本轮新增首页均由 Phase 13 真实浏览器矩阵覆盖 | 本轮 Chrome/Edge × 3 尺寸 54/54 格 PASS；首页为补充页面，不改变原 17 页编号 |
| 顾客端首页（补充页面） | `/` 由 `HomeView.vue` 渲染：顶部导航、主视觉 Banner、平台服务、店铺展示、店铺搜索、页脚；复用 API-33 与公共组件，无新增接口 | 本轮新增，Chrome 三尺寸 138 项检查、16 张截图 PASS；见[首页报告](reports/HOME_PAGE_REPORT.md) |
| Phase 13 综合收尾 | TC-01～46、45 API、18 页面浏览器矩阵、1 万订单性能、后端/前端全量回归、文档与最终交付 | **PARTIAL**：45 PASS / 1 BLOCKED（TC-37 Knife4j 在线调试子项，待负责人决策）；见[最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md) |
| Phase 13.1 最终闭环 | Knife4j/OpenAPI 在线接口文档补齐 TC-37、最终 JAR 重建、TC-01～46/后端/前端/浏览器/性能在最终版本重跑、文档闭环 | **PASS（课程项目验收口径，待负责人审核；生产未部署）**：TC-37 PASS、TC-01～46 合并 46/46、后端 633 项、前端 681 项、万单 130/130；见[专项报告](reports/PHASE_13_1_KNIFE4J_REPORT.md)与[闭环报告](reports/PHASE_13_FINAL_CLOSURE_REPORT.md) |

实施和验收证据见 [Phase 4 报告](reports/PHASE_4_REPORT.md)、[项目状态](PROJECT_STATUS.md)和[待办事项](TODO.md)。阶段报告保留当时结论；后续开发须按用户明确授权执行。

## 需求依据与角色边界

需求按 V1.1 和用户已确认的补充维护。当前工作区的需求文件为[第5组+肖琳+蛋糕店订单管理系统需求说明书.docx](第5组+肖琳+蛋糕店订单管理系统需求说明书.docx)，实际修订日期为 2026-11-26；历史基线和报告使用的来源名称为《蛋糕店订单管理系统需求说明书_V1.1.docx》（2026-11-24）。本 README 按现有文件名提供链接，不改动 DOCX；需求基线和追踪矩阵保留历史来源记录。

V1.1 范围为 20 项功能、45 项 API、17 个页面、46 个验收场景和六张核心表。上述数量表示完整需求范围，当前完成范围见上一节。

| 角色 | 需求规定的权限边界 |
| --- | --- |
| ADMIN | 管理商家和 CUSTOMER 账号；订单和统计只读，不代商家接单或维护商品 |
| MERCHANT | 仅维护本店经营资源、处理本店订单；账号与店铺由平台创建 |
| CUSTOMER | 公开注册固定为 CUSTOMER；仅维护本人资料、访问本人订单 |

后端独立校验 JWT、数据库当前角色、账号启停状态、令牌版本及资源归属；前端守卫用于页面访问控制。顾客订单强制 `user_id`，商家订单和统计强制服务器身份中的 `merchant_id`；商家写事务再次复核账号和绑定，客户端不能传 merchantId 切换店铺。ADMIN、CUSTOMER 均不能调用商家订单接口。平台订单接口仅 ADMIN 可读，`allowedActions=[]`，不提供经营写操作。

核心表固定为 `sys_user`、`cake_merchant`、`cake_category`、`cake_product`、`cake_order`、`cake_order_item`。范围不包含真实支付、退款审批、外部物流、优惠券、配送费、SKU 组合、跨店合单或库存流水表。

## 技术栈与工程环境

下表依据当前工程配置、锁文件和阶段报告。具体依赖见 [backend/pom.xml](backend/pom.xml) 和 [frontend/package.json](frontend/package.json)。

| 项目 | 工程版本或约定 |
| --- | --- |
| JDK | 18.0.2.1；编译目标 release 18；本机既有路径 `D:\study\jdk18`（ENV-02） |
| Spring Boot | 3.5.16 |
| Spring Security / JWT | Boot 管理的 Spring Security、Nimbus JOSE JWT；HS256、2 小时有效期 |
| Knife4j / springdoc | 4.5.0 / 2.9.1（Phase 13.1 新增，见下方「Knife4j 在线接口文档」小节） |
| Maven | 官方 Maven Wrapper 3.3.4 / Maven 3.9.11（ENV-03） |
| MyBatis-Plus / Connector/J | 3.5.18 / 8.4.0 |
| MySQL | 接受 8.0.x；Phase 8 历史验证在隔离 8.0.19 全量 486 项通过，Phase 6/7 的 8.0.46 结果保留，不强制全组统一补丁版本；本轮 Phase 13 在隔离 8.0.19（127.0.0.1:3319）上完成后端 622 项、真实 HTTP 与 1 万订单性能验证，开发库 3306 未连接、未修改 |
| Node.js / npm | ENV-01 基线及历史实测均为 24.20.0 / 11.19.0；本轮 Phase 13 前端 681 项测试、构建及 Chrome/Edge 浏览器矩阵均在 Node 24.20.0 执行 |
| Vue / Vue Router / Pinia | 3.5.46 / 4.6.5 / 3.0.4 |
| Element Plus / Axios | 2.14.8 / 1.21.1 |
| Vite / Vitest | 7.3.8 / 4.1.12 |
| Git | 当前分支 `main`，本轮基线 HEAD `b2c12304b7a890b06e22268f1cddd738fd73c218`；本轮未执行任何 Git 写操作；历史 Git 状态保留在原报告 |

Phase 0 历史转录中的 JDK 17 / Node.js 18 环境行与后续确认的 ENV-01～03 区分保留，当前工程按上表执行。排序规则 `utf8mb4_0900_as_cs` 区分大小写和重音，已由用户确认。

Windows 使用 PowerShell、`npm.cmd` 和工程自带的 `mvnw.cmd`。后端命令通过当前进程的 `JAVA_HOME` 指向指定 JDK，不依赖全局 Maven，不修改系统环境变量或 ExecutionPolicy。

## 项目结构

```text
backend/
  .mvn/wrapper/               Maven Wrapper 配置
  src/main/java/com/cake/platform/
    common/、config/           公共响应、序列化、数据源等配置
    controller/               auth、user、admin、catalog、order、stats 控制器
    dto/、vo/                  请求校验和公开响应对象
    entity/、mapper/           认证、平台管理与商品分类库存的数据访问
    security/                 JWT、当前身份和权限校验
    service/                  auth、admin、catalog、order、stats 业务与事务
    exception/                统一异常及字段错误处理
  src/main/resources/         dev / prod 配置
  src/test/                   单元测试和隔离 MySQL 集成测试
frontend/
  src/api/                    Axios、认证、本人资料、平台管理、商品分类与顾客订单 API
  src/stores/                 Pinia 内存认证状态与购物车状态
  src/router/                 路由、管理员守卫、商家守卫与顾客守卫
  src/layouts/、components/    后台布局、商家布局及管理/商品组件
  src/views/admin/            商家管理、顾客管理页面
  src/views/auth/             UI-01 登录页
  src/views/shop/             顾客端首页（HomeView，本轮新增）、本店商品、商品详情、确认订单与我的订单页面
  src/views/merchant/         商家商品管理、分类管理、订单管理页面
  src/styles/                 基础、商品、登录页与订单页样式
  public/images/              真实蛋糕照片与加载失败占位图
database/                     六表 DDL、索引、约束、种子模板及独立 Java 工具
  seed/                       可提交演示种子（奶油星球、4 分类、8 商品）
  demo/                       本地临时演示数据（含演示密码，不提交）
docs/                         需求、架构、阶段计划、数据库、安全及业务说明
reports/                      各阶段报告
```

应用不自动执行 DDL 或种子；独立数据库工具不打包进入业务 JAR。`backend/target/`、`frontend/dist/` 是生成物目录，`frontend/node_modules/` 是依赖目录。

## 数据库与密钥配置

账号和密码配置位于后端 `spring.datasource` 节点，真实值通过进程环境变量注入：

| 用途 | 配置文件 |
| --- | --- |
| 通用配置、默认 `dev`、JWT 密钥引用 | [application.yml](backend/src/main/resources/application.yml) |
| 本地开发 | [application-dev.yml](backend/src/main/resources/application-dev.yml) |
| 生产 | [application-prod.yml](backend/src/main/resources/application-prod.yml) |
| 真实 MySQL 测试 | [application-mysql-test.yml](backend/src/test/resources/application-mysql-test.yml) |

```yaml
spring:
  datasource:
    username: ${DB_USERNAME:}
    password: ${DB_PASSWORD:}
```

| 环境变量 | 用途与默认值 |
| --- | --- |
| `DB_HOST` / `DB_PORT` | dev 默认 `127.0.0.1:3306`；prod 必须提供主机 |
| `DB_NAME` | dev 默认 `cake_order_system`；prod 必须提供库名 |
| `DB_USERNAME` / `DB_PASSWORD` | 数据库凭据，无内置默认账号或密码 |
| `JWT_SECRET_BASE64` | HS256 密钥的 Base64 编码；解码后至少 32 个随机字节，无默认密钥 |
| `SPRING_PROFILES_ACTIVE` | 默认 `dev`；生产使用 `prod` |
| `SERVER_ADDRESS` / `SERVER_PORT` | 默认 `127.0.0.1` / `8080` |
| `DB_TEST_NAME` | 真实测试显式使用隔离库 `cake_order_system_phase2_test` |
| `CAKE_MYSQL_TEST_ENABLED` | 仅为 `true` 时启用真实 MySQL 测试 |

数据库会话时区固定为 `+08:00`。prod 使用 `VERIFY_IDENTITY`，部署时还需提供可信证书配置；生产 TLS 和密钥托管尚未验收。开发 SQL 日志仅记录准备事件，不输出 SQL、参数、结果或凭据。

数据库首次初始化和连接检查见[初始化指南](docs/database/INITIALIZATION_GUIDE.md)。历史报告记录开发库及专用测试库已建，已有表时不要重复执行 `init`；工具会拒绝已有对象，DDL 失败也不表示已经回滚。`database/tools/DatabaseTool.java` 直接读取环境变量，不读取 Spring YAML。

正式账号种子仍暂缓，当前没有可供 README 公布的默认管理员、演示账号或密码。真实凭据与 JWT 密钥不写入 YAML、SQL、README 或命令字面量。

## 启动项目步骤（Windows / PowerShell）

按“检查环境 → 确认数据库与依赖 → 启动后端 → 启动前端 → 浏览器检查”的顺序操作。后端和前端分别占用一个 PowerShell 窗口，运行期间保持窗口打开。以下命令用于本机开发，不表示本次文档更新已经执行了启动或安装。

### 1. 检查运行环境



分别为 JDK `18.0.2.1`、Node.js `v24.20.0`、npm `11.19.0`。后端使用项目内的 Maven Wrapper，无需另装全局 Maven。若版本不符，先确认环境，不自动切换或修改系统配置；Phase 8 / 8.2 历史实测为 Node 24.20.0 / npm 11.19.0，当时前端全量测试与构建在该版本执行，本轮未重跑。

### 2. 确认 MySQL 和前端依赖

本机已有 MySQL 服务名为 `MySQL80`，可查看状态：

```powershell
Get-Service -Name 'MySQL80'
```

状态应为 `Running`；未运行时，在 Windows“服务”中启动该服务。其他机器以实际服务名为准。使用数据库客户端确认 `127.0.0.1:3306` 可连接，开发库 `cake_order_system` 已有六张核心表，并准备可访问该库的数据库用户名和密码。MySQL 8.0.x 均可，测试与建库工具不再强制 8.0.19。

历史报告记录开发库已经建立，日常启动无需执行 SQL、`init` 或种子。新环境尚无数据库时，先按[初始化指南](docs/database/INITIALIZATION_GUIDE.md)确认并完成获授权的首次初始化，再继续启动。若需要「奶油星球」演示账号、分类和 8 个商品，按[可提交演示种子](database/seed/README.md)执行 `05_demo_seed.sql`；账号为 `13900000001`，密码由项目负责人在小组内单独提供，不写入仓库。`database/demo/` 是旧的本地临时脚本，含明文密码，已被忽略，不要提交。

已有 `frontend/node_modules/` 时直接进入下一步。首次准备且缺少依赖、已获准恢复依赖时，执行：

```powershell
Set-Location -LiteralPath 'D:\study\cake\frontend'
npm.cmd ci
```

`npm.cmd ci` 按已有锁文件恢复依赖，日常启动不必重复运行。首次运行 Maven Wrapper 时也可能联网下载固定版本的 Maven 及项目依赖。

### 3. 在窗口一启动后端

下面的命令使用本机开发配置，交互输入数据库凭据，并在内存中生成 32 字节随机开发用 JWT 密钥，无需手工编写密钥或将密码填入 YAML：

```powershell
Set-Location -LiteralPath 'D:\study\cake\backend'
$env:JAVA_HOME = 'D:\study\jdk18'
$env:SPRING_PROFILES_ACTIVE = 'dev'
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '3306'
$env:DB_NAME = 'cake_order_system'
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SERVER_PORT = '8080'
try {
    $env:DB_USERNAME = Read-Host '本地数据库用户名'
    $taskPassword = Read-Host '本地数据库密码' -AsSecureString
    $env:DB_PASSWORD = [Net.NetworkCredential]::new('', $taskPassword).Password
    $taskJwtBytes = [byte[]]::new(32)
    $taskJwtRng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $taskJwtRng.GetBytes($taskJwtBytes) }
    finally { $taskJwtRng.Dispose() }
    $env:JWT_SECRET_BASE64 = [Convert]::ToBase64String($taskJwtBytes)
    .\mvnw.cmd spring-boot:run
}
finally {
    Remove-Item Env:DB_PASSWORD,Env:JWT_SECRET_BASE64 -ErrorAction SilentlyContinue
    if ($null -ne $taskJwtBytes) {
        [Array]::Clear($taskJwtBytes, 0, $taskJwtBytes.Length)
    }
    Remove-Variable taskPassword,taskJwtBytes,taskJwtRng -ErrorAction SilentlyContinue
}
```

密码输入时不显示字符，输入完成后按 Enter。等待日志出现 `Started CakeOrderPlatformApplication`，随后数据库启动检查未报错，且进程持续运行。若出现 `APPLICATION FAILED TO START`、数据库连接失败或密钥错误，应先处理错误再继续。

本示例的随机密钥只用于本地开发，每次重启后端会生成新密钥，旧 JWT 随之失效。需要跨重启保留有效令牌的环境应由外部安全配置注入同一密钥；生产配置仍按前文管理。

### 4. 在窗口二启动前端

保持后端运行，另开一个 PowerShell 窗口执行：

```powershell
Set-Location -LiteralPath 'D:\study\cake\frontend'
npm.cmd run dev
```

终端显示 Vite 已就绪以及 `http://127.0.0.1:5173/` 后，保持该窗口运行。Vite 将 `/api` 原路径代理到后端 `http://127.0.0.1:8080`。

### 5. 检查服务响应并打开页面

可在另一个 PowerShell 窗口执行以下只读请求：

```powershell
curl.exe --include --max-time 5 http://127.0.0.1:8080/api/users/me
curl.exe --include --max-time 5 http://127.0.0.1:5173/api/users/me
```

没有携带登录令牌时，两次请求预期均为 HTTP `401`、业务码 `40102`，提示“登录已失效，请重新登录”。第一次检查后端鉴权响应，第二次检查前端开发代理；这些响应不能单独证明数据库健康或业务流程已验收。

随后在浏览器打开：

| 服务或页面 | 默认地址 | 使用条件 |
| --- | --- | --- |
| 后端 | `http://127.0.0.1:8080` | 数据库连接和 JWT 配置齐全 |
| 登录页 UI-01 | `http://127.0.0.1:5173/login` | 三角色共用；登录后按账号角色跳转 |
| 注册页 UI-08 | `http://127.0.0.1:5173/register` | 公开注册固定 CUSTOMER，商家账号由平台创建 |
| 个人中心 UI-07 | `http://127.0.0.1:5173/profile` | 三角色本人资料、改昵称及密码，改密后重新登录 |
| 商家列表 UI-12 | `http://127.0.0.1:5173/merchants` | 匿名浏览、搜索分页与选店 |
| 店铺详情 UI-13 | `http://127.0.0.1:5173/merchants/1` | `1` 替换为实际商家 ID |
| 订单确认 UI-09 | `http://127.0.0.1:5173/checkout` | CUSTOMER；先选择同店商品 |
| 我的订单 UI-03 | `http://127.0.0.1:5173/orders/mine` | CUSTOMER；本人订单、模拟支付、取消及时间线 |
| 顾客端首页（本轮新增） | `http://127.0.0.1:5173/` | 匿名与 ADMIN/MERCHANT/CUSTOMER 均可访问：顶部导航、主视觉 Banner、平台服务、真实店铺展示与搜索、页脚；权限异常提示以 `?notice=` 显示在首页顶部 |
| 商家管理 UI-14 | `http://127.0.0.1:5173/admin/merchants` | 通过 `/login` 使用 ADMIN 登录 |
| 顾客管理 UI-15 | `http://127.0.0.1:5173/admin/users` | 通过 `/login` 使用 ADMIN 登录 |
| 本店商品页 UI-02 | `http://127.0.0.1:5173/shop/1` | 匿名可访问，`1` 换成实际商家 ID（奶油星球演示数据为 1） |
| 商品详情页 UI-10 | `http://127.0.0.1:5173/shop/products/1` | 匿名可访问，`1` 换成实际商品 ID |
| 商家商品管理 UI-04 | `http://127.0.0.1:5173/merchant/products` | 通过 `/login` 使用 MERCHANT 登录 |
| 商家订单管理 UI-05 | `http://127.0.0.1:5173/merchant/orders` | MERCHANT 默认登录入口，本店查询、接拒单及履约 |
| 商家分类管理 UI-11 | `http://127.0.0.1:5173/merchant/categories` | 通过 `/login` 使用 MERCHANT 登录 |

**UI-01 复用成员二已有成果并在 Phase 10 补齐。** 未登录访问保护路由会跳转 `/login` 并保留目标地址；无有效 redirect 时按服务器角色跳转：ADMIN→商家管理、MERCHANT→订单管理、CUSTOMER→商家列表。页面不提供角色选择。注册仅提交手机号、昵称、密码；个人中心的账号、手机号和商家绑定只读。模拟支付明确不发生真实扣款；订单金额、库存与可用动作以后端响应为准。Pinia 令牌仅保存在内存，刷新后需重新登录；正式账号种子仍暂缓，真实密码不在本文公布。

### 6. 停止项目

在自己启动的前端、后端 PowerShell 窗口分别按 `Ctrl+C`。等待命令退出；后端示例的 `finally` 会清理当前进程中的数据库密码和 JWT 密钥。项目停止无需停止 MySQL 服务。

### 常见启动问题

| 现象 | 检查方法或处理方向 |
| --- | --- |
| Java 启动器异常或找不到 Java | 按上文使用 `D:\study\jdk18`，确认该目录下的 `bin/java.exe` 存在 |
| 数据库凭据未配置或连接失败 | 检查 MySQL 服务、主机端口、开发库、用户名及密码；在窗口一重新执行完整启动块 |
| JWT 密钥格式或长度错误 | 使用上文内存随机生成步骤；外部密钥须为 Base64 编码且解码后至少 32 字节 |
| 8080 或 5173 端口占用 | 确认占用者；只关闭自己启动的旧实例。若调整后端端口，须同步 Vite 代理目标 |
| 找不到 Vite 或前端依赖 | 确认位于 `frontend` 目录，并按步骤 2 判断是否需恢复依赖 |
| 首页显示权限异常提示或管理页跳转登录 | 越权/会话失效会重定向回首页顶部显示 `?notice=` 提示；先访问 `/login` 完成登录；刷新后令牌仅内存保存，需要重新登录 |
| `npm test` 报 “vitest 不是内部或外部命令”、`npm run build` 报 “vite 不是内部或外部命令” | `frontend/node_modules` 不完整（例如缺少 `.bin` 可执行入口）：在 `frontend` 目录执行 `npm.cmd ci` 按锁文件恢复依赖，不要升级依赖 |

## 已实现接口

以下 45 项为当前已有控制器和服务的业务接口，路由存在不代表完整功能、页面或全系统验收通过。请求字段、错误码和事务边界见[认证设计](docs/security/AUTHENTICATION_DESIGN.md)、[平台管理说明](docs/admin/PLATFORM_MANAGEMENT.md)、[商品分类库存说明](docs/catalog/CATALOG_MANAGEMENT.md)、[顾客订单与支付说明](docs/order/ORDER_MANAGEMENT.md)；本轮六接口验证与实现选择见[Phase 9.1 报告](reports/PHASE_9_1_REPORT.md)，历史阶段证据保持原范围。

| 编号 | 方法与路径 | 功能与访问范围 |
| --- | --- | --- |
| API-01 | `POST /api/auth/login` | 三角色统一登录 |
| API-02 | `GET /api/products` | 匿名分页浏览所选店铺的上架商品 |
| API-03 | `POST /api/merchant/products` | MERCHANT 新增本店商品，默认下架 |
| API-04 | `PUT /api/merchant/products/{id}` | MERCHANT 编辑本店商品基本信息，不改库存/状态/归属 |
| API-05 | `DELETE /api/merchant/products/{id}` | MERCHANT 删除无历史订单引用的商品 |
| API-06 | `POST /api/orders` | CUSTOMER 本人下单；首次 201、同请求号同内容重放 200 |
| API-07 | `GET /api/merchant/orders` | MERCHANT 本店订单分页，QOrder + 可选 userId，全部条件 AND |
| API-27 | `GET /api/merchant/orders/{id}` | MERCHANT 本店详情、顾客 ID、快照和生命周期 |
| API-41 | `POST /api/merchant/orders/{id}/accept` | MERCHANT 接单，expectedStatus=7，7→1 |
| API-28 | `POST /api/merchant/orders/{id}/cancel` | MERCHANT 取消 0/7/1，必填原因，同事务全量回补 |
| API-08 | `PATCH /api/merchant/orders/{id}/status` | MERCHANT 依原状态和履约类型推进制作、配送、自提及完成 |
| API-09 | `GET /api/merchant/stats/sales` | MERCHANT 本店已完成订单销售额和订单量，日/月补零 |
| API-32 | `GET /api/merchant/stats/hot-products` | MERCHANT 本店完成明细热销前十，当前商家名与最新商品快照 |
| API-23 | `GET /api/orders` | CUSTOMER 分页查询本人订单，按状态/方式/订单号/时间筛选 |
| API-24 | `GET /api/orders/{id}` | CUSTOMER 查看本人订单详情（全部下单快照） |
| API-25 | `POST /api/orders/{id}/payment` | CUSTOMER 模拟支付本人待付款订单，成功后进入待接单 |
| API-26 | `POST /api/orders/{id}/cancel` | CUSTOMER 取消本人待付款订单，取消与全量回补同一事务 |
| API-10 | `POST /api/auth/register` | 公开注册，固定 CUSTOMER |
| API-11 | `POST /api/auth/logout` | 已登录账号退出，使该账号旧 JWT 失效 |
| API-12 | `GET /api/users/me` | 查询本人公开资料 |
| API-13 | `PATCH /api/users/me` | 修改本人昵称 |
| API-14 | `PATCH /api/users/me/password` | 验证旧密码、修改密码，使旧 JWT 失效 |
| API-15 | `GET /api/products/{id}` | 匿名查看上架商品详情 |
| API-16 | `GET /api/categories` | 匿名查询所选店铺的启用分类 |
| API-33 | `GET /api/merchants` | 匿名分页查询启用店铺（成员二协助补齐） |
| API-34 | `GET /api/merchants/{id}` | 匿名查看启用店铺详情（成员二协助补齐） |
| API-17 | `GET /api/merchant/products` | MERCHANT 分页查询本店商品，含下架商品 |
| API-18 | `GET /api/merchant/products/{id}` | MERCHANT 查看本店商品详情 |
| API-19 | `GET /api/merchant/categories` | MERCHANT 查询本店全部分类 |
| API-20 | `POST /api/merchant/categories` | MERCHANT 新增本店分类 |
| API-21 | `PUT /api/merchant/categories/{id}` | MERCHANT 编辑本店分类名称与排序 |
| API-22 | `DELETE /api/merchant/categories/{id}` | MERCHANT 删除本店空分类 |
| API-29 | `PATCH /api/merchant/products/{id}/stock` | MERCHANT 按增减量条件调整本店库存 |
| API-30 | `PATCH /api/merchant/products/{id}/status` | MERCHANT 上架/下架本店商品 |
| API-31 | `PATCH /api/merchant/categories/{id}/status` | MERCHANT 启用/禁用本店分类 |
| API-35 | `GET /api/admin/merchants` | ADMIN 分页查询商家 |
| API-36 | `POST /api/admin/merchants` | ADMIN 在同一事务创建 MERCHANT 账号和店铺 |
| API-37 | `PUT /api/admin/merchants/{id}` | ADMIN 编辑店铺资料，绑定账号不变 |
| API-38 | `PATCH /api/admin/merchants/{id}/status` | ADMIN 启停店铺，不修改商家账号状态 |
| API-39 | `GET /api/admin/users` | ADMIN 分页查询 CUSTOMER |
| API-40 | `PATCH /api/admin/users/{id}/status` | ADMIN 启停 CUSTOMER，状态变化时递增令牌版本 |
| API-42 | `GET /api/admin/orders` | ADMIN 全平台或按商家/顾客筛选订单分页，只读且 actions 为空 |
| API-43 | `GET /api/admin/orders/{id}` | ADMIN 只读订单详情，保留商家与商品历史快照及生命周期 |
| API-44 | `GET /api/admin/stats/sales` | ADMIN 全平台或指定商家已完成订单销售统计，含停用店历史 |
| API-45 | `GET /api/admin/stats/hot-products` | ADMIN 全平台或指定商家完成明细热销前十，含停用店历史 |

商品接口强制登录商家的本店归属，公开接口只返回启用店铺、启用分类和上架商品；库存调整使用 `delta + expectedStock` 条件更新，不接收直接覆盖。金额为两位小数字符串，商品与分类 ID 为十进制字符串。

顾客下单接口只接受 `requestId`、`merchantId`、`items`、`orderType`、`receiver`、`phone`、`address`、`remark` 等白名单字段，价格、金额、状态与事件时间一律由后端计算；同 `user_id + request_id` 且内容一致时重放原订单（HTTP 200，`replayed=true`），内容不一致返回 40907。下单按「商家 → 分类 → 商品」顺序加锁并以 `stock=stock-数量` 条件更新防超卖；付款截止为数据库写入的 `create_time + 30 分钟`，超时由后台每 60 秒扫描取消并回补库存。`allowedActions` 由后端按角色、状态与截止时间计算，前端只负责渲染。

公共响应保持 `code/msg/data`。ID 使用十进制字符串，避免前端整数精度丢失；时间采用 `+08:00` ISO 8601 毫秒字符串。密码使用 BCrypt；登录连续失败第 5 次锁定 10 分钟。退出、改密和顾客账号状态变化使用令牌版本使旧 JWT 失效。

可定位的 HTTP 400 / 业务码 40001 参数错误示例：

```json
{
  "code": 40001,
  "msg": "参数错误",
  "data": {
    "fieldErrors": {
      "phone": ["手机号格式不正确"]
    }
  }
}
```

`fieldErrors` 的键为实际公开的 lowerCamelCase API 字段，值为字符串数组，支持多字段和同字段多条消息。无法可靠定位、畸形 JSON 或整个请求体缺失时 `data=null`，不增加 `_global`；受保护字段继续按 40302 拒绝。Axios 通过 `RequestError.data` 保留后端错误数据，页面展示字段消息。

## Knife4j 在线接口文档（Phase 13.1 新增，2026-12-11）

45 个业务接口已通过 springdoc + Knife4j 生成在线文档与调试页面，对应原始需求 2.3、5 章、8.1(4) 与 9 章的 Knife4j/接口说明要求；TC-37 已按本机真实 JAR 与真实浏览器验收为 **PASS**。

### 访问地址与启动

启动后端（dev profile，默认 `127.0.0.1:8080`）后打开：

| 入口 | 地址 | 说明 |
| --- | --- | --- |
| Knife4j UI | `http://127.0.0.1:8080/doc.html` | 在线接口文档与调试页面 |
| OpenAPI JSON | `http://127.0.0.1:8080/v3/api-docs` | 45 个 operation 的原始文档（可保存/校验） |
| Swagger 配置 | `http://127.0.0.1:8080/v3/api-docs/swagger-config` | UI 的文档分组配置 |

文档由实际 Controller 与 springdoc/Knife4j 注解生成，不是静态伪造：标题「蛋糕店订单管理系统 API」、版本 `V1.1`、10 个中文模块 tag、45 个 operation（operationId 固定为 `API-01`…`API-45`）、7 个公开接口无 security 要求、其余 38 个为 `bearerAuth`（HTTP Bearer JWT），并包含 27 条实际业务错误码与请求/响应 schema 及示例。45 项接口与实现一致性矩阵见 `reports/phase13_1-evidence/knife4j/api-matrix.md`。

### JWT 调试步骤

1. 在 Knife4j 中展开「用户认证与个人资料 → API-01 登录」，填写测试账号请求体并发送，取得响应 `data.token`；
2. 复制 token，在 Knife4j「全局参数设置」新增 Header 参数：名称 `Authorization`，值 `Bearer <token>`（本环境推荐该方式；Knife4j 4.5 对 `bearerAuth` 的 Authorize 会以方案名为请求头，故以全局参数注入标准 `Authorization` 为准）；
3. 继续调试受保护接口；公开接口（API-01、02、10、15、16、33、34）无需 token。

三角色使用范围与真实接口一致：ADMIN 平台管理与订单/统计只读；MERCHANT 仅本店经营资源、订单与统计；CUSTOMER 仅本人资料与订单。匿名与越权请求在文档调试中仍返回真实 401/403；这些边界不因在线调试入口而放宽。

### 开发 / 生产环境配置差异

- dev（及 mysql-test）：开启文档——`springdoc.api-docs.enabled=true`、`knife4j.enable=true`、中文界面；安全链仅对文档 GET 路径放行。
- prod：默认关闭——`springdoc.api-docs.enabled=false`、`springdoc.swagger-ui.enabled=false`、`knife4j.enable=false`、`knife4j.production=true`；安全链对文档路径 `denyAll`（实测匿名 401、已认证 ADMIN 403），业务 API 不受影响（200）。生产部署未执行，prod 关闭能力仅做本地实测。

### 依赖版本与兼容说明

- `com.github.xiaoymin:knife4j-openapi3-jakarta-spring-boot-starter:4.5.0`，排除其传递的 springdoc 2.3.0；
- `org.springdoc:springdoc-openapi-starter-webmvc-ui:2.9.1` 为本工程唯一 springdoc 版本；未升级 Spring Boot 3.5.16 / JDK 18，无 springfox、无 javax；
- knife4j 4.5.0 与 springdoc 2.9.1 存在 `getGroupConfigs()` List/Set 二进制不兼容，已用 `com.cake.platform.docs.Knife4jCompatibilityConfiguration` 空实现分组 hook 做最小兼容补偿（不影响 UI 与在线调试；属文档专项补偿代码，后续升级匹配版本可移除），已记录为已知补偿项。

完整验收与证据见[Phase 13.1 Knife4j 专项报告](reports/PHASE_13_1_KNIFE4J_REPORT.md)和 `reports/phase13_1-evidence/knife4j/`。

## 测试与构建

普通后端回归不启用真实数据库套件；在未设置 `CAKE_MYSQL_TEST_ENABLED=true` 的 PowerShell 中执行：

```powershell
Set-Location -LiteralPath 'D:\study\cake\backend'
$env:JAVA_HOME = 'D:\study\jdk18'
.\mvnw.cmd -B test
.\mvnw.cmd -B package
```

真实 MySQL 测试另按[认证测试说明](docs/security/AUTH_API_TESTS.md)注入本机凭据和测试专用随机 JWT 密钥，并设置 `CAKE_MYSQL_TEST_ENABLED=true`、`DB_TEST_NAME=cake_order_system_phase2_test`。测试会写入并清理隔离夹具，不在开发库或正式库执行；跳过的套件不能记为真实数据库、事务或并发验证通过。

前端在已有依赖的目录执行：

```powershell
Set-Location -LiteralPath 'D:\study\cake\frontend'
npm.cmd test
npm.cmd run build
```

### Phase 13 综合收尾本轮测试结果（2026-12-11，真实执行）

本轮所有测试均使用隔离环境：临时 MySQL 8.0.19 实例 `127.0.0.1:3319`（三个临时库，见下），真实后端 JAR `127.0.0.1:8080`，Vite `127.0.0.1:5173`；**未连接、未修改开发库 `127.0.0.1:3306/cake_order_system`**。历史测试数字仅作旁证，不当作本轮结果。

| 检查 | 本轮命令 / 环境 | 本轮真实结果 | 证据 |
| --- | --- | --- | --- |
| 后端全量测试（含真实 MySQL 套件） | `backend`: `$env:CAKE_MYSQL_TEST_ENABLED='true'`、`DB_TEST_NAME=cake_order_system_phase13_mysql_test` 后执行 `.\mvnw.cmd -B test`（JDK 18.0.2.1） | **622 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS** | `reports/final-acceptance-evidence/backend-mysql/mvn-test-mysql.log` |
| 前端全量测试 | `frontend`: 先 `npm.cmd ci` 恢复入场缺失的 `node_modules`，再 `npm.cmd test`（Node 24.20.0） | **37 个测试文件、681 项全部通过** | `reports/final-acceptance-evidence/home/logs/full-test.log` |
| 前端生产构建 | `frontend`: `npm.cmd run build`（Vite 7.3.8） | **成功，built in 7.65s**；保留既有 >500 kB chunk 提示（`ChartContainer` 569.95 kB、`index` 1,299.19 kB） | `reports/final-acceptance-evidence/home/logs/build.log` |
| TC-01～46 真实 HTTP 验收 | `node frontend/src/shop/phase13-acceptance.mjs`（真实 JAR 8080 + 隔离库 3319，无 Mock） | **593 次 HTTP、365 次 SQL；43 PASS / 0 FAIL / 3 BLOCKED**；TC-34 由性能专项、TC-36 由浏览器专项补齐合并；45/45 API 覆盖 | `reports/final-acceptance-evidence/acceptance/` |
| 1 万订单性能 | 隔离 `cake_order_system_phase13_perf` 库 + 独立 8082 后端，26 场景 × 5 计时轮 | **130/130 轮 ≤2000 ms，最大 147.507 ms**；六表已清理、8082 已停止 | `reports/final-acceptance-evidence/performance/` |
| 浏览器页面验收 | 真实 Chrome 158 / Edge 158 × 1366×768 / 1920×1080 / 390×844 × 18 页面（17 个原始页 + 新增首页） | **108/108 格 PASS（Chrome 877 项、Edge 873 项检查），224 张截图**；未捕获异常 0、console.error 0 | `reports/final-acceptance-evidence/browser/` |
| 首页专项 | 真实 Chrome 158 headless，三尺寸 + 三种登录角色 | **138 项检查 PASS、16 张截图**；`GET /api/merchants → 200`，无横向溢出 | `reports/final-acceptance-evidence/home/` |

三库隔离说明：`cake_order_system_phase13_test`（真实 HTTP/浏览器/手工冒烟）、`cake_order_system_phase13_mysql_test`（后端 JUnit 真实 MySQL 套件）、`cake_order_system_phase13_perf`（1 万订单性能）；三库均由 `database/schema/01_create_tables.sql`、`database/indexes/02_create_indexes.sql`、`database/constraints/03_data_constraints.sql` 初始化（初始化脚本仅在内存替换 collation 占位符，**原 SQL 文件未修改**）。夹具按本轮记录 ID 精确清理；Lead 最终收尾后功能库六表恢复种子基线 **2/1/4/8/0/0**，JUnit/性能库六表均为 0 行；开发库 3306 未连接未修改；8080/5173/3319/8082 均已停止。完整操作记录见 `reports/final-acceptance-evidence/environment/final-cleanup.md` 与[最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)第 7 节。

### Phase 13.1 最终版本本轮测试结果（2026-12-11，真实执行）

本轮在补齐 Knife4j/OpenAPI 后重新构建最终 JAR，并在最终版本上完整重跑以下验证；以下均为本轮真实结果，历史数字仅保留说明、不当作本轮重跑。最终 JAR：`backend/target/cake-order-platform-0.0.1-SNAPSHOT.jar`，41,085,067 B，2026-12-11 22:38:43 构建，SHA-256 `99B0211C25AEA54929AF8F689E6A8AECE04BCED13F83FB4B780FC2E91CEA349A`。

本轮环境仍为隔离实例：临时 MySQL 8.0.19 `127.0.0.1:3319`（三个临时库）、真实最终 JAR `127.0.0.1:8080`、Vite `127.0.0.1:5173`；**开发库 `127.0.0.1:3306/cake_order_system` 未连接、未修改**。

| 检查 | 本轮结果 | 证据 |
| --- | --- | --- |
| 后端全量测试（含真实 MySQL 套件） | **633 项，Failures 0 / Errors 0 / Skipped 0，BUILD SUCCESS**（历史 622 项全部保留执行 + 新增 11 项：OpenApiDocumentationTests 9、DocProductionClosureTests 2） | `reports/phase13_1-evidence/backend-mysql/mvn-test-mysql-final.log` |
| 前端全量测试 / 生产构建 | **37 文件 681 项全部通过**；`npm run build` 成功（Vite 7.3.8，built in 8.34s，保留既有 >500 kB chunk 提示） | `reports/phase13_1-evidence/frontend/` |
| TC-01～46 真实 HTTP（最终 JAR + 隔离 MySQL 3319，无 Mock） | acceptance 原始 **43 PASS / 0 FAIL / 3 BLOCKED**（TC-34/36/37 按设计转专项）；三项专项真实证据合并后 **46/46 PASS**；步骤 125 PASS / 0 FAIL、45/45 API、593 次 HTTP、443 次 SQL、`defects=[]` | `reports/phase13_1-evidence/acceptance/` |
| TC-37 Knife4j/OpenAPI 专项 | **PASS**：11 项要求逐条真实执行，专项检查 **107/107 PASS**；真实 Chrome/Edge 页面在线调试（登录 200、JWT Bearer 注入、三角色 200、匿名 401、越权 403），各 12 张截图；prod 关闭实测 | `reports/PHASE_13_1_KNIFE4J_REPORT.md`、`reports/phase13_1-evidence/knife4j/` |
| 万单性能（最终 JAR，隔离 perf 库 + 独立 8082） | **130/130 轮 ≤2000 ms 且断言通过**，最大 **162.869 ms**；P50 29.658 / P95 120.314 / P99 153.191 ms；数据集 10,000 订单 / 25,000 明细，测后 perf 库 0 行、8082 已停止 | `reports/phase13_1-evidence/performance/` |
| Chrome/Edge 18 页面矩阵（最终 JAR） | **108/108 格 PASS**：2 浏览器 × 3 尺寸 × 18 页面（Chrome/Edge 各 54/54 格、各 872 条断言），合计 **1744 条断言 0 FAIL / 0 SKIP、218 张截图**；未捕获异常 0、console.error 0；执行 291.2s；首页两浏览器×3 视口 PASS；UI-03 自动刷新 Chrome 1227 ms / Edge 1229 ms；清理后功能库六表 2/1/4/8/0/0 | `reports/phase13_1-evidence/browser/` |
| 数据与文件保护 | 开发库 3306 未连接未修改；隔离功能库收尾 **2/1/4/8/0/0**、JUnit/perf 库 0 行；原始 DOCX 与 `database/` SQL SHA-256 未变；`backend/pom.xml` 为本轮授权修改 | `reports/phase13_1-evidence/environment/final-verification.md` |

本轮结论：**TC-37 PASS，Phase 13 由 PARTIAL 更新为 PASS（课程项目验收口径，待负责人审核；生产部署/证书未执行）**。与历史基线的差异（HTTP 逐 API 调用数/状态码 0 差异、SQL 365→443 全部来自 TC-21 超时扫描轮询相位等）见[Phase 13 最终闭环报告](reports/PHASE_13_FINAL_CLOSURE_REPORT.md)。

以下保留 2026-12-08 Phase 8 商家专项的历史验证，完整证据见 [Phase 8 报告](reports/PHASE_8_REPORT.md)。当时结论为 **PARTIAL，待审核**：功能、测试、构建及浏览器通过，库存 INT 上界处理仍未决。方案 A 的历史技术验证及 Phase 8.2.3 当前决定见末尾记录，历史结果不回写，本轮未重跑。

| 检查 | 本次结果 |
| --- | --- |
| 后端 test / package | 两命令各执行 486 项，失败/错误/跳过 0，构建成功；新增 18 项请求及真实库/并发/回滚测试 |
| 前端 test / build | Node 24.20.0，14 文件 190 项通过，build 成功；新增 33 项，既有大 chunk 提示保留 |
| Chrome / Edge | 各 25 项真实业务检查通过，配送/自提、拒单/取消、自提核验、409及网络恢复；桌面/窄屏截图已检查 |
| 数据及源码保护 | 仅临时新_test库，夹具精确清理后六表0行；自持服务已停止，原DOCX及DDL哈希不变 |

以下为 2026-12-06 的 [Phase 6 报告](reports/PHASE_6_REPORT.md)与[Phase 7 报告](reports/PHASE_7_REPORT.md)历史记录；Phase 4/5 的历史结果保留在对应报告：

| 检查 | Phase 6/7 报告中的结果 |
| --- | --- |
| 后端新增契约测试 | 9 项订单请求契约（含幂等哈希、字段白名单、查询参数） |
| 后端新增真实 MySQL 测试 | 7 项（隔离临时 MySQL 8.0.46）：下单/重放、四类拒绝、本人分页、支付、取消、超时、停店 |
| 后端全量套件 | 468 项在 MySQL 8.0.46 通过，失败/错误/跳过 0 |
| 后端打包 | 在完整测试后以 `-DskipTests package` 打包成功（约 33 MB） |
| 前端测试 | 12 个文件、157 项通过（原 151 + 新增 6：UI-09 三项、UI-03 三项） |
| 前端构建 | 成功；保留主 chunk 超过 500 kB 的体积提示 |
| 未覆盖 | TC-15 并发抢库存、TC-25～28 商家履约未执行；UI-03/UI-09 尚未重拍浏览器截图 |

这些结果仅覆盖各历史交付阶段当时范围；本轮 Phase 13 已用真实 HTTP、Chrome/Edge 页面矩阵与 1 万订单性能覆盖 TC-01～46、45 API、18 页面（17 原始页 + 新增首页），生产部署仍属未执行项，详见[最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md)。后端测试 XML 位于 `backend/target/surefire-reports/`；Phase 5 证据位于 `backend/target/phase5-evidence/` 和 `backend/target/phase5-browser/`。

## 文档导航与后续事项

| 文档 | 用途 |
| --- | --- |
| [AGENTS.md](AGENTS.md) | 项目规则及修改边界，执行时结合当前明确授权 |
| [PROJECT_STATUS.md](PROJECT_STATUS.md)、[TODO.md](TODO.md) | 阶段状态、待审核内容和需求待确认项；历史 Git 状态以当前实查为准 |
| [需求基线](docs/requirements/REQUIREMENTS_BASELINE.md)、[追踪矩阵](docs/requirements/TRACEABILITY_MATRIX.md) | 原文完整转录及功能/API/UI/验收追踪 |
| [架构计划](docs/architecture/ARCHITECTURE_PLAN.md)、[阶段计划](docs/plan/PHASE_PLAN.md) | 架构约定、Phase 0～13 的范围与依赖 |
| [数据库设计](docs/database/DATABASE_DESIGN.md)、[数据字典](docs/database/DATA_DICTIONARY.md) | 六表关系、74 字段及数据约束 |
| [索引与约束](docs/database/INDEX_AND_CONSTRAINTS.md)、[初始化指南](docs/database/INITIALIZATION_GUIDE.md) | 建库条件、工具、连接及隔离验证 |
| [认证设计](docs/security/AUTHENTICATION_DESIGN.md)、[JWT 与权限](docs/security/JWT_AND_PERMISSION.md) | 六个认证/本人接口、身份与令牌规则 |
| [密码安全](docs/security/PASSWORD_SECURITY.md)、[认证测试](docs/security/AUTH_API_TESTS.md) | BCrypt、失败锁定、测试与安全复现 |
| [平台管理说明](docs/admin/PLATFORM_MANAGEMENT.md) | 六管理接口、事务、权限及两页面 |
| [商品分类库存说明](docs/catalog/CATALOG_MANAGEMENT.md)、[成员二报告材料](docs/catalog/MEMBER_2_REPORT_CONTENT.md) | 15 个商品分类库存接口、四页面、事务并发及报告/答辩素材 |
| [订单管理与履约说明](docs/order/ORDER_MANAGEMENT.md) | 顾客及商家十个接口、状态机、allowedActions、事务、超时与 UI-03/05/09 |
| [Phase 13 最终验收报告](reports/PHASE_13_FINAL_ACCEPTANCE_REPORT.md) | 上一轮综合收尾：首页、真实 HTTP TC-01～46、45 API、Chrome/Edge 三尺寸、1 万订单性能、数据库操作与 Git 状态（当轮结论 PARTIAL，原文保留） |
| [Phase 13.1 Knife4j 专项报告](reports/PHASE_13_1_KNIFE4J_REPORT.md) | TC-37 补齐：依赖、文档配置、45 接口一致性、Chrome/Edge 在线调试、权限与 prod 关闭验证 |
| [Phase 13 最终闭环报告](reports/PHASE_13_FINAL_CLOSURE_REPORT.md) | PARTIAL→PASS 的最终闭环：最终 JAR 完整回归、TC 46/46、数据保护与已接受边界 |
| [首页报告](reports/HOME_PAGE_REPORT.md) | 本轮新增顾客端首页 HomeView 的设计、路由修复、测试与三尺寸浏览器证据 |
| [全项目遗留范围审计](reports/FINAL_REMAINING_SCOPE_AUDIT.md) | 本轮验收前对 20 功能/45 API/17 页面/46 TC/六表/三角色的只读审计与补测清单 |
| [Phase 9.1 报告](reports/PHASE_9_1_REPORT.md) | 六个新增后端接口、REQ-Q08、测试与构建证据及当时验收结论 |
| [可提交演示种子](database/seed/README.md) | 奶油星球、4 个分类、8 个商品；账号 `13900000001`，密码单独提供 |
| [本地临时演示数据](database/demo/README.md) | 旧的本机脚本，含明文密码、不提交，仅作本地参考 |
| [Phase 0](reports/PHASE_0_REPORT.md)、[Phase 1](reports/PHASE_1_REPORT.md)、[Phase 2](reports/PHASE_2_REPORT.md)、[Phase 3](reports/PHASE_3_REPORT.md)、[Phase 3.1](reports/PHASE_3_1_REPORT.md)、[Phase 4](reports/PHASE_4_REPORT.md)、[Phase 5](reports/PHASE_5_REPORT.md)、[Phase 6](reports/PHASE_6_REPORT.md)、[Phase 7](reports/PHASE_7_REPORT.md) | 各阶段当时的实施与验证证据 |

上一轮待办（2026-12-11 Phase 13 综合收尾后；① 已由本轮 Phase 13.1 授权关闭，其余保留）：① 负责人决策 TC-37 的 Knife4j/OpenAPI 缺口——后端 `backend/pom.xml` 未包含 springdoc/knife4j 依赖，`/doc.html`、`/v3/api-docs` 不可用，本轮未自行修改受保护依赖，若决定补装须另行授权并重跑后端回归；② 生产部署/HTTPS 证书/生产配置注入（开发配置 JWT 密钥每次重启随机生成，生产须外部注入固定密钥）本轮未执行；③ 已知边界保留：offset 分页非原子、3 秒轮询非强实时、长期库存容量不足（DEC-01 已接受）、>500 kB chunk 提示、无商家账号启停 API（需求歧义 KN-04）；④ 负责人可对 45 PASS / 1 BLOCKED 的 PARTIAL 结论做最终裁定。已关闭：大陆手机号校验按 `ACCEPTED-POLICY-01` 确认不做（保持后端原实现，非法手机号由 DB `ck_order_phone` 拒绝并返回 500/50001）；TC-15、TC-34、TC-36 历史欠账已由本轮真实证据补齐。REQ-Q08 已获批准：仅热销 API-32/45 的 `merchantName` 取当前 `cake_merchant.name`，商品名称与规格仍取范围内最新完成明细快照；商家改名不拆分销量或金额，停用商家历史保留，普通订单详情继续显示商家历史快照。REQ-Q04 保持超时优先。本轮结束停止，未执行 Git 提交/推送/合并，不自动进入后续阶段。

Phase 13.1 最终闭环后当前待办（2026-12-11）：① TC-37 已补齐并 PASS，Phase 13 结论更新为 **PASS（课程项目验收口径，待负责人审核）**；② 生产部署/HTTPS 证书/生产配置注入仍未执行（不得写为“已部署生产”）；③ Knife4j 4.5.0 与 springdoc 2.9.1 的兼容 shim 属文档专项补偿代码，后续升级匹配版本可移除，需另行授权；④ 前端 >500 kB chunk 分包优化、offset 分页一致性、商家账号启停需求确认（KN-04）均需另行授权；⑤ 保留已接受政策/限制：`ACCEPTED-POLICY-01`、REQ-Q04、REQ-Q08、DEC-01、长期库存容量不足、3 秒轮询非强实时。本轮无 Git 写操作；生产部署与 Phase 14 均未执行。

统计统一使用 `status=3` 和北京时间 `complete_time` 的 `[startDate,endDate)`，范围最多 366 天；按月须两端均为月初且最多 12 个月。销售金额独立聚合订单主表，同一只读快照内的 totals/series 一致，日/月序列补零；period 分别为 `YYYY-MM-DD` / `YYYY-MM`（公开契约细化）。热销按 `product_id` 汇总明细 quantity/subtotal，依销量降序、销售额降序、商品 ID 升序取前十；最新商品快照依 `complete_time DESC, order_id DESC, item.id DESC` 确定。原始 DOCX 与六表 DDL 保持不变。

## Phase 8 商家专项最终验收与 Phase 8.2 技术交付（历史记录，2026-12-09）

**Phase 8 商家专项：PASS（Codex 验收建议，待负责人最终确认）；Phase 8.2 技术交付完成。** Phase 8.2 已落实 DEC-01：共享恢复器沿原事务和升序锁增加 long 容量计算、商品行锁及原子 SQL 范围条件；超限取消失败并整单回滚。UI-04 支持合法负数，UI-05 只透传获批安全提示，HTTP500/50001 与原 data.requestId 诊断契约保留。API-29 后端及六表设计未变。

Phase 8.2 历史技术验证已完成：最终后端 test 和 package 均执行503项、失败/错误/跳过0；前端14文件250项通过、构建成功；Chrome/Edge最终各69项真实检查通过。夹具精确清理后六表0行，验证服务正常停止，证据见 [Phase 8.2 报告](reports/PHASE_8_2_REPORT.md)。以上为历史验证及收尾记录，本轮仅文档核对，未运行测试、构建或数据库操作。

Phase 8.2.1 执行偏差审计已完成，Phase 8.2.2 负责人决策已确认，Phase 8.2.3 已归档：负责人接受且不要求回滚的范围，仅为 `127.0.0.1:3319/cake_order_system_phase8_2_test` 中追查的 11 条 ALTER TABLE（原设计 8 个外键、29 个 CHECK，未改变字段定义）。原审计分类 A 也仅针对这 11 条；没有证据表明它们作用于原开发库或正式数据库。执行偏差事实和历史报告保留，不描述为完全符合原执行禁令，不扩大到 `CREATE DATABASE`、`CREATE TABLE`、`CREATE INDEX` 或 `ALTER USER`；其他初始化操作按原审计单独说明。REQ-Q04 已确认；长期库存容量不足现已接受为已知业务边界，不作为 Phase 8 最终验收阻断项，长期处置尚未解决。历史[决策归档报告](reports/PHASE_8_2_3_DECISION_ARCHIVE.md)中的当时状态保留，最新结论见[最终验收报告](reports/PHASE_8_FINAL_ACCEPTANCE.md)。

自动取消保持现有默认 60 秒 fixedDelay、每轮最多 500 笔、按原 `expire_time ASC, id ASC` 排序、单笔失败回滚与后续扫描重试；不保证长期容量不足订单最终取消或每笔必定在 60 秒内取消。不新增异常状态、数据库表、API、管理员页面、复杂调度或独立库存审计模块，不再要求 Phase 8.4 额外异常处理开发。前端既有大于 500 kB 的 chunk 体积提示保留；本轮未重跑测试、构建、浏览器验证或连接数据库，专项 PASS 不覆盖统计、平台订单、完整 46 场景、全 17 页及 Phase 13 性能验收，Phase 9 计划不变。
