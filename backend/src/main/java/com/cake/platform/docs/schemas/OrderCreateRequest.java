package com.cake.platform.docs.schemas;

import java.util.List;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;

/** API-06 documentation-only request body; mirrors the OrderRequests.create allowlist. */
@Schema(name = "OrderCreateRequest", description = "顾客下单请求体：价格、金额、状态与事件时间由服务端计算；"
        + "同一 requestId 与内容一致时重放原订单（HTTP 200，data.replayed=true）",
        example = "{\"requestId\":\"8f1c2f52-1c0e-4f3a-9d6e-2a0a5c9b7d10\",\"merchantId\":\"1\","
                + "\"items\":[{\"productId\":\"1\",\"quantity\":2}],\"orderType\":1,"
                + "\"receiver\":\"张三\",\"phone\":\"13800000002\",\"address\":\"北京市朝阳区示例路 1 号\","
                + "\"remark\":\"少糖\"}")
public record OrderCreateRequest(
        @Schema(description = "请求号：UUID，用于幂等重放；相同请求号内容不一致返回 40907", example = "8f1c2f52-1c0e-4f3a-9d6e-2a0a5c9b7d10",
                pattern = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
                requiredMode = Schema.RequiredMode.REQUIRED) String requestId,
        @Schema(description = "商家 ID：十进制字符串，必须为启用店铺", example = "1",
                pattern = "[1-9][0-9]{0,19}", requiredMode = Schema.RequiredMode.REQUIRED) String merchantId,
        @ArraySchema(minItems = 1, maxItems = 20, schema = @Schema(implementation = OrderItemRequest.class),
                arraySchema = @Schema(description = "商品明细：1-20 项，同一订单只能购买同一家商家的商品"))
        @Schema(description = "商品明细：1-20 项，同一订单只能购买同一家商家的商品",
                requiredMode = Schema.RequiredMode.REQUIRED)
        List<OrderItemRequest> items,
        @Schema(description = "履约方式：1 配送，2 自提", example = "1", allowableValues = {"1", "2"},
                requiredMode = Schema.RequiredMode.REQUIRED) Integer orderType,
        @Schema(description = "收货人：去除首尾空白后 1-30 个字符", example = "张三",
                requiredMode = Schema.RequiredMode.REQUIRED) String receiver,
        @Schema(description = "联系电话：去除首尾空白后 1-20 个字符", example = "13800000002",
                requiredMode = Schema.RequiredMode.REQUIRED) String phone,
        @Schema(description = "配送地址：orderType=1 时必填且不超过 120 个字符；orderType=2 自提时必须省略",
                example = "北京市朝阳区示例路 1 号") String address,
        @Schema(description = "备注：最长 200 个字符；可省略", example = "少糖") String remark) {
}
