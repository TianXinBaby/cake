-- 删除 05_demo_seed.sql 建立的六个演示账号及其店铺、分类、商品、订单和明细。
-- 只按固定演示账号清理，不触碰其他账号或店铺；仅用于本地演示库。

SET NAMES utf8mb4;
START TRANSACTION;

DELETE oi FROM cake_order_item oi
JOIN cake_order o ON o.id = oi.order_id
WHERE o.user_id IN (
        SELECT id FROM sys_user WHERE username IN ('18100000002', '18100000003')
    )
    OR o.merchant_id IN (
        SELECT m.id FROM cake_merchant m
        JOIN sys_user u ON u.id = m.user_id
        WHERE u.username IN ('18100000004', '18100000005', '18100000006')
    );

DELETE o FROM cake_order o
WHERE o.user_id IN (
        SELECT id FROM sys_user WHERE username IN ('18100000002', '18100000003')
    )
    OR o.merchant_id IN (
        SELECT m.id FROM cake_merchant m
        JOIN sys_user u ON u.id = m.user_id
        WHERE u.username IN ('18100000004', '18100000005', '18100000006')
    );

DELETE p FROM cake_product p
JOIN cake_merchant m ON m.id = p.merchant_id
JOIN sys_user u ON u.id = m.user_id
WHERE u.username IN ('18100000004', '18100000005', '18100000006');

DELETE c FROM cake_category c
JOIN cake_merchant m ON m.id = c.merchant_id
JOIN sys_user u ON u.id = m.user_id
WHERE u.username IN ('18100000004', '18100000005', '18100000006');

DELETE m FROM cake_merchant m
JOIN sys_user u ON u.id = m.user_id
WHERE u.username IN ('18100000004', '18100000005', '18100000006');

DELETE FROM sys_user
WHERE username IN ('18100000001', '18100000002', '18100000003', '18100000004', '18100000005', '18100000006');

COMMIT;

SELECT (SELECT COUNT(*) FROM sys_user) AS remaining_users,
       (SELECT COUNT(*) FROM cake_merchant) AS remaining_merchants,
       (SELECT COUNT(*) FROM cake_category) AS remaining_categories,
       (SELECT COUNT(*) FROM cake_product) AS remaining_products,
       (SELECT COUNT(*) FROM cake_order) AS remaining_orders,
       (SELECT COUNT(*) FROM cake_order_item) AS remaining_order_items;
