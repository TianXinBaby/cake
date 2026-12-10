package com.cake.platform.order;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.LocalDateTime;
import com.cake.platform.entity.OrderItemRecord;
import com.cake.platform.entity.OrderRecord;

final class AdminOrderTestData {
    private AdminOrderTestData() { }

    static final BigInteger ORDER_ID = new BigInteger("18446744073709551614");
    static final BigInteger MERCHANT_ID = BigInteger.valueOf(8);
    static final BigInteger USER_ID = new BigInteger("9223372036854775809");
    static final LocalDateTime CREATED = LocalDateTime.of(2026, 12, 1, 12, 0);

    static OrderRecord order(int status, int type) {
        return new OrderRecord(ORDER_ID, MERCHANT_ID, "下单时的商家名称", "exact-order-number", USER_ID,
                "internal-request-id", "internal-request-hash", new BigDecimal("130.50"), status, type,
                "顾客联系人", "13800138000", type == 1 ? "历史配送地址" : null, "订单备注", CREATED,
                CREATED.plusMinutes(30), CREATED.plusMinutes(1), CREATED.plusMinutes(2),
                CREATED.plusMinutes(3), CREATED.plusMinutes(4), CREATED.plusMinutes(5),
                CREATED.plusMinutes(6), CREATED.plusMinutes(7), "历史取消原因", CREATED.plusMinutes(8), 0, 0);
    }

    static OrderItemRecord item() {
        return new OrderItemRecord(BigInteger.valueOf(51), ORDER_ID, BigInteger.valueOf(17),
                "下单时蛋糕名称", "下单时规格", new BigDecimal("43.50"), 3, new BigDecimal("130.50"));
    }
}
