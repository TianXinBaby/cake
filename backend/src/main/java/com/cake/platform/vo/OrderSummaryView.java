package com.cake.platform.vo;

import java.time.LocalDateTime;
import java.util.List;
import com.cake.platform.entity.OrderRecord;

/** Customer OrderSummary (5.1.1); userId and line items are intentionally absent. */
public record OrderSummaryView(String id, String orderNo, String merchantId, String merchantName,
        int orderType, int status, String statusName, String totalAmount, String receiver, String phone,
        LocalDateTime createTime, LocalDateTime expireTime, LocalDateTime payTime, LocalDateTime acceptTime,
        LocalDateTime completeTime, LocalDateTime cancelTime, List<String> allowedActions) {
    public OrderSummaryView { allowedActions = List.copyOf(allowedActions); }

    public static OrderSummaryView from(OrderRecord row, List<String> actions) {
        return new OrderSummaryView(row.id().toString(), row.orderNo(), row.merchantId().toString(),
                row.merchantName(), row.orderType(), row.status(), OrderStatus.name(row.status()),
                row.totalAmount().setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString(),
                row.receiver(), row.phone(), row.createTime(), row.expireTime(), row.payTime(),
                row.acceptTime(), row.completeTime(), row.cancelTime(), actions);
    }
}
