package com.cake.platform.exception;

import org.springframework.http.HttpStatus;

/** Requirement 3.7 codes for customer order creation, payment and cancellation. */
public enum OrderErrorCode implements ErrorCode {
    ORDER_NOT_FOUND(HttpStatus.NOT_FOUND, 40402, "订单不存在或无权访问"),
    PRODUCT_OFF_SHELF(HttpStatus.CONFLICT, 40902, "商品已下架，请重新选择"),
    STOCK_INSUFFICIENT(HttpStatus.CONFLICT, 40903, "库存不足，请调整商品数量"),
    ALREADY_PAID(HttpStatus.CONFLICT, 40904, "订单已支付，请刷新查看"),
    ALREADY_CANCELLED(HttpStatus.CONFLICT, 40905, "订单已取消"),
    STATUS_NOT_ALLOWED(HttpStatus.CONFLICT, 40906, "当前状态不允许此操作，请刷新"),
    REQUEST_CONFLICT(HttpStatus.CONFLICT, 40907, "请求号已使用，请刷新后重新提交"),
    PAYMENT_TIMEOUT(HttpStatus.CONFLICT, 40908, "订单已超时取消"),
    REQUEST_PROCESSING(HttpStatus.CONFLICT, 40912, "请求处理中，请稍后重试"),
    PAYMENT_FAILED(HttpStatus.CONFLICT, 40914, "模拟支付失败，可在截止前重试"),
    MERCHANT_UNAVAILABLE(HttpStatus.CONFLICT, 40915, "商家暂不可下单");

    private final HttpStatus status;
    private final int code;
    private final String message;

    OrderErrorCode(HttpStatus status, int code, String message) {
        this.status = status;
        this.code = code;
        this.message = message;
    }

    @Override public HttpStatus httpStatus() { return status; }
    @Override public int code() { return code; }
    @Override public String message() { return message; }
}
