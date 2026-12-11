# 基于 Spring Boot 与 Vue 的蛋糕店订单管理系统

2026-12-10 当前页面交付：负责人已接受 Phase 9，Phase 10 新增注册、个人中心、商家列表与店铺详情，补齐已有登录、商品、确认订单与本人订单页面，复用奶油莓红公共视觉。当前验证及真实隔离接口环境限制见 [Phase 10 报告](reports/PHASE_10_REPORT.md)；下面后端专项描述与报告保留历史范围。

面向校园周边及社区的多商家蛋糕订购平台，设置平台管理员（ADMIN）、商家（MERCHANT）和顾客（CUSTOMER）三类角色。完整需求覆盖选店、商品浏览、下单、模拟支付、商家接单、配送或自提及销售统计。

**当前代码已包含基础工程、六表数据库方案、认证与权限、平台管理、商品分类库存、顾客订单与支付、Phase 8 商家订单管理与履约、Phase 8.2 库存边界修复，以及 Phase 9.1 四个统计和两个平台订单只读查询接口。** 本轮仅实施成员四剩余后端功能；UI-06、UI-16、UI-17 与前端统计封装未开发，未进入后续页面阶段。

README 更新日期：2026-12-10（Asia/Shanghai）。唯一开发目录为 `D:\study\cake`，当前分支 `lihaideyonghu-dev`，本轮基线 HEAD 为 `ecc526c190a884c45da4ea4973c9ada2038b7509`。Phase 9.1 六接口已实现，本轮后端专项验证通过，**PASS（Codex 建议，待负责人审核）**；完整后端回归、真实 MySQL、package、独立 JAR/HTTP 及数据库保护证据见[本轮报告](reports/PHASE_9_1_REPORT.md)。Phase 8 商家专项原 **PASS（Codex 建议，待负责人最终确认）** 及其边界见[最终验收报告](reports/PHASE_8_FINAL_ACCEPTANCE.md)；[Phase 8.2 技术报告](reports/PHASE_8_2_REPORT.md)、[Phase 8.2.1 原始审计](reports/PHASE_8_2_1_DEVIATION_AUDIT.md)、[Phase 8 历史报告](reports/PHASE_8_REPORT.md)与 [Phase 8.1 提案](reports/PHASE_8_1_PROPOSAL.md)保持原状，原阶段计划编号保留。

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
| 统计与平台订单查询后端 | API-09/32/44/45 商家及平台统计，API-42/43 平台只读订单分页和详情 | Phase 9.1 后端专项验证通过，PASS 待负责人审核，详细见报告；不包含 UI-06/16/17 |
| 公开商家与后续页面 | Phase 10 已新增公开商家 UI-12/13；UI-06 商家统计、UI-16 平台订单、UI-17 平台统计仍待开发 | Phase 10 仅交付授权九页；后续阶段仍需明确授权 |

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
| Maven | 官方 Maven Wrapper 3.3.4 / Maven 3.9.11（ENV-03） |
| MyBatis-Plus / Connector/J | 3.5.18 / 8.4.0 |
| MySQL | 接受 8.0.x；Phase 8 历史验证在隔离 8.0.19 全量 486 项通过，Phase 6/7 的 8.0.46 结果保留，不强制全组统一补丁版本；本轮隔离 MySQL 验证见 Phase 9.1 报告 |
| Node.js / npm | ENV-01 基线及 Phase 8 / 8.2 历史实测均为 24.20.0 / 11.19.0；Phase 6/7 的 22.23.1 / 10.9.8 属历史记录，本轮未重跑 |
| Vue / Vue Router / Pinia | 3.5.46 / 4.6.5 / 3.0.4 |
| Element Plus / Axios | 2.14.8 / 1.21.1 |
| Vite / Vitest | 7.3.8 / 4.1.12 |
| Git | 当前分支 `lihaideyonghu-dev`，基线 HEAD `ecc526c190a884c45da4ea4973c9ada2038b7509`；本轮不执行 Git 写操作；历史 Git 状态保留在原报告 |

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
  src/views/shop/             本店商品、商品详情、确认订单与我的订单页面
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
| 前端根入口 | `http://127.0.0.1:5173/` | 基础出口及访问提示 |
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
| 根页面空白、管理页跳转登录 | 先访问 `/login` 完成登录；刷新后令牌仅内存保存，需要重新登录 |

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

这些结果仅覆盖已交付阶段，全部 46 个验收场景、17 个页面、商家接单履约流程及生产部署仍待对应阶段验收。后端测试 XML 位于 `backend/target/surefire-reports/`；Phase 5 证据位于 `backend/target/phase5-evidence/` 和 `backend/target/phase5-browser/`。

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
| [Phase 9.1 报告](reports/PHASE_9_1_REPORT.md) | 六个新增后端接口、REQ-Q08、测试与构建证据及当前验收结论 |
| [可提交演示种子](database/seed/README.md) | 奶油星球、4 个分类、8 个商品；账号 `13900000001`，密码单独提供 |
| [本地临时演示数据](database/demo/README.md) | 旧的本机脚本，含明文密码、不提交，仅作本地参考 |
| [Phase 0](reports/PHASE_0_REPORT.md)、[Phase 1](reports/PHASE_1_REPORT.md)、[Phase 2](reports/PHASE_2_REPORT.md)、[Phase 3](reports/PHASE_3_REPORT.md)、[Phase 3.1](reports/PHASE_3_1_REPORT.md)、[Phase 4](reports/PHASE_4_REPORT.md)、[Phase 5](reports/PHASE_5_REPORT.md)、[Phase 6](reports/PHASE_6_REPORT.md)、[Phase 7](reports/PHASE_7_REPORT.md) | 各阶段当时的实施与验证证据 |

当前待办包括负责人审核 Phase 9.1 后端成果、正式账号种子和后续页面，以及商家账号禁用来源和密码 Unicode 长度口径等问题，详见 TODO。REQ-Q08 已获批准：仅热销 API-32/45 的 `merchantName` 取当前 `cake_merchant.name`，商品名称与规格仍取范围内最新完成明细快照；商家改名不拆分销量或金额，停用商家历史保留，普通订单详情继续显示商家历史快照。REQ-Q04、库存方案 A 及长期容量不足的历史决定保持。本轮结束停止，等待负责人审核，不自动进入 UI-06/16/17 或原计划后续阶段，不自动执行种子、提交、推送或合并。

统计统一使用 `status=3` 和北京时间 `complete_time` 的 `[startDate,endDate)`，范围最多 366 天；按月须两端均为月初且最多 12 个月。销售金额独立聚合订单主表，同一只读快照内的 totals/series 一致，日/月序列补零；period 分别为 `YYYY-MM-DD` / `YYYY-MM`（公开契约细化）。热销按 `product_id` 汇总明细 quantity/subtotal，依销量降序、销售额降序、商品 ID 升序取前十；最新商品快照依 `complete_time DESC, order_id DESC, item.id DESC` 确定。原始 DOCX 与六表 DDL 保持不变。

## Phase 8 商家专项最终验收与 Phase 8.2 技术交付（历史记录，2026-12-09）

**Phase 8 商家专项：PASS（Codex 验收建议，待负责人最终确认）；Phase 8.2 技术交付完成。** Phase 8.2 已落实 DEC-01：共享恢复器沿原事务和升序锁增加 long 容量计算、商品行锁及原子 SQL 范围条件；超限取消失败并整单回滚。UI-04 支持合法负数，UI-05 只透传获批安全提示，HTTP500/50001 与原 data.requestId 诊断契约保留。API-29 后端及六表设计未变。

Phase 8.2 历史技术验证已完成：最终后端 test 和 package 均执行503项、失败/错误/跳过0；前端14文件250项通过、构建成功；Chrome/Edge最终各69项真实检查通过。夹具精确清理后六表0行，验证服务正常停止，证据见 [Phase 8.2 报告](reports/PHASE_8_2_REPORT.md)。以上为历史验证及收尾记录，本轮仅文档核对，未运行测试、构建或数据库操作。

Phase 8.2.1 执行偏差审计已完成，Phase 8.2.2 负责人决策已确认，Phase 8.2.3 已归档：负责人接受且不要求回滚的范围，仅为 `127.0.0.1:3319/cake_order_system_phase8_2_test` 中追查的 11 条 ALTER TABLE（原设计 8 个外键、29 个 CHECK，未改变字段定义）。原审计分类 A 也仅针对这 11 条；没有证据表明它们作用于原开发库或正式数据库。执行偏差事实和历史报告保留，不描述为完全符合原执行禁令，不扩大到 `CREATE DATABASE`、`CREATE TABLE`、`CREATE INDEX` 或 `ALTER USER`；其他初始化操作按原审计单独说明。REQ-Q04 已确认；长期库存容量不足现已接受为已知业务边界，不作为 Phase 8 最终验收阻断项，长期处置尚未解决。历史[决策归档报告](reports/PHASE_8_2_3_DECISION_ARCHIVE.md)中的当时状态保留，最新结论见[最终验收报告](reports/PHASE_8_FINAL_ACCEPTANCE.md)。

自动取消保持现有默认 60 秒 fixedDelay、每轮最多 500 笔、按原 `expire_time ASC, id ASC` 排序、单笔失败回滚与后续扫描重试；不保证长期容量不足订单最终取消或每笔必定在 60 秒内取消。不新增异常状态、数据库表、API、管理员页面、复杂调度或独立库存审计模块，不再要求 Phase 8.4 额外异常处理开发。前端既有大于 500 kB 的 chunk 体积提示保留；本轮未重跑测试、构建、浏览器验证或连接数据库，专项 PASS 不覆盖统计、平台订单、完整 46 场景、全 17 页及 Phase 13 性能验收，Phase 9 计划不变。
