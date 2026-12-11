package com.cake.platform.docs.schemas;

import io.swagger.v3.oas.annotations.media.Schema;

/** API-26/API-28 documentation-only request body; mirrors the OrderRequests.cancelReason allowlist. */
@Schema(name = "CancelOrderRequest", description = "取消订单请求体：取消原因必填，取消与库存全量回补在同一事务完成",
        example = "{\"reason\":\"行程有变，暂时不需要了\"}")
public record CancelOrderRequest(
        @Schema(description = "取消原因：去除首尾空白后 1-200 个字符", example = "行程有变，暂时不需要了",
                requiredMode = Schema.RequiredMode.REQUIRED) String reason) {
}
