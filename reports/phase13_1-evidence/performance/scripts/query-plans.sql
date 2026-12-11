-- Phase 13.1 NFR-01 read-only query plan evidence (EXPLAIN only; no index/DDL change).
-- Target: isolated MySQL 8.0.19 @127.0.0.1:3319 / cake_order_system_phase13_1_perf with 10000 orders / 25000 items.
-- Each EXPLAIN mirrors the SQL shape used by the measured API (mapper annotations in README/OrderMapper).

SELECT '--- [1] API-42 admin orders page 1 (default): order page + count ---' AS section;
EXPLAIN SELECT o.id, o.merchant_id, o.merchant_name, o.order_no, o.user_id, o.total_amount, o.status,
       o.order_type, o.create_time, o.complete_time, m.status AS merchant_status, mu.status AS merchant_user_status
FROM cake_order o JOIN cake_merchant m ON m.id=o.merchant_id JOIN sys_user mu ON mu.id=m.user_id
ORDER BY o.create_time DESC, o.id DESC LIMIT 20 OFFSET 0;
EXPLAIN SELECT COUNT(*) FROM cake_order o WHERE 1=1;

SELECT '--- [2] API-07 merchant orders (merchant 920000001): page + count ---' AS section;
EXPLAIN SELECT o.id, o.merchant_id, o.order_no, o.status, o.create_time, m.status AS merchant_status
FROM cake_order o JOIN cake_merchant m ON m.id=o.merchant_id JOIN sys_user mu ON mu.id=m.user_id
WHERE o.merchant_id=920000001 ORDER BY o.create_time DESC, o.id DESC LIMIT 20 OFFSET 0;
EXPLAIN SELECT COUNT(*) FROM cake_order o WHERE o.merchant_id=920000001;

SELECT '--- [3] API-23 customer orders (user 910000004): page + count ---' AS section;
EXPLAIN SELECT o.id, o.merchant_id, o.order_no, o.status, o.create_time
FROM cake_order o JOIN cake_merchant m ON m.id=o.merchant_id JOIN sys_user mu ON mu.id=m.user_id
WHERE o.user_id=910000004 ORDER BY o.create_time DESC, o.id DESC LIMIT 20 OFFSET 0;
EXPLAIN SELECT COUNT(*) FROM cake_order o WHERE o.user_id=910000004;

SELECT '--- [4] API-09 merchant sales day granularity (status=3 / complete_time / merchant) ---' AS section;
EXPLAIN SELECT DATE_FORMAT(o.complete_time,'%Y-%m-%d') AS period, SUM(o.total_amount) AS sales_amount, COUNT(o.id) AS order_count
FROM cake_order o
WHERE o.status=3 AND o.complete_time >= '2025-12-15 00:00:00.000' AND o.complete_time < '2026-12-11 00:00:00.000'
  AND o.merchant_id=920000001
GROUP BY period ORDER BY period;

SELECT '--- [5] API-44 platform sales month granularity (status=3 / complete_time, no merchant) ---' AS section;
EXPLAIN SELECT DATE_FORMAT(o.complete_time,'%Y-%m') AS period, SUM(o.total_amount) AS sales_amount, COUNT(o.id) AS order_count
FROM cake_order o
WHERE o.status=3 AND o.complete_time >= '2026-01-01 00:00:00.000' AND o.complete_time < '2027-01-01 00:00:00.000'
GROUP BY period ORDER BY period;

SELECT '--- [6] API-32/45 hot products aggregate over completed items (window functions) ---' AS section;
EXPLAIN SELECT r.merchant_id, m.name AS merchant_name, r.product_id, r.product_name, r.product_spec,
       r.quantity, r.sales_amount
FROM (SELECT o.merchant_id, i.product_id, i.product_name, i.product_spec,
             SUM(i.quantity) OVER(PARTITION BY i.product_id) AS quantity,
             SUM(i.subtotal) OVER(PARTITION BY i.product_id) AS sales_amount,
             ROW_NUMBER() OVER(PARTITION BY i.product_id ORDER BY o.complete_time DESC, o.id DESC, i.id DESC) AS label_rank
      FROM cake_order o JOIN cake_order_item i ON i.order_id=o.id
      WHERE o.status=3 AND o.complete_time >= '2025-12-15 00:00:00.000' AND o.complete_time < '2026-12-11 00:00:00.000'
        AND o.merchant_id=920000001) r
JOIN cake_merchant m ON m.id=r.merchant_id WHERE r.label_rank=1
ORDER BY r.quantity DESC, r.sales_amount DESC, r.product_id ASC LIMIT 10;

SELECT '--- [7] API-04 merchant product list ---' AS section;
EXPLAIN SELECT p.id, p.merchant_id, p.category_id, p.name, p.spec, p.price, p.stock, p.status
FROM cake_product p WHERE p.merchant_id=920000001 ORDER BY p.id ASC LIMIT 20 OFFSET 0;
EXPLAIN SELECT COUNT(*) FROM cake_product p WHERE p.merchant_id=920000001;

SELECT '--- [8] order detail by id (API-24/27/43) ---' AS section;
EXPLAIN SELECT o.id, o.order_no, o.status, o.create_time FROM cake_order o WHERE o.id=950000001;
EXPLAIN SELECT id, order_id, product_id, product_name, product_spec, price, quantity, subtotal
FROM cake_order_item WHERE order_id=950000001 ORDER BY id;
