package com.cake.platform.vo;

import com.cake.platform.entity.OrderItemRecord;

/** Order-line snapshot returned by API-06/24/25/26. */
public record OrderItemView(String id, String productId, String productName, String productSpec,
                            String price, int quantity, String subtotal) {
    public static OrderItemView from(OrderItemRecord row) {
        return new OrderItemView(row.id().toString(), row.productId().toString(), row.productName(),
                row.productSpec(), row.price().setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString(),
                row.quantity(),
                row.subtotal().setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString());
    }
}
