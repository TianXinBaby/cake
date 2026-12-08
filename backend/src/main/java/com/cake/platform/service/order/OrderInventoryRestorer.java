package com.cake.platform.service.order;

import java.math.BigInteger;
import com.cake.platform.entity.RestockRecord;
import com.cake.platform.exception.BusinessException;
import com.cake.platform.exception.CommonErrorCode;
import com.cake.platform.mapper.OrderMapper;

/** Must run in the transaction that exclusively changed a locked order to cancelled. */
final class OrderInventoryRestorer {
    private OrderInventoryRestorer() { }

    static void restore(OrderMapper mapper, BigInteger orderId) {
        // The original snapshots and ascending product locks are shared by every cancellation path.
        for (RestockRecord item : mapper.restockItems(orderId)) {
            if (mapper.restock(item.productId(), item.quantity()) != 1) {
                throw new BusinessException(CommonErrorCode.INTERNAL_ERROR);
            }
        }
    }
}
