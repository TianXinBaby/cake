package com.cake.platform.vo;

import java.time.LocalDateTime;
import java.util.List;
import com.cake.platform.entity.OrderRecord;

/** Store OrderDetail, including the owner and all original snapshots and event times. */
public record MerchantOrderDetailView(String id, String orderNo, String merchantId, String merchantName,
        String userId, int orderType, int status, String statusName, String totalAmount, String receiver, String phone,
        LocalDateTime createTime, LocalDateTime expireTime, LocalDateTime payTime, LocalDateTime acceptTime,
        LocalDateTime completeTime, LocalDateTime cancelTime, List<String> allowedActions,
        String address, String remark, LocalDateTime startTime, LocalDateTime deliveryTime,
        LocalDateTime readyTime, String cancelReason, LocalDateTime updateTime, List<OrderItemView> items) {
    public MerchantOrderDetailView {
        allowedActions = List.copyOf(allowedActions);
        items = List.copyOf(items);
    }

    public static MerchantOrderDetailView from(OrderRecord row, List<OrderItemView> items, List<String> actions) {
        return new MerchantOrderDetailView(row.id().toString(), row.orderNo(), row.merchantId().toString(),
                row.merchantName(), row.userId().toString(), row.orderType(), row.status(), OrderStatus.name(row.status()),
                row.totalAmount().setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString(),
                row.receiver(), row.phone(), row.createTime(), row.expireTime(), row.payTime(),
                row.acceptTime(), row.completeTime(), row.cancelTime(), actions, row.address(), row.remark(),
                row.startTime(), row.deliveryTime(), row.readyTime(), row.cancelReason(), row.updateTime(), items);
    }
}
