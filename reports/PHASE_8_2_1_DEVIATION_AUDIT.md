# Phase 8.2.1：数据库执行偏差专项审计

审计日期：2026-12-09（Asia/Shanghai）。项目：`D:\study\cake`。仓库：`TianXinBaby/cake`。

**结论分类：A. 已证实仅修改本轮隔离测试数据库，未影响原开发库和正式数据。**

该分类严格指 **2026-12-08 Phase 8.2 初始化中本次追查的 11 条 ALTER TABLE**：实际目标是新建的 `127.0.0.1:3319/cake_order_system_phase8_2_test`，独立数据目录、实际进程环境、启动命令、成功调用与后续结构快照形成证据链；不是仅凭库名判断。它们确实改变了该新库的表约束，属于违反当轮执行禁令的偏差，不能用“设计未变”或测试通过予以抵销。

**范围限定：** 同一历史会话在 2026-12-09 有用户另行授权的 `127.0.0.1:3306/cake_order_system` 测试数据操作，已实际访问并追加数据，见第 6 节。不能把本结论扩大成“整个会话从未访问开发库”。没有发现本次 11 条 ALTER 作用于原开发库、其他组员库或正式库的证据；缺少完整服务器 SQL 审计日志，不能对所有历史操作作无限范围的无影响担保。

**验收建议：保持 PARTIAL，暂不直接将 Phase 8 转为 PASS。** 偏差是否接受、两项业务未决事项如何进入验收，由负责人审核决定。本次只新增本报告，不改原阶段报告，不实施修复，不进入 Phase 9。

## 1. 审计范围与方法

### 1.1 授权与基线

本轮用户明确授权只读专项审计及新增本报告，覆盖 AGENTS 中历史 Phase 0 授权记录；不修改该历史文件。审计开始实际检查结果：

| 项目 | 结果 |
| --- | --- |
| 工作目录 | `D:\study\cake` |
| 分支 | `lihaideyonghu-dev` |
| HEAD | `7b40745e7877b8e05d30bce5e2d99a87f0e952b4` |
| origin fetch/push | 均为 `https://lihaideyonghu@github.com/TianXinBaby/cake.git` |
| 工作区 | 已有 Phase 8.2 的 17 个修改文件、未跟踪测试目录和 Phase 8.2 报告，另有 Word 临时锁文件；全部保留 |
| 本轮唯一允许新增 | `reports/PHASE_8_2_1_DEVIATION_AUDIT.md` |

未执行 SQL、数据库连接、进程/端口实时探测、服务启动/停止、目录清理、测试、构建、依赖安装或 Git 写操作。停服和数据库状态均审查历史证据，没有连接已停止实例验证。只读 Git、文件枚举/读取、JSON/XML 解析、哈希与文件对比不属于重跑测试。

### 1.2 证据索引与可信度

以下“E 目录”统一为 `D:\study\cake\backend\target\phase8_2-evidence`；“R 目录”为 `D:\study\cake\backend\target\phase8_2-runtime\mysql-data`。单行 JSON 的位置均为第 1 行。

| 编号 | 现有证据 | 用途与限度 |
| --- | --- | --- |
| E01 | [Phase 8.2 报告](D:/study/cake/reports/PHASE_8_2_REPORT.md:164) | 偏差自述、测试与收尾记录；须以原始记录交叉核验 |
| E02 | [DatabaseTool.java](D:/study/cake/database/tools/DatabaseTool.java:33) | 环境取值、连接、空库守卫、setCatalog、顺序执行和异常退出 |
| E03 | [原约束脚本](D:/study/cake/database/constraints/03_data_constraints.sql:5) | 11 条 SQL 的完整来源 |
| E04 | [database-init.log](D:/study/cake/backend/target/phase8_2-evidence/database-init.log:1) | 三脚本完成和六表 74 列；没有逐句 SQL 时间/返回值 |
| E05 | [mysql-initialize.log](D:/study/cake/backend/target/phase8_2-evidence/mysql-initialize.log:1)、[mysql-console.log](D:/study/cake/backend/target/phase8_2-evidence/mysql-console.log:1) | MySQL 版本、初始化、PID、3319 就绪和正常关闭 |
| E06 | [runtime-processes.json](D:/study/cake/backend/target/phase8_2-evidence/runtime-processes.json:1)、[stopped-processes.json](D:/study/cake/backend/target/phase8_2-evidence/stopped-processes.json:1) | 数据目录、进程和收尾时监听/进程检查 |
| E07 | [Phase82Fixture.java](D:/study/cake/backend/target/phase8_2-evidence/Phase82Fixture.java:14) | 固定目标连接、计数/SHOW CREATE、清理和关库的生成路径 |
| E08 | [database-before.json](D:/study/cake/backend/target/phase8_2-evidence/database-before.json:1)、[database-after-tests.json](D:/study/cake/backend/target/phase8_2-evidence/database-after-tests.json:1)、[database-final.json](D:/study/cake/backend/target/phase8_2-evidence/database-final.json:1) | 初始化后的结构与数据观测；不是初始化之前的快照 |
| E09 | [browser-final-fixture-cleanup.json](D:/study/cake/backend/target/phase8_2-evidence/browser-final-fixture-cleanup.json:1)、[mysql-shutdown.log](D:/study/cake/backend/target/phase8_2-evidence/mysql-shutdown.log:1) | 精确清理行数和关库成功分支输出 |
| E10 | [protected-before.json](D:/study/cake/backend/target/phase8_2-evidence/protected-before.json:1)、[protected-after.json](D:/study/cake/backend/target/phase8_2-evidence/protected-after.json:1) | 原脚本、原件和历史文件保护记录 |
| E11 | [原始会话 JSONL](C:/Users/xiaochao/.codex/sessions/2026/12/08/rollout-2026-12-08T23-05-05-01a2562f-d835-7ff1-988b-0bdec3c4cc4f.jsonl:133) | 实际调用参数、进程环境、时间、退出结果；下文以 S:L行号定位，不复制凭据 |
| E12 | [索引约束设计](D:/study/cake/docs/database/INDEX_AND_CONSTRAINTS.md:9)、[Phase 2 报告](D:/study/cake/reports/PHASE_2_REPORT.md:42) | 既有设计对照，不能替代 Phase 8.2 运行证据 |
| E13 | [需求基线](D:/study/cake/docs/requirements/REQUIREMENTS_BASELINE.md:1814)、[追踪矩阵](D:/study/cake/docs/requirements/TRACEABILITY_MATRIX.md:914)、[Phase 8.1 提案](D:/study/cake/reports/PHASE_8_1_PROPOSAL.md:146) | 两项未决业务事项 |
| E14 | [正式阶段计划](D:/study/cake/docs/plan/PHASE_PLAN.md:147)、[Phase 8 专项报告](D:/study/cake/reports/PHASE_8_REPORT.md:9) | 专项授权与原计划编号的区别 |

S 的原始记录含敏感上下文，仅在本机只读核查；本报告只引用脱敏的目标、语句类别和执行结果，不复制数据库口令、测试口令或令牌。会话包装的 `readOnlyHint` 不是行为认定依据，审计以真实命令及结果为准。

## 2. 11 条 ALTER TABLE 完整清单

全部来自 E03。下面每行结果的“成功”均为 **证据推定成功：DatabaseTool 顺序执行无逐句异常捕获、整脚本完成、进程 exit 0，且后续 SHOW CREATE 存在相应约束**；没有独立逐句服务器返回记录。所有语句的具体执行时刻均无法验证，只能定位到第 3 节成功调用的共同时间窗口。

| 编号 | 源文件起始行 | 对象与新增内容 | 执行结果/重复情况 |
| --- | --- | --- | --- |
| SQL-01 | L5 | cake_merchant：1 FK | 推定成功；未发现重复实际执行 |
| SQL-02 | L8 | cake_category：1 FK | 推定成功；未发现重复实际执行 |
| SQL-03 | L11 | cake_product：2 FK，含同店复合 FK | 推定成功；未发现重复实际执行 |
| SQL-04 | L17 | cake_order：2 FK | 推定成功；未发现重复实际执行 |
| SQL-05 | L22 | cake_order_item：2 FK | 推定成功；未发现重复实际执行 |
| SQL-06 | L28 | sys_user：6 ENFORCED CHECK | 推定成功；未发现重复实际执行 |
| SQL-07 | L36 | cake_merchant：3 ENFORCED CHECK | 推定成功；未发现重复实际执行 |
| SQL-08 | L41 | cake_category：3 ENFORCED CHECK | 推定成功；未发现重复实际执行 |
| SQL-09 | L46 | cake_product：4 ENFORCED CHECK | 推定成功；未发现重复实际执行 |
| SQL-10 | L52 | cake_order：9 ENFORCED CHECK | 推定成功；未发现重复实际执行 |
| SQL-11 | L108 | cake_order_item：4 ENFORCED CHECK | 推定成功；未发现重复实际执行 |

合计 8 个 FK、29 个 CHECK。以下为源文件完整展示，包括源注释；仅供审计阅读，本轮没有执行。

```sql
-- 仅在01建表、02索引成功后首次执行。目标MySQL 8.0.19；CHECK均显式ENFORCED。
-- 外键全部RESTRICT；不使用触发器/存储过程，不添加字段。
-- CHECK只保证单行当前形状；跨行总额、明细数量、角色归属、历史不可改写及状态流转须后续Service事务保障。

ALTER TABLE cake_merchant
    ADD CONSTRAINT fk_merchant_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE cake_category
    ADD CONSTRAINT fk_category_merchant FOREIGN KEY (merchant_id) REFERENCES cake_merchant (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE cake_product
    ADD CONSTRAINT fk_product_merchant FOREIGN KEY (merchant_id) REFERENCES cake_merchant (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    ADD CONSTRAINT fk_product_category_merchant FOREIGN KEY (category_id, merchant_id)
        REFERENCES cake_category (id, merchant_id) ON DELETE RESTRICT ON UPDATE RESTRICT;
-- InnoDB会为复合外键自动创建(category_id,merchant_id)支持索引；这是必要物理索引，非新增业务字段或查询索引。
ALTER TABLE cake_order
    ADD CONSTRAINT fk_order_merchant FOREIGN KEY (merchant_id) REFERENCES cake_merchant (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    ADD CONSTRAINT fk_order_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE cake_order_item
    ADD CONSTRAINT fk_item_order FOREIGN KEY (order_id) REFERENCES cake_order (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    ADD CONSTRAINT fk_item_product FOREIGN KEY (product_id) REFERENCES cake_product (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE sys_user
    ADD CONSTRAINT ck_user_role CHECK (CAST(role AS BINARY) IN ('ADMIN', 'MERCHANT', 'CUSTOMER')) ENFORCED,
    ADD CONSTRAINT ck_user_status CHECK (status IN (0, 1)) ENFORCED,
    ADD CONSTRAINT ck_user_token_version CHECK (token_version >= 0) ENFORCED,
    ADD CONSTRAINT ck_user_login_fail_count CHECK (login_fail_count BETWEEN 0 AND 5) ENFORCED,
    ADD CONSTRAINT ck_user_text CHECK (CHAR_LENGTH(TRIM(username)) BETWEEN 1 AND 20 AND CHAR_LENGTH(TRIM(nickname)) BETWEEN 1 AND 30) ENFORCED,
    ADD CONSTRAINT ck_user_phone CHECK (CHAR_LENGTH(phone) = 11 AND REGEXP_LIKE(phone, '^1[3-9][0-9]{9}$', 'c')) ENFORCED;

ALTER TABLE cake_merchant
    ADD CONSTRAINT ck_merchant_status CHECK (status IN (0, 1)) ENFORCED,
    ADD CONSTRAINT ck_merchant_text CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 60 AND CHAR_LENGTH(TRIM(address)) BETWEEN 1 AND 120) ENFORCED,
    ADD CONSTRAINT ck_merchant_phone CHECK (CHAR_LENGTH(phone) = 11 AND REGEXP_LIKE(phone, '^1[3-9][0-9]{9}$', 'c')) ENFORCED;

ALTER TABLE cake_category
    ADD CONSTRAINT ck_category_status CHECK (status IN (0, 1)) ENFORCED,
    ADD CONSTRAINT ck_category_sort CHECK (sort >= 0) ENFORCED,
    ADD CONSTRAINT ck_category_name CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 30) ENFORCED;

ALTER TABLE cake_product
    ADD CONSTRAINT ck_product_price CHECK (price > 0) ENFORCED,
    ADD CONSTRAINT ck_product_stock CHECK (stock BETWEEN 0 AND 2147483647) ENFORCED,
    ADD CONSTRAINT ck_product_status CHECK (status IN (0, 1)) ENFORCED,
    ADD CONSTRAINT ck_product_text CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 60 AND CHAR_LENGTH(TRIM(spec)) BETWEEN 1 AND 30) ENFORCED;

ALTER TABLE cake_order
    ADD CONSTRAINT ck_order_amount CHECK (total_amount > 0) ENFORCED,
    ADD CONSTRAINT ck_order_status CHECK (status IN (0, 1, 2, 3, 4, 5, 6, 7)) ENFORCED,
    ADD CONSTRAINT ck_order_type CHECK (order_type IN (1, 2)) ENFORCED,
    ADD CONSTRAINT ck_order_text CHECK (CHAR_LENGTH(TRIM(merchant_name)) BETWEEN 1 AND 60 AND CHAR_LENGTH(TRIM(order_no)) BETWEEN 1 AND 32 AND CHAR_LENGTH(TRIM(receiver)) BETWEEN 1 AND 30) ENFORCED,
    ADD CONSTRAINT ck_order_phone CHECK (CHAR_LENGTH(phone) = 11 AND REGEXP_LIKE(phone, '^1[3-9][0-9]{9}$', 'c')) ENFORCED,
    ADD CONSTRAINT ck_order_address CHECK (
        (order_type = 1 AND address IS NOT NULL AND CHAR_LENGTH(TRIM(address)) BETWEEN 1 AND 120)
        OR (order_type = 2 AND address IS NULL)
    ) ENFORCED,
    ADD CONSTRAINT ck_order_expire CHECK (expire_time = DATE_ADD(create_time, INTERVAL 30 MINUTE)) ENFORCED,
    -- 每个分支均显式判断NULL，避免CHECK把UNKNOWN视为可接受。
    -- 已取消可来自未付款、待接单、待制作；保留已发生支付及接单，不允许制作后取消。
    ADD CONSTRAINT ck_order_state_events CHECK (
        (status = 0 AND pay_time IS NULL AND accept_time IS NULL AND start_time IS NULL
            AND delivery_time IS NULL AND ready_time IS NULL AND complete_time IS NULL
            AND cancel_time IS NULL AND cancel_reason IS NULL)
        OR (status = 7 AND pay_time IS NOT NULL AND accept_time IS NULL AND start_time IS NULL
            AND delivery_time IS NULL AND ready_time IS NULL AND complete_time IS NULL
            AND cancel_time IS NULL AND cancel_reason IS NULL)
        OR (status = 1 AND pay_time IS NOT NULL AND accept_time IS NOT NULL AND start_time IS NULL
            AND delivery_time IS NULL AND ready_time IS NULL AND complete_time IS NULL
            AND cancel_time IS NULL AND cancel_reason IS NULL)
        OR (status = 5 AND pay_time IS NOT NULL AND accept_time IS NOT NULL AND start_time IS NOT NULL
            AND delivery_time IS NULL AND ready_time IS NULL AND complete_time IS NULL
            AND cancel_time IS NULL AND cancel_reason IS NULL)
        OR (status = 2 AND order_type = 1 AND pay_time IS NOT NULL AND accept_time IS NOT NULL
            AND start_time IS NOT NULL AND delivery_time IS NOT NULL AND ready_time IS NULL
            AND complete_time IS NULL AND cancel_time IS NULL AND cancel_reason IS NULL)
        OR (status = 6 AND order_type = 2 AND pay_time IS NOT NULL AND accept_time IS NOT NULL
            AND start_time IS NOT NULL AND ready_time IS NOT NULL AND delivery_time IS NULL
            AND complete_time IS NULL AND cancel_time IS NULL AND cancel_reason IS NULL)
        OR (status = 3 AND pay_time IS NOT NULL AND accept_time IS NOT NULL AND start_time IS NOT NULL
            AND complete_time IS NOT NULL AND cancel_time IS NULL AND cancel_reason IS NULL
            AND ((order_type = 1 AND delivery_time IS NOT NULL AND ready_time IS NULL)
                OR (order_type = 2 AND ready_time IS NOT NULL AND delivery_time IS NULL)))
        OR (status = 4 AND cancel_time IS NOT NULL AND cancel_reason IS NOT NULL
            AND CHAR_LENGTH(TRIM(cancel_reason)) BETWEEN 1 AND 200
            AND start_time IS NULL AND delivery_time IS NULL AND ready_time IS NULL AND complete_time IS NULL
            AND (accept_time IS NULL OR pay_time IS NOT NULL))
    ) ENFORCED,
    -- 仅比较已经发生的事件；expire_time只限制付款，不限制接单/制作/完成/取消。
    ADD CONSTRAINT ck_order_event_times CHECK (
        (pay_time IS NULL OR (pay_time >= create_time AND pay_time < expire_time))
        AND (accept_time IS NULL OR (pay_time IS NOT NULL AND accept_time >= pay_time))
        AND (start_time IS NULL OR (accept_time IS NOT NULL AND start_time >= accept_time))
        AND (delivery_time IS NULL OR (start_time IS NOT NULL AND delivery_time >= start_time))
        AND (ready_time IS NULL OR (start_time IS NOT NULL AND ready_time >= start_time))
        AND (complete_time IS NULL OR
            (order_type = 1 AND delivery_time IS NOT NULL AND complete_time >= delivery_time)
            OR (order_type = 2 AND ready_time IS NOT NULL AND complete_time >= ready_time))
        AND (cancel_time IS NULL OR (cancel_time >= create_time
            AND (pay_time IS NULL OR cancel_time >= pay_time)
            AND (accept_time IS NULL OR cancel_time >= accept_time)))
    ) ENFORCED;

ALTER TABLE cake_order_item
    ADD CONSTRAINT ck_item_price CHECK (price > 0) ENFORCED,
    ADD CONSTRAINT ck_item_quantity CHECK (quantity BETWEEN 1 AND 99) ENFORCED,
    ADD CONSTRAINT ck_item_subtotal CHECK (subtotal > 0 AND subtotal = price * quantity) ENFORCED,
    ADD CONSTRAINT ck_item_snapshot CHECK (CHAR_LENGTH(TRIM(product_name)) BETWEEN 1 AND 60 AND CHAR_LENGTH(TRIM(product_spec)) BETWEEN 1 AND 30) ENFORCED;
```

11 条语句及其 REFERENCES 都没有显式跨 schema 限定名；作用域由初始化连接的 `setCatalog(schema)` 决定。均为 ADD CONSTRAINT，没有 MODIFY/CHANGE/DROP COLUMN、字段改型、删除/替换约束或修改业务数据的语句。

## 3. SQL 来源及执行记录

### 3.1 实际流程与时间

下列显示时间均为北京时间；S 中 ISO 时间带 Z，为 UTC，已加 8 小时。不能把文件最后写入时间冒充逐句执行时间。

| 时间（2026-12-08） | 原始位置 | 已核实行为及结果 |
| --- | --- | --- |
| 23:22:41.454 | S:L125 | 首次准备调用因 node:process 导入不允许失败；没有进入 mysqld 初始化调用 |
| 23:22:57.186—23:23:01.873 | S:L133；mysql-initialize.log:L1 | 确认新数据目录为空，以 --no-defaults、--initialize-insecure 初始化；exit 0 |
| 23:23:43.134—23:23:44.845 | S:L152 | 启动独立 mysqld；首次 bootstrap 连接过早遭 Connection refused；随后首次 DatabaseTool init 认证失败，SQLState=28000/vendorCode=1045，exit 1 |
| 23:23:43.891546 | mysql-console.log:L3 | 新实例 ready for connections，port 3319，服务 PID 37028 |
| **23:23:53.687—23:23:58.167** | **S:L157、L159** | 确认就绪后重试 bootstrap exit 0；随后 DatabaseTool init exit 0，三脚本完成。此为包含 bootstrap 与 init 的整体调用窗口 |
| 23:25:22 左右 | S:L193、L196 | 用固定目标 helper 采集初始化后六表空数据和结构基线 |
| 23:28:30.416—23:28:30.427 | S:L356 | 将后续测试的 DB_NAME 改为 cake_order_system，满足其与 DB_TEST_NAME 不同的守卫；不是再次初始化 |
| 23:52:16.264—23:52:21.957 | S:L943、L945 | 精确清理最终夹具、采集 final、执行隔离实例 SHUTDOWN exit 0 |
| 23:53:19.570—23:53:20.315 | S:L962、L965 | 当时端口和自持进程检查为 0 |

首次 DatabaseTool 失败发生在输出 Connected 之前，即取得有效 JDBC 连接之前；E02 的建库/建表/索引/约束代码均在连接及 Connected 输出之后。因此这次失败不构成第二轮 11 条 ALTER TABLE。不能把它写成“没有尝试连接”。

成功 init 位于真实 MySQL 测试前的环境准备流程，并非某个单元测试体内执行。其后先有被名称守卫拒绝的定向测试，再有成功定向、完整 test、package、前端及真实浏览器验证；这些测试/构建历史没有在本轮重跑。

### 3.2 成功结果如何确认

E02:L101 按 schema → indexes → constraints 顺序执行；L105 逐条 `statement.execute`；没有逐句 catch 后继续的逻辑；L108 仅在一个文件全部语句执行完后输出 Executed；L110 再验证六表与 74 列。E04:L2/L3/L4 分别记录三个文件完成，L5 记录初始化完成；S:L159 给出进程 code 0。E08 保存相应 FK/CHECK。

因此可以重建本轮成功初始化中每条语句均未导致 JDBC 抛错并形成预期约束，但 **不能提供逐句原始返回码、耗时、警告或 SQL 线程 ID**。表中未发现重复指现有记录中仅一轮实际成功执行，不是完整 SQL 审计意义的绝对排重。

### 3.3 其他 DDL / 管理操作

不能把这次初始化描述为“只执行了 11 条 ALTER TABLE”。现有路径还明确包含：

| 操作 | 来源/结果 | 影响范围与说明 |
| --- | --- | --- |
| 1 条 CREATE DATABASE IF NOT EXISTS | E02:L98；S:L159 成功路径 | 新隔离实例中的 cake_order_system_phase8_2_test，utf8mb4/utf8mb4_0900_as_cs |
| 6 条 CREATE TABLE | [原建表脚本](D:/study/cake/database/schema/01_create_tables.sql:8)；E04:L2 | 原六表，共 74 列，原 PK/UK 定义 |
| 14 条 CREATE INDEX | [原索引脚本](D:/study/cake/database/indexes/02_create_indexes.sql:3)；E04:L3 | 原普通索引，不是 Phase 8.2 新增设计 |
| 11 条 ALTER TABLE | E03；E04:L4 | 本次偏差清单 |
| 1 条 ALTER USER 账号设置 | Phase82Bootstrap.java:L1；mysql-bootstrap.log:L1；S:L159 bootstrapCode=0 | 固定连接 127.0.0.1:3319/，为新实例 root@localhost 设置进程内临时口令；不是业务表字段变更，口令不录入报告 |
| mysqld --initialize-insecure | E05；S:L133 | 创建该新实例的系统元数据/系统账号；不把系统初始化内部操作伪计为 11 条业务 ALTER |

可重建的业务 schema 初始化为 1+6+14+11，共 32 条 DDL，另有 1 条账号管理语句；不是 32 条全都另属已确认违规项，是否在当轮授权中允许应由负责人结合原授权审核。11 条 ALTER 的禁令偏差已明确。现有静态代码与实际调用检索没有发现这条成功初始化路径另执行 DROP/TRUNCATE/RENAME、触发器/过程/事件 DDL。

**未能排除其他未记录 DDL：** R/mysql/general_log.CSV 和 slow_log.CSV 均为 0 字节；启动参数 --skip-log-bin，目录未见 binlog。没有可用逐句服务器 SQL 全量日志，不能宣称“历史绝无其他 DDL”。本次没有启用日志或读取原始数据库页来补证。

## 4. 实际数据库连接目标

| 流程 | 实际目标/配置依据 | 是否使用开发库 |
| --- | --- | --- |
| 成功 DatabaseTool init | S:L133 建立 testEnv：DB_HOST=127.0.0.1、DB_PORT=3319、DB_NAME=DB_TEST_NAME=cake_order_system_phase8_2_test；run 的默认 env=testEnv；S:L159 使用同一 run。E02:L60 先连接实例根，再 L100 setCatalog(DB_NAME) | 否 |
| 临时 root bootstrap | helper 硬编码 jdbc:mysql://127.0.0.1:3319/；账号操作作用于这个新实例 | 否 |
| 后续 MySQL 测试 | S:L356 仅令 DB_NAME=cake_order_system 作名称隔离对照；[mysql-test 配置](D:/study/cake/backend/src/test/resources/application-mysql-test.yml:3) 实际 datasource 使用 DB_TEST_NAME，主机/端口仍由 testEnv 提供 | 否；DB_NAME 字面出现不代表连接了该库 |
| 浏览器用后端 | S:L447、L658：appEnv={...testEnv, DB_NAME:testEnv.DB_TEST_NAME, SERVER_PORT:8080, SERVER_ADDRESS:127.0.0.1}，使 dev profile 也连接隔离 schema | 否 |
| 数据快照/夹具/清理/关库 | E07:L14 的环境守卫；L16 固定 jdbc:mysql://127.0.0.1:3319/cake_order_system_phase8_2_test | 否 |

测试还检查 schema 名以 _test 结尾且与 DB_NAME 不同，并在测试准备阶段断言 SELECT DATABASE() 等于 DB_TEST_NAME，例如 [MerchantOrderHttpMySqlTests](D:/study/cake/backend/src/test/java/com/cake/platform/order/MerchantOrderHttpMySqlTests.java:94)。名称守卫自身不能证明主机隔离，需结合上表实际参数。

数据库实例属于本项目本轮生成目录：`D:\study\cake\backend\target\phase8_2-runtime\mysql-data`。可执行程序为 `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe`，版本 8.0.19；复用同一程序文件不等于复用正常开发实例。该目录不是 3306 原实例的已证实数据目录，原实例目录本轮没有调查或连接。

## 5. 数据库隔离性证据

隔离判断同时使用以下证据，未只看库名：

1. S:L125 准备新路径并拒绝既存数据目录；该调用未完成数据库初始化。S:L133 实际初始化前再次断言目录内容为空，随后初始化成功。
2. S:L152 的实际启动参数含 --no-defaults、独立 --datadir、--port=3319、--bind-address=127.0.0.1、--mysqlx=0、--skip-log-bin、--console。没有加载默认服务配置；该命令不指定复制源。
3. mysql-console.log 对应服务 PID 37028，端口 3319；runtime-processes.json 将同一 PID、端口与独立目录关联。consolePid 14064 与 serverPid 37028 分列，不能混为一个 PID。
4. 成功初始化的实际环境仍是隔离 DB_NAME；第一次改为 cake_order_system 在初始化之后约 4 分钟，仅用于测试名称守卫。浏览器 appEnv 又显式将实际库设回 DB_TEST_NAME。
5. setCatalog 之后的三份 SQL 不包含跨库目标、USE 其他库或跨 schema 外键。
6. 当前保留目录只有该测试业务库及 mysql/performance_schema/sys 等系统目录，没有 cake_order_system 业务目录；这是辅助证据，不单独证明未连接别的实例。

**结论：就已重建的 11 条 ALTER，证据充分支持 A。** 没有相反证据支持 C。B 不作为这 11 条已闭合执行目标的总分类；第 12 节列出的全局历史、逐句日志等问题仍属于证据不足，不因选择 A 被关闭。

## 6. 对原开发库、其他组员库和正式库的影响分析

| 问题 | 审计结果 |
| --- | --- |
| 这 11 条 ALTER 是否作用于 cake_order_system | 否；成功 init 的实际 catalog 是新隔离库，连接实例是独立 3319 |
| Phase 8.2 这条测试流程是否访问原开发库 | 现有实际配置/调用链表明没有；后续 DB_NAME 对照值不参与 mysql-test 实际目标选择 |
| 是否修改原有开发表结构/业务数据 | 未发现由这 11 条及该测试流程造成的修改；其目标被证实隔离 |
| 是否访问其他组员数据库 | 本次可重建流程无这类目标或访问证据；他人实例的完整审计日志未取得，不作全历史保证 |
| 是否访问正式数据库 | 本次可重建流程无正式连接目标、凭据注入或访问证据；未取得正式库前后快照，不声称完成正式库全量完整性鉴证 |
| 是否发现由本次偏差造成原开发库或正式数据库受到影响的证据（C 类） | 没有。C 类以受到影响为判断标准，不以出现数据损坏为门槛；也不能从命令名 ALTER TABLE 直接推断正式数据损坏 |

**必须单列的后续操作：** S:L1016 的 2026-12-09 用户消息另行要求向项目数据库直接增加测试数据，S:L1050 提供了本机开发连接信息。S:L1060 在内存配置 `127.0.0.1:3306/cake_order_system`，S:L1114、L1132 已实际读取开发库，S:L1234（北京时间 15:16:59.799）记录追加测试数据命令 code 0；后续另一次原项目 SQL 演示数据流程 S:L1412（15:32:48.222）亦 code 0。

这些是 Phase 8.2 于 12 月 8 日收尾之后、经另行授权的数据任务，**说明原开发库后来确被访问并写入过数据**。它们不应倒算成 12 月 8 日 11 条 ALTER 的目标，也不能因本次分类 A 被宣称为从未发生。本报告不审计该后续批次的全部数据正确性、授权符合性或所有 DDL；没有对其重新查询。现有 [后续数据回执](D:/study/cake/backend/target/local-test-data-20261209/receipt.json:1) 仅作时间范围辅助定位，不复制账号信息。

## 7. 对六张表结构的影响分析

### 7.1 逐表实际作用

| 表 | 11 条 ALTER 新增的约束 | 字段/索引影响 |
| --- | --- | --- |
| sys_user | 6 CHECK：角色、状态、token_version、登录失败次数、文本、手机号 | 不改字段类型/默认值/空值定义；无新增 FK |
| cake_merchant | user_id→sys_user FK；3 CHECK：状态、文本、手机号 | 既有 user_id 唯一键支持 FK；无级联删除/更新 |
| cake_category | merchant_id→cake_merchant FK；3 CHECK：状态、sort、名称 | 使用既有以 merchant_id 开头的索引 |
| cake_product | merchant_id FK；(category_id,merchant_id)→cake_category(id,merchant_id) 复合 FK；4 CHECK：价格、库存、状态、文本 | 自动形成复合 FK 支持索引，快照名为 fk_product_category_merchant(category_id,merchant_id)；stock 仍为 signed INT，CHECK 0～2147483647 |
| cake_order | merchant_id、user_id 两 FK；9 CHECK：金额、状态、类型、文本、手机号、地址、截止等式、状态事件矩阵、时间链 | 使用既有索引；不改生命周期字段或截止字段定义 |
| cake_order_item | order_id、product_id 两 FK；4 CHECK：单价、数量、小计等式、快照文本 | 既有 UK/普通索引支持 FK；quantity 仍限定 1～99 |

8 个外键全部为 ON DELETE RESTRICT / ON UPDATE RESTRICT，无 CASCADE 或 SET NULL。11 条语句共新增 29 个显式 ENFORCED CHECK；没有关闭 CHECK、删约束、放宽库存边界或转成 BIGINT。所有新增对象属于新隔离表的初始化结构；不能写成“本轮没有改变任何表结构”。

### 7.2 与既有设计一致性

原建表脚本开头已设计为“PK/UK 建表 → 普通索引 → FK/CHECK”；复合被引用键 uk_category_id_merchant 已在原建表定义中。E03:L16 和 E12 早已记录商品复合 FK 必要支持索引。原 Phase 2 设计/验收结构为 **6 PK + 9 UK + 14 普通索引 + 1 FK 支持索引，共 30 索引，8 FK、29 CHECK、74 列**。

三份 SQL 的只读 Git 历史均追溯到初始提交 da5f7bd（2026-11-26T13:13:25+08:00）；从该提交到 HEAD、从 HEAD 到工作区的指定 SQL diff 均为空、exit 0。当前文件 SHA-256：

| 文件 | SHA-256 |
| --- | --- |
| database/schema/01_create_tables.sql | CC558299FEBB3EBA315B095CB8D31115FEBFEA0D62001C01CA2C26E5E44B3902 |
| database/indexes/02_create_indexes.sql | 0B5706A06C8557180897E37224F348379A36EE8D2718D022CD9C28EB93544667 |
| database/constraints/03_data_constraints.sql | 5563BC46675E81B01DE4FF9CD9FBCD52AB8D83487670591011692BBF4F6FD6E4 |

这些与 Phase 8 报告保存值及保护记录一致。可以确认是沿用既有初始化设计，没有发现 Phase 8.2 额外设计的字段/约束变更；**设计一致不能使禁止执行的命令变为获授权。**

### 7.3 初始化后结构保持的证据限度

五份 database-*.json 的六表定义本轮只读解析对比相同，schemaSha256 均为：

`61d3891e3ce9c36ebd973e536ebdd1ce1a9805112cc5b97618da9abe8ebf121d`

快照中可见 74 列、8 FK、29 CHECK，以及上述商品支持索引。E07:L41 在 SHOW CREATE TABLE 输出中删除表级 AUTO_INCREMENT 数值，再由 L44 对六表定义 JSON 求哈希。该指纹只能证明初始化后几个观测点的归一化定义相同，不能证明初始化没有 DDL、期间绝无改后复原或自增计数未变。DDL 的隐式提交也不能被后续测试事务回滚概括为“结构变更已回滚”。

另发现快照 JSON 中中文 COMMENT 含替换字符（final 文件含 726 个 U+FFFD）。现有记录不足以区分采集/输出解码损失和实例中注释实际编码，故不据此断言字段注释损坏，也不以这些快照保证中文注释逐字等同原 SQL；ASCII 字段类型/约束可读，原 SQL 源文件受保护。本次没有连接实例补查。

## 8. 对业务数据的影响分析

11 条 ALTER 均为 ADD CONSTRAINT，不是 INSERT/UPDATE/DELETE；在六张新空表上建立校验和引用限制，不会产生正常经营数据。之后测试确实在隔离库写入/变更/删除合成夹具，不能将“原业务数据未受影响”表述为“数据库从未写过数据”。

| 观测证据（E 目录，均为 L1） | sys_user | cake_merchant | cake_category | cake_product | cake_order | cake_order_item |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| database-before.json（初始化后） | 0 | 0 | 0 | 0 | 0 | 0 |
| database-before-final-regression.json | 0 | 0 | 0 | 0 | 0 | 0 |
| database-after-tests.json | 0 | 0 | 0 | 0 | 0 | 0 |
| database-before-browser-cleanup.json | 2 | 1 | 1 | 2 | 26 | 52 |
| browser-final-fixture-cleanup.json（删除数量） | 2 | 1 | 1 | 2 | 26 | 52 |
| database-final.json | **0** | **0** | **0** | **0** | **0** | **0** |

另有 browser-first-fixture-cleanup.json 记录前一批 2 用户/1 店/1 分类/2 商品/8 订单/16 明细的清理。E07 清理代码检查具名本轮商家、用户、商品 ID 及订单归属，没有使用 TRUNCATE 或无条件全表删除。S:L945 关联 final 生成、全零断言、schema 相同断言和后续关库 code 0。

**六表最终 0 行的既有证据链完整到 Phase 8.2 收尾观测点。** JSON 自身没有采集时间、连接地址、schema 或实例 UUID；归属通过固定 JDBC helper 及会话生成调用关联，不能单独拿 JSON 证明来源或保证此后从未变化。此结论不适用于第 6 节后来写入的 3306 开发库，也不是当前实时查询结果。

## 9. 测试实例停止状态

mysql-console.log 明确记录：

- 2026-12-08 23:52:21.908728：收到 root 发出的 SHUTDOWN。
- 23:52:21.918405：Normal shutdown。
- 23:52:22.234412：Shutdown complete，MySQL 8.0.19。

S:L945 保存 shutdown 命令 code 0；E07 的关库分支连接固定隔离目标；E06 列明 serverPid=37028、consolePid=14064。S:L965 的当时检查与 stopped-processes.json 一致：3319/8080/5173 ListenerCount=0，自持 PID 14064/37028/15648/27048/38272/34504 的 OwnedProcessCount=0。

**已证实 Phase 8.2 收尾时正常停止。2026-12-09 审计当下的实时状态未验证。** 本次依用户只读文件限制没有探测端口/进程，没有连接、重启、关库或删除目录。保留目录不代表服务仍在运行；后来启动的其他后端也不否定这次历史停止记录。

## 10. 自动取消长期容量不足问题

核对 E13、DEC-01、原 DOCX 相关正文/表格及既有源码，现状如下：

1. ORDER-06 原文规定 create_time+30 分钟为付款截止，达到截止即不得支付；正常扫描最多延后 60 秒，任务中断恢复须补扫；支付发现超时应先提交取消与回补再返回错误。依据：[原文转录](D:/study/cake/docs/requirements/REQUIREMENTS_BASELINE.md:347)。
2. DEC-01 批准任一商品容量不足则整笔取消失败回滚，保留全部状态和库存；有真实库存变动依据才可经 API-29 调整并重试。调整和取消分属两个事务，重试不保证成功。补充明确保留“自动路径长期容量失败的业务处置仍待确认”。
3. 当前 [OrderTimeoutService](D:/study/cake/backend/src/main/java/com/cake/platform/service/order/OrderTimeoutService.java:28) 按单独立调用，捕获单笔 RuntimeException，记 DEFERRED，下轮重试；[OrderTimeoutTask](D:/study/cake/backend/src/main/java/com/cake/platform/service/order/OrderTimeoutTask.java:18) 保留既有扫描方式。长期没有容量时，订单可能一直保持 status=0。
4. 既有测试 timeoutScanDefersOnlyOverflowingOrderAndCanRetryAfterLegalInventoryCorrection 验证失败单不变、其他单继续处理及真实合法调库后恢复；读取该测试不等于本轮重跑，也不能证明容量永久不足时最终必定取消。追踪矩阵 L920 同样保留长期处置待确认。

因此失败安全有技术证据，但 **长期容量不足与原超时及时性要求如何协调仍未闭环**。不能擅自采用丢弃回补、虚构损耗、截断库存、新状态、新错误码或改变扫描承诺。需负责人确认业务处置与验收边界，确认后另行授权实施。

## 11. REQ-Q04 问题

REQ-Q04 的具体歧义是：**同一支付请求同时达到付款截止，且店铺停用或商家账号禁用时，取消原因及最终错误码应采用哪个分支。**

[REQ-Q04 原记录](D:/study/cake/docs/requirements/REQUIREMENTS_BASELINE.md:1814) 对照 B066、PAY-01、API-25：超时对应 40908，店铺/商家不可用对应 40915；两者均要求先提交取消与全量回补，原文未指定并存优先级。待确认原因是需求缺少复合条件选择规则，不能由开发自行补定。

当前 [OrderService.pay](D:/study/cake/backend/src/main/java/com/cake/platform/service/order/OrderService.java:102) 先判数据库时间是否达到 expire_time，再判商家可用性，因此当前历史实现先返回 40908、取消原因 UNPAID_TIMEOUT；事务提交后再抛对应业务异常。Phase 7/8/8.2 报告都保留该历史实现，没有证据证明负责人最终批准此优先级。

**TC-22 不能代替这项决策。** 原始需求和转录 L1740 的 TC-22 是“截止点附近并发支付与超时取消，只一个分支成功”；它不是专门的“超时且停店同时成立时错误码优先级”验收。Phase 7 报告中的较宽概括不足以关闭 REQ-Q04。

本轮未改支付分支、错误码、取消原因或需求原文；需负责人明确认可当前选择或另定规则后另行授权。

## 12. 未能核实的证据与明确限制

| 未核实项 | 原因/不能据此作出的判断 |
| --- | --- |
| 11 条各自精确时间、线程、返回码、warnings、耗时 | 仅有批次成功日志和会话窗口，无逐句服务器日志；不能伪造 11 份独立回执 |
| 所有历史操作绝无其他未记录 DDL/重复 | general/slow CSV 为空、binlog 禁用；仅可重建现有调用，不能全局排除 |
| 原开发库、组员库、正式库的全量前后数据完整性 | 未取得其全量快照/审计日志；本轮禁止连接，不新采集 |
| 原 3306 实例的数据目录、正式库部署拓扑/所有权 | 现有证据未给出可靠对应；不能因同机或同程序路径猜测 |
| 数据快照独立的采集时间/地址/schema/UUID | JSON 本身未带这些元数据，只能与 helper 和会话链关联 |
| 中文 COMMENT 在数据库内实际编码 | 现有 JSON 有替换字符，无法从已损失文本反推原值 |
| 初始化前已有六表是否被改 | 本轮证据显示新目录新空 schema，不存在已有六表基线；初始化后指纹不能作初始化前证明 |
| 2026-12-09 审计当下临时实例实时状态 | 只读文件范围不含运行状态探测；只能证实历史正常关闭 |
| 后续授权开发库数据操作的完整正确性 | 明确属后续任务，本报告披露实际发生，不扩大为其专项审计 |
| 长期容量处置/REQ-Q04 最终批准或验收豁免 | 现有基线、矩阵和阶段报告仍标待确认，未找到关闭证据 |

当前原 DOCX《第5组+肖琳+蛋糕店订单管理系统需求说明书.docx》的相关正文/表格已只读核对，涉及 ORDER-06、B066、PAY-01、API-25、TC-21/22，与本报告引用转录一致；没有将旧 AGENTS 中不同文件名当作当前原件。初次普通哈希/ZIP 读取遇到 Word 占用，随后使用 FileAccess.Read + FileShare.ReadWrite/Delete 只读流读取成功，没有修改文件。原件 SHA-256 仍为 `6E2CA1BED2B6085A445C22BA8BFF1775FDC4E6D0C5EDD6B70FB8C1FE85B6DBE7`。

## 13. 风险分级

以下为本次审计建议等级，不代替负责人既有评级口径。

| 等级 | 风险 | 判断依据 |
| --- | --- | --- |
| 高：执行边界 | 明确禁止的 11 条 ALTER TABLE 实际执行 | 已证实；新库隔离和技术通过不能豁免，须负责人处置 |
| 中：证据可追溯 | 无逐句 SQL 日志、缺元数据及部分注释编码损失 | 不推翻已闭合的 11 条目标证据，但限制全历史/逐字结构保证 |
| 中：业务可恢复性 | 自动取消可能长期容量不足、与及时性承诺待协调 | DEC-01/追踪矩阵明确未决，安全回滚不等于最终取消 |
| 低至中：错误语义 | REQ-Q04 复合条件优先级未获最终确认 | 当前行为可读，业务决策仍缺闭环 |
| 低：本次已确认的直接数据影响 | 11 条目标为新空隔离库，收尾全零并停服 | 未发现原库/正式数据损坏证据；不是对整个历史的无限保证 |

不能把“高执行风险”误写成“已造成高等级正式数据损坏”，也不能把“直接数据影响低”写成“偏差可忽略”。

## 14. 建议的后续处理方式

1. **负责人先审查并书面决定是否接受本次偏差。** 审查对象应包括禁令事实、A 类限定结论、其他初始化 DDL/账号设置及证据缺口；保留原报告 PARTIAL 和原始证据，不事后改写授权。
2. 对长期容量不足处置与 REQ-Q04 作明确业务决定，并确定它们是商家专项最终验收阻断项、带保留事项，还是另立授权任务；不得由审计人员自行关闭。
3. 保留现有数据目录、日志、SQL、会话定位和快照。若日后需要额外取证，应另行明确取证范围与允许运行动作；本轮不通过重启/重初始化补证，不删除目录。
4. 将“执行前展开所有被调用脚本、逐条核对禁令、核对实际连接目标”作为后续负责人可审阅的流程改进。预置隔离结构也必须先取得相应 DDL 授权，不能以“沿用脚本”推定允许执行。
5. 后续证据生成可增加脱敏目标、时间、实例 UUID、逐句结果和可靠 UTF-8 输出；这些仅为建议，未在本轮实施。
6. 无需为“消除 ALTER 痕迹”回滚/重建/清理任何数据库。现有证据没有证明需要生产数据修复，本轮也无任何这类授权。

## 15. Phase 8 最终验收条件建议与本轮验证

### 15.1 两项遗留是否为强制验收范围

应分开“业务需求义务”和“本次获准工作范围”：

- 本次 Phase 8 商家订单管理与履约为另行授权专项；Phase 8 报告 L9/L11 明确它不同于正式计划 Phase 8 销售统计。不能以专项名称宣称统计模块已完成。
- 长期容量处置和 REQ-Q04 未列为 Phase 8.2 已批准新增开发任务，其 AC-01～20 也没有独立关闭这两项；本次只读审计更无实施权限。
- 但 ORDER-06 及时性/全量回补属于原强制业务要求；正式计划 L147/L154 将超时与停店并存语义、回补上界列为后续生命周期阶段前置，L162 要求正常扫描及时性证据。没有找到负责人最终批准两项剩余规则或豁免的证据，不能自行认定无关或已免验。

故不能笼统写“两项必须由本次审计立即开发完成”，也不能写“两项完全不影响验收”。**是否阻断当前商家专项验收、是否接受明确保留项，需负责人决定；完整生命周期要求尚不能因测试全过被宣布无条件满足。**

### 15.2 建议结论

既有后端 503、前端 250、真实 MySQL 227、Chrome 69、Edge 69 的通过记录属于技术证据，本轮未重跑；不以这些数字推翻执行禁令。Phase 8.2 原报告明确 PARTIAL，本次调查支持将本次 11 条目标归为 A，但没有权限接受偏差或关闭业务未决。

**建议保持 Phase 8 的现有 PARTIAL / 待负责人审核状态，不直接改为 PASS。** 具备提交负责人最终审查的技术与本次审计材料；尚缺负责人对偏差接受与遗留验收边界的决定。本报告不修改 PROJECT_STATUS、TODO、追踪矩阵或任何历史报告来代替其决定。

### 15.3 本轮只读校验与交付保护

实际进行了 Git status/branch/rev-parse/remote、指定 SQL 的 git log/diff、rg 检索、现有文件/JSON/XML 解析、哈希及快照比较。普通 Python 别名不可用后改用既有 PowerShell/.NET，只读处理完成，未安装运行时或依赖。原 DOCX 的占用通过共享只读流处理，未要求关闭 Word 或改变文件。

审计开始对现有项目文件留存内存哈希快照；其中原 DOCX 因占用改用共享只读流补充哈希。新增报告后复核结果：229 个原有文件内容未变、没有删除，分支/HEAD 未变，Git 状态仅增加本报告的未跟踪项。另核对了报告 11 条 SQL 转录、15 项内容覆盖及本地证据链接。未执行测试/构建，原因是本轮明确禁止且交付为只读审计报告。未检查当前数据库运行状态，原因是本轮仅允许既有文件与证据。

本轮交付仅本报告。完成后停止，等待负责人审核，不进入 Phase 9，不修改业务代码，不暂存、不提交、不推送、不合并。

### 附：本次读取的关键证据文件指纹

为便于负责人将本报告与当前本地证据对应，以下为本轮只读计算值；哈希只能标识当前文件，不能使普通日志变成不可篡改审计系统。

| E 目录文件 | SHA-256 |
| --- | --- |
| database-init.log | FD753C18D4E2C384A0A6ED75F75EEA89B30E9B18B53A284C97CBE7D3B3659A30 |
| mysql-console.log | 4CE910F9257A83E8A250540CB988CD3100CEFDD0F37E83BCF8D3C1941985E5BA |
| runtime-processes.json | 9683F0AD32AFE87C2F3A5EA472A8BDE7DEE4740FD5ED7493D07B0A28B2045DB0 |
| database-before.json | F65DA08FA1D54C9CDE84133AC67E1BDF7FEDAFE3132FE0C99EF019B36A0FD7EF |
| database-final.json | F65DA08FA1D54C9CDE84133AC67E1BDF7FEDAFE3132FE0C99EF019B36A0FD7EF |
| stopped-processes.json | 3E3FCBBF4C9459E85942E68FD57642CC147B0FA3359BCF16796B2262F9B36064 |
| Phase82Fixture.java | 4CF82006A3EDB94FE61969C515F0BDCC2F71EEA2B4E5FCE749823CF204B34696 |
| mysql-bootstrap.log | 7A80E53F6EF65A12142B4EEC5F3529A9D1387857247E141D17EFB5ACD40E1DDE |
