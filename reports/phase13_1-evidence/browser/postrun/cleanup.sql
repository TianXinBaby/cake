-- Phase 13.1 browser-runner fixture cleanup (task-4)
-- Target: 127.0.0.1:3319 / cake_order_system_phase13_1_test ONLY.
-- Deletes ONLY this run's self-created fixtures, by exact record ID, FK-safe order:
--   order_item -> order -> product -> category -> merchant -> user; then restores seed product stock.
-- NOT touched: seed rows (2 users / 1 merchant / 4 categories / 8 products) and any other member's data.
-- Note: attempt #1 (22:53:52) stopped at first DELETE with ERROR 1046 (no default DB) BEFORE any DML; no data changed. This attempt uses fully-qualified table names.
SET NAMES utf8mb4;
SELECT CONCAT('-- ', NOW(), ' CLEANUP begin');
START TRANSACTION;
DELETE FROM cake_order_system_phase13_1_test.cake_order_item WHERE id IN (69,70,71);
SELECT CONCAT('DEL|cake_order_item=', ROW_COUNT());
DELETE FROM cake_order_system_phase13_1_test.cake_order WHERE id IN (51,52,53) AND user_id IN (22,24);
SELECT CONCAT('DEL|cake_order=', ROW_COUNT());
DELETE FROM cake_order_system_phase13_1_test.cake_product WHERE id=44 AND merchant_id=5;
SELECT CONCAT('DEL|cake_product=', ROW_COUNT());
DELETE FROM cake_order_system_phase13_1_test.cake_category WHERE id=12 AND merchant_id=5;
SELECT CONCAT('DEL|cake_category=', ROW_COUNT());
DELETE FROM cake_order_system_phase13_1_test.cake_merchant WHERE id=5 AND user_id=23;
SELECT CONCAT('DEL|cake_merchant=', ROW_COUNT());
DELETE FROM cake_order_system_phase13_1_test.sys_user WHERE id IN (22,23,24) AND username IN ('13930000002','13931000001','13930000004');
SELECT CONCAT('DEL|sys_user=', ROW_COUNT());
-- restore seed product id=8 stock: 26 -> 28 (2 units deducted by this run's 2 deleted orders: 52,53)
UPDATE cake_order_system_phase13_1_test.cake_product SET stock=stock+2 WHERE id=8 AND merchant_id=1 AND status=1 AND stock=26;
SELECT CONCAT('RESTORE|cake_product.id=8.stock+2 rows=', ROW_COUNT());
COMMIT;
SELECT CONCAT('-- ', NOW(), ' CLEANUP committed');
SELECT CONCAT('AFTER|sys_user=',COUNT(*)) FROM cake_order_system_phase13_1_test.sys_user;
SELECT CONCAT('AFTER|cake_merchant=',COUNT(*)) FROM cake_order_system_phase13_1_test.cake_merchant;
SELECT CONCAT('AFTER|cake_category=',COUNT(*)) FROM cake_order_system_phase13_1_test.cake_category;
SELECT CONCAT('AFTER|cake_product=',COUNT(*)) FROM cake_order_system_phase13_1_test.cake_product;
SELECT CONCAT('AFTER|cake_order=',COUNT(*)) FROM cake_order_system_phase13_1_test.cake_order;
SELECT CONCAT('AFTER|cake_order_item=',COUNT(*)) FROM cake_order_system_phase13_1_test.cake_order_item;
SELECT '-- residual probe (must be empty) ----';
SELECT CONCAT('RESIDUAL|SYS_USER|',id,'|',username) FROM cake_order_system_phase13_1_test.sys_user WHERE id NOT IN (1,2);
SELECT CONCAT('RESIDUAL|MERCHANT|',id,'|',name) FROM cake_order_system_phase13_1_test.cake_merchant WHERE id<>1;
SELECT CONCAT('RESIDUAL|CATEGORY|',id,'|',name) FROM cake_order_system_phase13_1_test.cake_category WHERE merchant_id<>1;
SELECT CONCAT('RESIDUAL|PRODUCT|',id,'|',name) FROM cake_order_system_phase13_1_test.cake_product WHERE merchant_id<>1;
SELECT CONCAT('RESIDUAL|ORDER|',id) FROM cake_order_system_phase13_1_test.cake_order;
SELECT CONCAT('RESIDUAL|ITEM|',id) FROM cake_order_system_phase13_1_test.cake_order_item;
SELECT '-- final seed dump ----';
SELECT CONCAT('SYS_USER|',id,'|',username,'|',role,'|',status) FROM cake_order_system_phase13_1_test.sys_user ORDER BY id;
SELECT CONCAT('MERCHANT|',id,'|',user_id,'|',name,'|',status) FROM cake_order_system_phase13_1_test.cake_merchant ORDER BY id;
SELECT CONCAT('CATEGORY|',id,'|',merchant_id,'|',name,'|',sort) FROM cake_order_system_phase13_1_test.cake_category ORDER BY id;
SELECT CONCAT('PRODUCT|',id,'|',merchant_id,'|',category_id,'|',name,'|',status,'|',stock) FROM cake_order_system_phase13_1_test.cake_product ORDER BY id;