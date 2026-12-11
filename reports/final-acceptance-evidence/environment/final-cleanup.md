# 本轮隔离测试数据最终清理记录（2026-12-11）

本文件由 Lead 在所有验收成员完成后执行并记录。目标：仅清理本机隔离临时 MySQL 实例 `127.0.0.1:3319` 内的本轮测试数据，恢复功能测试库基线；**开发库 `127.0.0.1:3306/cake_order_system` 本轮从未连接、从未修改**。

## 1. 清理前状态（21:09 实查，隔离实例 3319）

数据库 `cake_order_system_phase13_test`：

| 表 | 行数 | 全部 ID |
| --- | --- | --- |
| sys_user | 10 | 1,2（种子）；3,4,5,48,49,94,119,154（本轮验收/探针夹具） |
| cake_merchant | 2 | 1（种子「奶油星球」）；10（浏览器验收二号店） |
| cake_category | 5 | 1–4（种子）；27（浏览器第二商家分类） |
| cake_product | 9 | 1–8（种子）；128（浏览器第二商家商品「快照验收蛋糕」） |
| cake_order | 10 | 1,2,81,102,103,122,173,206,207,276（验收/浏览器/Lead 探针） |
| cake_order_item | 10 | 1,2,114,138,139,159,228,278,279,367 |

种子行字段漂移（由验收/浏览器真实业务操作产生，非数据损坏）：
- `cake_product` id=1 stock 32→31、id=8 stock 28→21（真实下单扣减库存；订单随后被清理，库存未自动回补，因为清理为按 ID 直接删除夹具而不是走业务取消）；
- `sys_user` id=1 token_version 0→6（验收中多次登录/退出/改密导致，属正常令牌版本递增）。

## 2. 清理操作（按记录 ID / 归属精确删除，FK 顺序）

执行位置：隔离实例 3319，`cake_order_system_phase13_test`；SQL 文件 `%TEMP%\cake-phase13-acceptance\final-cleanup.sql`（未提交仓库，内容可复现）。

```sql
START TRANSACTION;
DELETE FROM cake_order_item WHERE order_id IN (SELECT id FROM cake_order WHERE user_id NOT IN (1,2));
DELETE FROM cake_order WHERE user_id NOT IN (1,2);
DELETE FROM cake_product WHERE merchant_id <> 1;
DELETE FROM cake_category WHERE merchant_id <> 1;
DELETE FROM cake_merchant WHERE id <> 1;
DELETE FROM sys_user WHERE id NOT IN (1,2);
-- 恢复种子行基线（清理直接删除夹具订单不会自动回补库存；令牌版本属验收登录操作产生）
UPDATE cake_product SET stock=32, status=1, update_time=CURRENT_TIMESTAMP(3) WHERE id=1;
UPDATE cake_product SET stock=28, status=1, update_time=CURRENT_TIMESTAMP(3) WHERE id=8;
UPDATE sys_user SET token_version=0, login_fail_count=0, status=1, locked_until=NULL,
       update_time=CURRENT_TIMESTAMP(3) WHERE id IN (1,2);
COMMIT;
```

说明：以上删除仅针对本轮隔离库内、可指认归属（非种子 user/merchant）的测试夹具；没有按时间或模糊条件删除，未触碰任何其他成员保留数据（验收成员自身夹具已在各自任务内按 ID 清理，残留 0）。

## 3. 清理后状态（21:10 实查）

| 表 | 行数 | 期望基线 | 结果 |
| --- | --- | --- | --- |
| sys_user | 2 | 2（MERCHANT 13900000001 + ADMIN 13800000000） | 一致 |
| cake_merchant | 1 | 1（奶油星球） | 一致 |
| cake_category | 4 | 4（奶油蛋糕/慕斯蛋糕/芝士蛋糕/节日限定） | 一致 |
| cake_product | 8 | 8（价格/规格未变；stock 恢复 32/28 等种子值） | 一致 |
| cake_order | 0 | 0 | 一致 |
| cake_order_item | 0 | 0 | 一致 |

种子数据复核：商家名 `奶油星球`、电话 `18800188800`、地址 `星空`、状态 1；4 个分类名称/排序/状态与种子一致；8 个商品名称/规格/价格与种子一致，库存恢复为种子值（32/15/24/18/0/10/5/28），商品 6（红丝绒蛋糕）保持种子下架状态 0；两个种子账号 token_version=0、login_fail_count=0、status=1。

## 4. 其余隔离库核对

| 库 | 用途 | 清理后行数（六表合计） |
| --- | --- | --- |
| `cake_order_system_phase13_mysql_test` | 后端 JUnit 真实 MySQL 套件 | 0（套件自清理；镜像 622 项通过后复核） |
| `cake_order_system_phase13_perf` | 1 万订单性能测试 | 0（性能成员按批次 ID 清理并复核；8082 已停止） |
| `cake_order_system_phase13_test` | TC/浏览器/首页验收 | 15（2+1+4+8 种子行，0 订单/明细） |

## 5. 数据库安全声明

- 本轮未连接、未查询、未修改 `127.0.0.1:3306` 上的 `cake_order_system` 开发库，也未操作其他用户库；
- 未执行无关 DDL：仅在隔离实例内按项目既有 `database/schema|indexes|constraints` 脚本初始化三个临时库（脚本文件未修改），验收成员 TC-37 在临时 schema 内完成重建验证后已删除该临时 schema；
- 未新增核心表、未修改原始 SQL/DDL 文件（收尾复核 SHA-256 与基线一致）；
- 隔离实例为独立临时 mysqld（3319，数据目录 `%TEMP%\cake-phase13-acceptance\data`），本轮结束后停止并清理，不影响本机 3306 MySQL80 服务及开发数据。

## 6. 收尾服务状态（本轮结束时）

| 服务 | 状态 |
| --- | --- |
| 后端真实 JAR 8080 | 验收完成后停止 |
| Vite dev 5173 | 验收完成后停止 |
| 隔离 MySQL 3319 | 数据核对后停止，临时数据目录清理 |
| 本机 MySQL80 服务（3306） | 保持运行，未连接、未修改 |
| 性能测试 8082 | 性能成员已停止 |
