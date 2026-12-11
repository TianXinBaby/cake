USE cake_order_system_phase2_test;
-- Phase 13 supplement final cleanup: only rows created by this round.
-- Order 337-339 + 345/346 were seeded fixtures; 340-344, 347-348 were created by real HTTP/browser flows.
START TRANSACTION;
DELETE FROM cake_order_item WHERE order_id BETWEEN 337 AND 348;
DELETE FROM cake_order WHERE id BETWEEN 337 AND 348;
DELETE FROM cake_product WHERE id IN (233,234);
DELETE FROM cake_category WHERE id = 9223372036854776306;
DELETE FROM cake_merchant WHERE id = 663;
DELETE FROM sys_user WHERE id IN (1626,1627,1628);
COMMIT;
