# Phase 13.1 性能测试：只读查询计划（EXPLAIN）证据

> 用途：为 1 万订单性能测试的耗时解释提供数据库侧证据。全部为 **只读 EXPLAIN**，
> 未新增/删除索引，未修改 DDL、Mapper、Service 或任何后端源码；原始输出见
> [`logs/query-plans-raw.txt`](logs/query-plans-raw.txt)，可复现 SQL 见 [`scripts/query-plans.sql`](scripts/query-plans.sql)，
> 采集脚本见 [`scripts/run-query-plans.ps1`](scripts/run-query-plans.ps1)。

- 采集时间：2026-12-11 22:44:53（+08:00，测量完成后、数据清理前；`logs/query-plans-raw.txt` 落盘时刻）
- 数据库：MySQL 8.0.19，隔离实例 `127.0.0.1:3319`，库 `cake_order_system_phase13_1_perf`
- 数据量：`cake_order=10000`、`cake_order_item=25000`、`cake_merchant=2`
- 会话：`time_zone=+08:00`，严格 SQL 模式（与 dataset.md 一致）

## 1. 各 API 主要查询的执行计划要点（本轮实测采集）

| API / 查询 | 驱动与访问方式 | 使用索引 | 预估行数 | Extra 要点 |
| --- | --- | --- | --- | --- |
| API-42 全平台订单第一页（无筛选） | `o` 全表扫描，再 join `m`、`mu` | `o` 未用索引（`ALL`）；`mu` `PRIMARY` eq_ref | o≈9621；m≈2 | `Using temporary; Using filesort`（按 `create_time,id` 排序无法由连接顺序消除） |
| API-42 全平台订单计数 | 单表 index scan | `idx_order_create` | ≈9621 | `Using index` |
| API-07 商家订单第一页 | `o` 倒序索引扫描 + WHERE 过滤商家 | `idx_order_create`（`Backward index scan`，filtered≈50%） | ≈80（估算） | `Using where`；计数用 `idx_order_merchant_create` ref（rows≈4810，`Using index`） |
| API-23 顾客订单第一页 | `o` 以 `user_id` 等值 + 倒序 | `idx_order_user_create`（`Backward index scan`） | ≈4810 | 计数同索引 `Using index` |
| API-09 商家日统计 | `o` 以 `merchant_id,status` 等值 | `idx_order_merchant_status_create`（key_len=9，filtered≈11.11%） | ≈4810 | `Using where; Using temporary; Using filesort`（GROUP BY 日期） |
| API-44 平台月统计（无商家） | `o` 以 `status` 等值 | `idx_order_status_create`（key_len=1，filtered≈11.11%） | ≈4810 | `Using where; Using temporary; Using filesort` |
| API-32/45 热销排行 | 明细 `i` 全表扫描后 `o` 主键等值回表；窗口函数 | `i` 未用索引（`ALL`）；`o` `PRIMARY` eq_ref（filtered≈5.55%） | i≈24395，o≈1 | 派生表 `Using temporary; Using filesort`，最终 join `m` 后再次 filesort（`<auto_key0>` ref ≈13 行） |
| API-04 商家商品列表 | `p` 以 `merchant_id` 等值 | `idx_product_merchant_category_status`（计数用 `idx_product_merchant_status`） | 16 | `Using filesort`（按 id 排序，16 行可忽略） |
| 订单详情 + 明细（API-24/27/43） | 主键等值 + 明细 `uk_item_order_product` 索引前缀 | `PRIMARY`、`uk_item_order_product` | 1 / 1 | 明细 `Using filesort`（仅 1 行） |

> 说明：EXPLAIN 的 `rows` 是优化器估算值（与本轮实测耗时无关的绝对量级），不代表实际扫描行数；
> 与上一轮相比各查询访问路径完全一致（同一 DDL/同一数据生成规则），仅估算行数因统计信息存在小幅差异。

## 2. 与实测耗时的对应关系（本轮 raw-results）

- 实测最慢为 API-45/32 热销：`45-hot-all-full-361` 中位 138.702 ms、最大 162.869 ms；
  `32-hot-full-361` 中位 111.814 ms、最大 145.388 ms；`45-hot-merchant-full-361` 中位 106.321 ms、最大 120.314 ms。
  与执行计划中"明细全表扫描 + 两次窗口排序"一致，属于数据量与计算量主导；在本轮 1 万单/2.5 万明细规模仍远低于 2 秒。
- API-42 全平台默认分页（中位 64.4 ms，深度页 79.4 ms）明显慢于带 `merchantId` 筛选的分页（中位 25.6 ms）：
  与计划中"无筛选时驱动表全表扫描 + filesort"一致；筛选后能走商家索引并缩小行数。
- API-09/44 统计查询走 `status`+`create_time` 组合索引后仍需对约 4810 行做 `Using temporary; Using filesort`，
  实测中位 27.9～31.7 ms；当前规划的 `idx_order_merchant_status_complete` / `idx_order_status_complete` 未被 8.0.19
  优化器选中（其按 `status`、`merchant_id` 前缀估算访问路径），这是**优化器选择**而非索引缺失。
- API-07/23 分页走 `merchant_id/status/create_time` 或 `user_id/create_time` 索引倒序扫描，实测中位 25.3～45.2 ms。
- 订单详情与商品/商家列表查询均为主键或小结果集访问，实测中位 20.7～24.0 ms，与计划一致。

## 3. 结论与边界

1. 所有被测查询在 1 万订单规模都有可用索引或可接受的全表扫描，**未发现导致超过 2 秒的慢查询/缺失索引**；
   本轮不新增、不删除、不修改任何索引或 DDL。
2. 记录三项**扩展性观察**（仅供后续阶段评估，不是本轮缺陷修复项）：
   - API-42 无筛选全平台分页依赖全表扫描 + filesort，随订单总量线性增长；
   - 统计查询未能利用 `complete_time` 组合索引的前缀，需对 `status` 命中的完成订单再排序；
   - 热销排行按明细全表 + 窗口函数计算，随完成明细行数增长最明显（本轮最慢接口）。
3. EXPLAIN 的 `rows` 为优化器估算值，不代表实际扫描行数；实测耗时以
   [`raw-results.json`](raw-results.json) / [`raw-results.md`](raw-results.md) 的逐轮原始值为准。
