package com.cake.platform.vo;

/** Status names from requirement 3.3.1, shared by list and detail responses. */
public final class OrderStatus {
    private OrderStatus() { }

    public static String name(int status) {
        return switch (status) {
            case 0 -> "待付款";
            case 7 -> "待接单";
            case 1 -> "待制作";
            case 5 -> "制作中";
            case 2 -> "配送中";
            case 6 -> "待自提";
            case 3 -> "已完成";
            case 4 -> "已取消";
            default -> "未知状态";
        };
    }
}
