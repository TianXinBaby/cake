package com.cake.platform.vo;

import java.time.LocalDateTime;
import java.util.List;
import com.cake.platform.entity.OrderRecord;
import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Customer OrderDetail (5.1.1). requestId and replayed are present for creation/replay only; normal
 * detail reads omit the two nulls. requestHash is never exposed.
 */
public record OrderDetailView(String id, String orderNo, String merchantId, String merchantName,
        int orderType, int status, String statusName, String totalAmount, String receiver, String phone,
        LocalDateTime createTime, LocalDateTime expireTime, LocalDateTime payTime, LocalDateTime acceptTime,
        LocalDateTime completeTime, LocalDateTime cancelTime, List<String> allowedActions,
        String address, String remark, LocalDateTime startTime, LocalDateTime deliveryTime,
        LocalDateTime readyTime, String cancelReason, LocalDateTime updateTime, List<OrderItemView> items,
        @JsonInclude(JsonInclude.Include.NON_NULL) String requestId,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean replayed) {
    public OrderDetailView {
        allowedActions = List.copyOf(allowedActions);
        items = List.copyOf(items);
    }

    public static OrderDetailView from(OrderRecord row, List<OrderItemView> items, List<String> actions,
                                       String requestId, Boolean replayed) {
        return new OrderDetailView(row.id().toString(), row.orderNo(), row.merchantId().toString(),
                row.merchantName(), row.orderType(), row.status(), OrderStatus.name(row.status()),
                row.totalAmount().setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString(),
                row.receiver(), row.phone(), row.createTime(), row.expireTime(), row.payTime(),
                row.acceptTime(), row.completeTime(), row.cancelTime(), actions, row.address(), row.remark(),
                row.startTime(), row.deliveryTime(), row.readyTime(), row.cancelReason(), row.updateTime(),
                items, requestId, replayed);
    }

    public OrderDetailView withReplay(String requestId, boolean replayed) {
        return new OrderDetailView(id, orderNo, merchantId, merchantName, orderType, status, statusName,
                totalAmount, receiver, phone, createTime, expireTime, payTime, acceptTime, completeTime,
                cancelTime, allowedActions, address, remark, startTime, deliveryTime, readyTime,
                cancelReason, updateTime, items, requestId, replayed);
    }
}
