package com.cake.platform.vo;

import java.time.LocalDateTime;
import java.util.List;
import com.cake.platform.entity.OrderRecord;

/** Requirement OrderSummary for store operations; the customer response never exposes userId. */
public record MerchantOrderSummaryView(String id, String orderNo, String merchantId, String merchantName,
        String userId, int orderType, int status, String statusName, String totalAmount, String receiver, String phone,
        LocalDateTime createTime, LocalDateTime expireTime, LocalDateTime payTime, LocalDateTime acceptTime,
        LocalDateTime completeTime, LocalDateTime cancelTime, List<String> allowedActions) {
    public MerchantOrderSummaryView { allowedActions = List.copyOf(allowedActions); }

    public static MerchantOrderSummaryView from(OrderRecord row, List<String> actions) {
        return new MerchantOrderSummaryView(row.id().toString(), row.orderNo(), row.merchantId().toString(),
                row.merchantName(), row.userId().toString(), row.orderType(), row.status(), OrderStatus.name(row.status()),
                row.totalAmount().setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString(),
                row.receiver(), row.phone(), row.createTime(), row.expireTime(), row.payTime(),
                row.acceptTime(), row.completeTime(), row.cancelTime(), actions);
    }
}
