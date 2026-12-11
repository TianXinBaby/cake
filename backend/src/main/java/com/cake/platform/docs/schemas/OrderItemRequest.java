package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** Nested documentation-only item of API-06; mirrors the OrderRequests.Item allowlist. */
@Schema(name = "OrderItemRequest", description = "下单商品明细项：只接受 productId 与 quantity，价格由服务端计算",
        example = "{\"productId\":\"1\",\"quantity\":2}")
public record OrderItemRequest(
        @Schema(description = "商品 ID：十进制字符串，必须属于请求中的商家", example = "1",
                pattern = "[1-9][0-9]{0,19}", requiredMode = Schema.RequiredMode.REQUIRED) String productId,
        @Schema(description = "购买数量：1-99 的整数，同一商品合并后也不能超过 99", example = "2",
                requiredMode = Schema.RequiredMode.REQUIRED) Integer quantity) {
}
