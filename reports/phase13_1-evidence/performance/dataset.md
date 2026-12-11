# Phase 13.1 性能测试数据集说明（1 万订单）

> 本文件记录本轮 NFR-01/TC-34 性能测试所用隔离数据集的规模、分布、构造方法、ID 与校验结果。
> 数据仅存在于 Lead 提供的隔离临时实例 `127.0.0.1:3319` 的独立空库 `cake_order_system_phase13_1_perf`；
> 未连接或操作 3306 开发库，未使用 8080 功能验收库，未通过 HTTP 创建 1 万订单，未新增业务表/字段。
> 与上一轮 `reports/final-acceptance-evidence/performance/` 数据集的差异仅为：目标库名、两个 BCrypt 散列常量、
> 环境文件/证据路径（数据生成规则与规模完全一致，可复现）；详见 [`scripts/ADAPTATION.md`](scripts/ADAPTATION.md)。

## 1. 批次与隔离环境

| 项目 | 值 |
| --- | --- |
| 批次标识 | `P13B1`（商家/分类/商品/订单号/昵称均带 `P13B1` 前缀；明细通过订单 ID 关联） |
| 目标库 | `cake_order_system_phase13_1_perf`（Lead 本轮重建的隔离空库，六表已按 01/02/03 SQL 初始化） |
| MySQL | 8.0.19，`127.0.0.1:3319`，会话/全局时区 `+08:00`，严格 SQL 模式 |
| 库对象校验 | 6 张业务表；业务索引/唯一键/外键 + 29 个 CHECK 约束（全部 ENFORCED），导入 0 报错 |
| 数据生成时刻 | 2026-12-11 22:40:09.309 (+08:00)（`data/manifest.json.generatedAtShanghai`；控制台日志 [`logs/generate.log`](logs/generate.log)） |
| 数据导入时刻 | 2026-12-11 22:40:14 前后；`import finished in 1.98s`（20 个订单批次文件），导入后六表行数 SQL 复核通过（[`logs/import-run.txt`](logs/import-run.txt)） |
| 数据校验时刻 | 2026-12-11 22:40:17.960 (+08:00)（`data/verification.json.verifiedAt`；日志 [`logs/verify-run.txt`](logs/verify-run.txt)） |
| 构造方式 | 仅批量 INSERT SQL：静态维表 1 个文件 + 订单 20 个文件（每批 500 单 + 对应明细），每个文件一个事务；**没有使用 10000 次 HTTP** |

## 2. 数据规模（六表行数，导入后已 SQL 复核 = manifest 期望值）

| 表 | 行数 | 说明 |
| --- | --- | --- |
| `sys_user` | 6 | 1 ADMIN、2 MERCHANT、3 CUSTOMER；手机号 13950000001～13950000006 |
| `cake_merchant` | 2 | 商家 A（6000 单）、商家 B（4000 单），均启用 |
| `cake_category` | 8 | 每商家 4 个分类 |
| `cake_product` | 32 | 每商家 16 个商品（规格/价格不同，供热销排行聚合） |
| `cake_order` | **10000** | ≥10000，满足 TC-34 |
| `cake_order_item` | **25000** | 每单 1～4 条，1/2/3/4 条各 2500 单；金额用整数分精确计算 |

`countsMatchManifest=true`，六表行数 6/2/8/32/10000/25000 与 manifest 期望完全一致。

## 3. 订单分布

### 3.1 状态分布（全部 8 种状态均存在）

| status | 含义 | 单数 |
| --- | --- | --- |
| 0 | 待付款 | 1000 |
| 1 | 待制作（已接单） | 500 |
| 2 | 配送中（仅配送） | 250 |
| 3 | 已完成（销售统计唯一口径） | **6000** |
| 4 | 已取消 | 1000 |
| 5 | 制作中 | 500 |
| 6 | 待自提（仅自提） | 250 |
| 7 | 待接单（已支付） | 500 |

### 3.2 商家 / 顾客 / 履约方式

| 维度 | 分布 |
| --- | --- |
| 商家 | 920000001 商家A = 6000；920000002 商家B = 4000 |
| 顾客 | 910000004 顾客1 = 5000；910000005 顾客2 = 3000；910000006 顾客3 = 2000 |
| order_type | 1 配送 = 6585；2 到店自提 = 3415（状态 2 仅配送、状态 6 仅自提，与 CHECK 约束一致） |
| 每单明细数 | 1 条 = 2500 单；2 条 = 2500 单；3 条 = 2500 单；4 条 = 2500 单（合计 25000） |

### 3.3 时间范围与统计边界（≤366 天）

- 创建时间范围：`2025-12-15 00:00:00.000` ～ `2026-12-11 22:38:39.309`（待付款订单取生成时刻前 20 分钟内，符合 30 分钟支付截止口径）。
- 完成时间范围（status=3）：`2025-12-15 01:30:00.000` ～ `2026-12-10 23:59:59.999`（不产生晚于当前时间的完成时间）。
- 按完成月份分布（覆盖 13 个自然月，2026 年 12 个月 + 2025-12 尾段）：
  `2025-12=264, 2026-01=547, 2026-02=453, 2026-03=540, 2026-04=481, 2026-05=544, 2026-06=482, 2026-07=544, 2026-08=492, 2026-09=505, 2026-10=487, 2026-11=504, 2026-12=157`。
- 每日创建时间覆盖：`i%361` 分布到 361 个自然日；其中每个 361 周期含 00:00:00.000 与 23:59:59.999 创建边界样本。
- 显式边界完成时间样本（订单 ID 950000001～950000008，均为 status=3，覆盖日/月半开区间）：

| 订单 ID | order_no | create_time | complete_time | 边界用途 |
| --- | --- | --- | --- | --- |
| 950000001 | P13B1000000 | 2025-12-31 22:00:00.000 | 2026-01-01 00:00:00.000 | 年/月区间起点（含） |
| 950000002 | P13B1000001 | 2025-12-31 22:00:00.001 | 2026-01-01 00:00:00.001 | 起点后 1ms |
| 950000003 | P13B1000002 | 2026-01-31 21:59:59.999 | 2026-01-31 23:59:59.999 | 1 月最后 1ms |
| 950000004 | P13B1000003 | 2026-01-31 22:00:00.000 | 2026-02-01 00:00:00.000 | 2 月月初（计入 2 月） |
| 950000005 | P13B1000004 | 2026-11-30 22:00:00.000 | 2026-12-01 00:00:00.000 | 12 月月初 |
| 950000006 | P13B1000005 | 2026-10-31 22:00:00.000 | 2026-11-01 00:00:00.000 | 日边界 0 点 |
| 950000007 | P13B1000006 | 2026-11-30 21:59:59.999 | 2026-11-30 23:59:59.999 | 日边界末端 |
| 950000008 | P13B1000007 | 2026-12-10 21:59:59.999 | 2026-12-10 23:59:59.999 | 数据中最晚完成时间 |

## 4. 数据完整性 / 约束校验结果

数据导入时数据库 CHECK/UNIQUE/FK 全部处于启用状态，导入 0 报错（生成脚本在写库前内置了 CHECK 约束模拟校验）。

| 校验项 | 结果 |
| --- | --- |
| 六表行数 = manifest 期望 | 通过（6/2/8/32/10000/25000） |
| 订单 `total_amount` 与明细 `SUM(subtotal)` 不一致的订单 | **0** 行；全库合计 `3424723.50 = 3424723.50` |
| 已完成订单无明细 | 0 |
| 订单 `merchant_name` 历史快照与当前商家名不一致 | 0 |
| 唯一键（order_no、user_id+request_id、order_id+product_id 等） | 全部由数据库唯一键保证，无重复 |
| 中文 UTF-8 抽样（HEX 字节） | 商家名第 7 字 `E7949C`、用户昵称第 6 字 `E59586`、商品名第 7 字 `E59586`，与预期 UTF-8 字节一致 |
| 待付款订单在校验时刻已过期数 | 0（导入/校验窗口内未过期；测量实例已关闭后台超时扫描，见 [`environment.md`](environment.md)） |
| 测量期间数据是否被改写 | 未改写：测量前后六表行数/状态分布/金额合计/完成/待付款计数逐项一致（[`logs/db-during-measurement-verification.json`](logs/db-during-measurement-verification.json)，`unchanged=true`） |

## 5. 全部 ID 记录（可清理/可追溯）

| 表 | ID 区间 | 数量 |
| --- | --- | --- |
| `sys_user` | 910000001 ～ 910000006 | 6 |
| `cake_merchant` | 920000001 ～ 920000002 | 2 |
| `cake_category` | 930000001 ～ 930000008 | 8 |
| `cake_product` | 940000001 ～ 940000032 | 32 |
| `cake_order` | 950000001 ～ 950010000 | 10000 |
| `cake_order_item` | 960000001 ～ 960025000 | 25000 |

- 明细与订单逐行对应关系见 [`data/order-ids.csv`](data/order-ids.csv)（10000 行：`order_id, order_no, merchant_id, user_id, status, order_type, create_time, complete_time`）。
- 明细清单见 [`data/item-ids.csv`](data/item-ids.csv)（25000 行：`item_id, order_id, product_id, 快照名/规格, price, quantity, subtotal`）。
- 批次清单、ID 段、期望分布、边界订单见 [`data/manifest.json`](data/manifest.json)。
- 账号（均为本地临时隔离库测试账号，明文密码不写入交付物）：ADMIN=13950000001、商家A=13950000002、商家B=13950000003、
  顾客1=13950000004、顾客2=13950000005、顾客3=13950000006；BCrypt 散列由任务提供并直接 SQL 写入。
  本轮散列常量与上一轮不同（本轮隔离库真实可登录散列），生成脚本中仅保存不可逆散列，明文只通过 `PERF_*_PASS` 进程环境传入。

## 6. 构造脚本与可复现步骤

| 步骤 | 文件 | 说明 |
| --- | --- | --- |
| 1. 生成 SQL | [`scripts/generate-perf-data.mjs`](scripts/generate-perf-data.mjs) | 固定 ID 段/状态/时间/金额规则，写 SQL 前逐单模拟 CHECK；输出 `data/static-data.sql`、`data/orders/*.sql`、CSV、manifest |
| 2. 导入 | [`scripts/import-perf-data.ps1`](scripts/import-perf-data.ps1) | 校验六表为空后用 mysql 客户端分批 `source`，每批事务；失败即中止 |
| 3. 校验/导出期望值 | [`scripts/verify-dataset.ps1`](scripts/verify-dataset.ps1) | 复核行数/分布/时间/金额/中文/快照，导出 `data/verification.json` 与 `data/expectations.json` |
| 4. 清理 | [`scripts/cleanup-perf-data.ps1`](scripts/cleanup-perf-data.ps1) | 按固定 ID 段 + 前缀删除六表批次数据并核对归零 |

复现命令（PowerShell 5.1，工作目录 `reports/phase13_1-evidence/performance`；DB 连接参数由
`%TEMP%\cake-phase13_1-acceptance\env.ps1` 提供，凭据仅进入进程环境）：

```powershell
node scripts/generate-perf-data.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/import-perf-data.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/verify-dataset.ps1
# 测量见 scripts/start-backend-8082.ps1、scripts/run-measurement.ps1、scripts/stop-backend-8082.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/cleanup-perf-data.ps1
```

> 注：为控制交付物体积，导入成功后已删除 `data/orders/*.sql` 与 `data/static-data.sql` 批量文件（约 9.7 MB）；
> 它们是脚本按固定规则确定性生成的中间产物，可随时用 `generate-perf-data.mjs` 原样重建。
> 保留 `manifest.json`、`order-ids.csv`、`item-ids.csv`、`verification.json`、`expectations.json` 作为数据证据。

## 7. 与上一轮 final-acceptance 数据集的差异（可复现说明）

| 项目 | 上一轮（final-acceptance） | 本轮（phase13_1） |
| --- | --- | --- |
| 目标库 | `cake_order_system_phase13_perf` | `cake_order_system_phase13_1_perf` |
| BCrypt 散列 | 上一轮隔离夹具散列 | 本轮隔离库真实可登录散列（ADMIN / MERCHANT+ CUSTOMER 各一个；仅保存不可逆散列） |
| env 文件 | `%TEMP%\cake-phase13-acceptance\db.env.ps1` | `%TEMP%\cake-phase13_1-acceptance\env.ps1` |
| 生成规则/规模/分布/ID 段 | — | **完全一致**（订单 10000、明细 25000、2 商家、6 账号、8 状态、361 天） |
